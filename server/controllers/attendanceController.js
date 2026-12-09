import mongoose from 'mongoose'
import Attendance, { ATTENDANCE_STATUSES } from '../models/Attendance.js'
import AttendancePolicy from '../models/AttendancePolicy.js'
import Employee from '../models/Employee.js'
import Leave from '../models/Leave.js'
import User from '../models/User.js'
import {
  addCalendarDays,
  getAttendanceMetrics,
  getAttendanceStatus,
  getDateKey,
  getDateKeys,
  getMonthDateRange,
  isConfiguredHoliday,
  isValidDateKey,
  isWorkday,
  localDateTimeToUtc,
} from '../services/attendanceCalculator.js'
import { sendApiError } from '../utils/http.js'

const MAX_PAGE_SIZE = 100
const MAX_DATE_RANGE_DAYS = 31
const MAX_SEARCH_LENGTH = 100
const POLICY_FIELDS = Object.freeze([
  'organizationTimeZone',
  'officeStartTime',
  'officeEndTime',
  'gracePeriodMinutes',
  'halfDayThresholdMinutes',
  'fullDayThresholdMinutes',
  'weeklyOffDays',
  'holidays',
  'lateArrivalEnabled',
  'overtimeEnabled',
])
const STATUS_FILTERS = new Set(ATTENDANCE_STATUSES)

const sendError = sendApiError

function sendSuccess(response, data, status = 200) {
  return response.status(status).json({ success: true, data })
}

function parsePage(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum ? parsed : null
}

function readPagination(query) {
  const page = parsePage(query.page, 1)
  const limit = parsePage(query.limit, 10, MAX_PAGE_SIZE)
  return page && limit ? { page, limit } : null
}

function isValidTime(value, optional = false) {
  return optional && value === ''
    ? true
    : typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
}

function parseRange(query, defaultToday) {
  const date = query.date
  const start = query.startDate ?? (date || (defaultToday ? undefined : null))
  const end = query.endDate ?? (date || (defaultToday ? undefined : null))
  if (start === undefined && end === undefined) return null
  if (!isValidDateKey(start) || !isValidDateKey(end) || start > end) return { error: true }
  const length = Math.floor(
    (new Date(`${end}T00:00:00.000Z`) - new Date(`${start}T00:00:00.000Z`)) / 86400000,
  ) + 1
  if (length > MAX_DATE_RANGE_DAYS) return { error: true, tooLong: true }
  return { start, end, dates: getDateKeys(start, end) }
}

async function getPolicyDocument() {
  return AttendancePolicy.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  )
}

async function findEmployeeForUser(userId) {
  const employee = await Employee.findOne({ user: userId })
    .select('_id employmentStatus')
    .lean()
  if (!employee) {
    return { error: { status: 404, code: 'EMPLOYEE_PROFILE_NOT_FOUND', message: 'Employee profile not found.' } }
  }
  if (['Inactive', 'Terminated'].includes(employee.employmentStatus)) {
    return { error: { status: 403, code: 'EMPLOYEE_INACTIVE', message: 'An active employee profile is required.' } }
  }
  return { employee }
}

async function hasApprovedLeave(employeeId, dateKey) {
  const date = new Date(`${dateKey}T00:00:00.000Z`)
  return Boolean(await Leave.exists({
    employee: employeeId,
    status: 'Approved',
    startDate: { $lte: date },
    endDate: { $gte: date },
  }))
}

function isWorkdayClosed(dateKey, policy, now = new Date()) {
  const today = getDateKey(now, policy.organizationTimeZone)
  if (dateKey < today) return true
  if (dateKey > today || !policy.officeEndTime) return false
  return now >= localDateTimeToUtc(dateKey, policy.officeEndTime, policy.organizationTimeZone)
}

function isDuplicateKey(error) {
  return error?.code === 11000
}

function attendanceEmployee(employee) {
  if (!employee) return null
  return {
    _id: employee._id,
    employeeId: employee.employeeId,
    employmentStatus: employee.employmentStatus,
    name: employee.user?.name || '',
    email: employee.user?.email || '',
    department: employee.department
      ? { _id: employee.department._id, name: employee.department.name }
      : null,
  }
}

function attendanceResponse(record, employee = record.employee) {
  return {
    _id: record._id,
    employee: attendanceEmployee(employee),
    date: record.date,
    timeZone: record.timeZone,
    checkIn: record.checkIn,
    checkOut: record.checkOut,
    status: record.status,
    workDurationMinutes: record.workDurationMinutes,
    lateMinutes: record.lateMinutes,
    overtimeMinutes: record.overtimeMinutes,
    source: record.source,
    remarks: record.remarks,
    createdBy: record.createdBy,
    updatedBy: record.updatedBy,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

function employeePopulate(query) {
  return query.populate({
    path: 'employee',
    select: 'employeeId user department employmentStatus',
    populate: [
      { path: 'user', select: 'name email' },
      { path: 'department', select: 'name' },
    ],
  })
}

function validateDateParam(value) {
  return value === undefined || isValidDateKey(value)
}

function validatePolicyPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Policy settings must be an object.'
  }
  if (Object.keys(body).some((key) => !POLICY_FIELDS.includes(key))) {
    return 'Policy settings contain an unsupported field.'
  }
  if (
    body.organizationTimeZone !== undefined
    && (typeof body.organizationTimeZone !== 'string' || body.organizationTimeZone.length > 100)
  ) return 'Organization timezone must be a valid IANA timezone.'
  for (const field of ['officeStartTime', 'officeEndTime']) {
    if (body[field] !== undefined && !isValidTime(body[field], true)) {
      return `${field} must use HH:mm format or be empty.`
    }
  }
  for (const field of ['gracePeriodMinutes', 'halfDayThresholdMinutes', 'fullDayThresholdMinutes']) {
    if (body[field] !== undefined && (!Number.isInteger(body[field]) || body[field] < 0 || body[field] > 1440)) {
      return `${field} must be a whole number between 0 and 1440.`
    }
  }
  if (
    body.weeklyOffDays !== undefined
    && (!Array.isArray(body.weeklyOffDays)
      || body.weeklyOffDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)
      || new Set(body.weeklyOffDays).size !== body.weeklyOffDays.length)
  ) return 'weeklyOffDays must contain unique weekday numbers from 0 to 6.'
  if (body.holidays !== undefined) {
    if (!Array.isArray(body.holidays) || body.holidays.length > 1000) {
      return 'holidays must be an array of at most 1000 dates.'
    }
    const dates = []
    for (const holiday of body.holidays) {
      if (
        !holiday
        || typeof holiday !== 'object'
        || Array.isArray(holiday)
        || Object.keys(holiday).some((key) => !['date', 'name'].includes(key))
        || !isValidDateKey(holiday.date)
        || (holiday.name !== undefined && (typeof holiday.name !== 'string' || holiday.name.trim().length > 100))
      ) return 'Each holiday requires a valid date and an optional name up to 100 characters.'
      dates.push(holiday.date)
    }
    if (new Set(dates).size !== dates.length) return 'Holiday dates must be unique.'
  }
  for (const field of ['lateArrivalEnabled', 'overtimeEnabled']) {
    if (body[field] !== undefined && typeof body[field] !== 'boolean') {
      return `${field} must be a boolean.`
    }
  }
  return null
}

function validateAttendancePayload(body, { requireCheckIn = false, allowEmployeeId = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Attendance details must be an object.'
  const allowedFields = new Set(['date', 'checkIn', 'checkOut', 'remarks'])
  if (allowEmployeeId) allowedFields.add('employeeId')
  if (Object.keys(body).some((key) => !allowedFields.has(key))) {
    return 'Attendance details contain an unsupported field.'
  }
  if (body.employeeId !== undefined && !mongoose.isValidObjectId(body.employeeId)) {
    return 'Employee ID must be a valid identifier.'
  }
  if (requireCheckIn && !isValidTime(body.checkIn)) return 'Check-in time must use HH:mm format.'
  if (body.checkIn !== undefined && body.checkIn !== null && !isValidTime(body.checkIn)) {
    return 'Check-in time must use HH:mm format.'
  }
  if (body.checkOut !== undefined && body.checkOut !== null && !isValidTime(body.checkOut)) {
    return 'Check-out time must use HH:mm format.'
  }
  if (body.date !== undefined && !isValidDateKey(body.date)) return 'Date must use a valid YYYY-MM-DD value.'
  if (body.remarks !== undefined && (typeof body.remarks !== 'string' || body.remarks.trim().length > 1000)) {
    return 'Remarks must be a string up to 1000 characters.'
  }
  return null
}

function getPaginationResponse(page, limit, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) }
}

function parseMonthYear(query, timeZone) {
  const nowParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  const now = Object.fromEntries(nowParts.map(({ type, value }) => [type, value]))
  const month = parsePage(query.month, Number(now.month), 12)
  const year = parsePage(query.year, Number(now.year), 9999)
  if (!month || !year || year < 2000) return null
  return { month, year }
}

function getPolicyPayload(policy) {
  return {
    organizationTimeZone: policy.organizationTimeZone,
    officeStartTime: policy.officeStartTime,
    officeEndTime: policy.officeEndTime,
    gracePeriodMinutes: policy.gracePeriodMinutes,
    halfDayThresholdMinutes: policy.halfDayThresholdMinutes,
    fullDayThresholdMinutes: policy.fullDayThresholdMinutes,
    weeklyOffDays: policy.weeklyOffDays,
    holidays: policy.holidays,
    lateArrivalEnabled: policy.lateArrivalEnabled,
    overtimeEnabled: policy.overtimeEnabled,
  }
}

function compareStatus(record, status) {
  return !status || record.status === status
}

async function getMatchingEmployees(query, { includeAll = true } = {}) {
  const filter = {}
  if (query.department) {
    if (!mongoose.isValidObjectId(query.department)) return { error: 'Department must be a valid identifier.' }
    filter.department = query.department
  }
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.length > MAX_SEARCH_LENGTH) {
      return { error: `Search must be at most ${MAX_SEARCH_LENGTH} characters.` }
    }
    const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (escaped) {
      const regex = new RegExp(escaped, 'i')
      const matchingUsers = await User.find({ $or: [{ name: regex }, { email: regex }] }).select('_id').lean()
      filter.$or = [
        { employeeId: regex },
        { user: { $in: matchingUsers.map((user) => user._id) } },
      ]
    }
  }
  let employeeQuery = Employee.find(filter)
    .select('employeeId user department employmentStatus')
    .populate('user', 'name email')
    .populate('department', 'name')
    .sort({ employeeId: 1 })
  if (!includeAll) employeeQuery = employeeQuery.limit(1000)
  return { employees: await employeeQuery.lean() }
}

export async function getAttendancePolicy(request, response) {
  const policy = await getPolicyDocument()
  return sendSuccess(response, getPolicyPayload(policy))
}

export async function listAttendanceEmployees(request, response) {
  const pagination = readPagination(request.query)
  if (!pagination) return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers.')
  const matchResult = await getMatchingEmployees(request.query)
  if (matchResult.error) return sendError(response, 400, 'INVALID_FILTER', matchResult.error)
  const employees = matchResult.employees.filter((employee) => (
    !['Inactive', 'Terminated'].includes(employee.employmentStatus)
  ))
  const startIndex = (pagination.page - 1) * pagination.limit
  return sendSuccess(response, {
    employees: employees.slice(startIndex, startIndex + pagination.limit).map(attendanceEmployee),
    pagination: getPaginationResponse(pagination.page, pagination.limit, employees.length),
  })
}

export async function updateAttendancePolicy(request, response) {
  const validationError = validatePolicyPayload(request.body)
  if (validationError) return sendError(response, 400, 'INVALID_ATTENDANCE_POLICY', validationError)
  const policy = await getPolicyDocument()
  for (const field of POLICY_FIELDS) {
    if (request.body[field] !== undefined) policy[field] = request.body[field]
  }
  try {
    await policy.save()
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return sendError(response, 400, 'INVALID_ATTENDANCE_POLICY', error.message)
    }
    throw error
  }
  return sendSuccess(response, getPolicyPayload(policy))
}

export async function checkIn(request, response) {
  const result = await findEmployeeForUser(request.user.id)
  if (result.error) {
    return sendError(response, result.error.status, result.error.code, result.error.message)
  }
  const policy = await getPolicyDocument()
  const now = new Date()
  const date = getDateKey(now, policy.organizationTimeZone)
  if (await hasApprovedLeave(result.employee._id, date)) {
    return sendError(response, 409, 'APPROVED_LEAVE_EXISTS', 'Approved leave is recorded for today; check-in is unavailable.')
  }
  const holiday = isConfiguredHoliday(date, policy)
  const metrics = getAttendanceMetrics(now, null, date, policy)
  try {
    const attendance = await Attendance.create({
      employee: result.employee._id,
      date,
      timeZone: policy.organizationTimeZone,
      checkIn: now,
      checkOut: null,
      status: holiday ? 'Holiday' : 'Present',
      ...metrics,
      source: 'Self',
      createdBy: request.user.id,
      updatedBy: request.user.id,
    })
    return sendSuccess(response, attendanceResponse(attendance, null), 201)
  } catch (error) {
    if (isDuplicateKey(error)) {
      return sendError(response, 409, 'ATTENDANCE_ALREADY_EXISTS', 'Attendance has already been recorded for today.')
    }
    if (error.name === 'ValidationError') {
      return sendError(response, 400, 'INVALID_ATTENDANCE', error.message)
    }
    throw error
  }
}

export async function checkOut(request, response) {
  const result = await findEmployeeForUser(request.user.id)
  if (result.error) {
    return sendError(response, result.error.status, result.error.code, result.error.message)
  }
  const policy = await getPolicyDocument()
  const now = new Date()
  const date = getDateKey(now, policy.organizationTimeZone)
  const attendance = await Attendance.findOne({ employee: result.employee._id, date })
  if (!attendance) {
    return sendError(response, 404, 'CHECK_IN_REQUIRED', 'Check in before checking out.')
  }
  if (attendance.checkOut) {
    return sendError(response, 409, 'ALREADY_CHECKED_OUT', 'Attendance has already been checked out.')
  }
  if (now <= attendance.checkIn) {
    return sendError(response, 400, 'INVALID_CHECK_OUT', 'Check-out must be later than check-in.')
  }
  const approvedLeave = await hasApprovedLeave(result.employee._id, date)
  const metrics = getAttendanceMetrics(attendance.checkIn, now, date, policy)
  const status = getAttendanceStatus(
    metrics.workDurationMinutes,
    policy,
    approvedLeave,
    isConfiguredHoliday(date, policy),
  )
  const updated = await Attendance.findOneAndUpdate(
    { _id: attendance._id, checkOut: null },
    { $set: { checkOut: now, status, ...metrics, updatedBy: request.user.id } },
    { new: true, runValidators: true },
  )
  if (!updated) return sendError(response, 409, 'ALREADY_CHECKED_OUT', 'Attendance has already been checked out.')
  return sendSuccess(response, attendanceResponse(updated, null))
}

export async function getMyToday(request, response) {
  const result = await findEmployeeForUser(request.user.id)
  if (result.error) {
    return sendError(response, result.error.status, result.error.code, result.error.message)
  }
  const policy = await getPolicyDocument()
  const date = getDateKey(new Date(), policy.organizationTimeZone)
  const [attendance, approvedLeave] = await Promise.all([
    Attendance.findOne({ employee: result.employee._id, date }).lean(),
    hasApprovedLeave(result.employee._id, date),
  ])
  return sendSuccess(response, {
    date,
    timeZone: policy.organizationTimeZone,
    attendance: attendance
      ? {
        ...attendanceResponse(attendance, null),
        status: isConfiguredHoliday(date, policy) ? 'Holiday' : approvedLeave ? 'On Leave' : attendance.status,
      }
      : null,
    approvedLeave,
    holiday: isConfiguredHoliday(date, policy),
  })
}

export async function listMyAttendance(request, response) {
  const pagination = readPagination(request.query)
  if (!pagination) return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers.')
  const result = await findEmployeeForUser(request.user.id)
  if (result.error) {
    return sendError(response, result.error.status, result.error.code, result.error.message)
  }
  const policy = await getPolicyDocument()
  const monthYear = parseMonthYear(request.query, policy.organizationTimeZone)
  if (!monthYear) return sendError(response, 400, 'INVALID_DATE', 'Month and year are invalid.')
  const range = getMonthDateRange(monthYear.year, monthYear.month)
  const filter = {
    employee: result.employee._id,
    date: { $gte: range.start, $lte: range.end },
  }
  const [records, approvedLeaves] = await Promise.all([
    Attendance.find(filter).lean(),
    Leave.find({
      employee: result.employee._id,
      status: 'Approved',
      startDate: { $lte: new Date(`${range.end}T00:00:00.000Z`) },
      endDate: { $gte: new Date(`${range.start}T00:00:00.000Z`) },
    }).select('startDate endDate').lean(),
  ])
  const leaveDates = new Set()
  for (const leave of approvedLeaves) {
    const leaveStart = leave.startDate.toISOString().slice(0, 10)
    const leaveEnd = leave.endDate.toISOString().slice(0, 10)
    for (const date of getDateKeys(range.start, range.end)) {
      if (date >= leaveStart && date <= leaveEnd) leaveDates.add(date)
    }
  }
  const rowsByDate = new Map()
  for (const record of records) {
    const row = attendanceResponse(record, null)
    if (isConfiguredHoliday(record.date, policy)) row.status = 'Holiday'
    else if (leaveDates.has(record.date)) row.status = 'On Leave'
    rowsByDate.set(record.date, row)
  }
  const now = new Date()
  const today = getDateKey(now, policy.organizationTimeZone)
  for (const date of getDateKeys(range.start, range.end)) {
    if (rowsByDate.has(date)) continue
    let status = null
    if (isConfiguredHoliday(date, policy)) status = 'Holiday'
    else if (leaveDates.has(date) && isWorkday(date, policy)) status = 'On Leave'
    else if (isWorkday(date, policy) && (date < today || isWorkdayClosed(date, policy, now))) status = 'Absent'
    if (status) {
      rowsByDate.set(date, {
        _id: null,
        employee: null,
        date,
        timeZone: policy.organizationTimeZone,
        checkIn: null,
        checkOut: null,
        status,
        workDurationMinutes: 0,
        lateMinutes: 0,
        overtimeMinutes: 0,
        source: 'System',
        remarks: '',
        createdBy: null,
        updatedBy: null,
      })
    }
  }
  const allRows = [...rowsByDate.values()].sort((left, right) => right.date.localeCompare(left.date))
  const total = allRows.length
  const attendanceRows = allRows.slice(
    (pagination.page - 1) * pagination.limit,
    pagination.page * pagination.limit,
  )
  return sendSuccess(response, {
    attendance: attendanceRows,
    pagination: getPaginationResponse(pagination.page, pagination.limit, total),
    timeZone: policy.organizationTimeZone,
  })
}

export async function getMyAttendanceSummary(request, response) {
  const result = await findEmployeeForUser(request.user.id)
  if (result.error) {
    return sendError(response, result.error.status, result.error.code, result.error.message)
  }
  const policy = await getPolicyDocument()
  const monthYear = parseMonthYear(request.query, policy.organizationTimeZone)
  if (!monthYear) return sendError(response, 400, 'INVALID_DATE', 'Month and year are invalid.')
  const range = getMonthDateRange(monthYear.year, monthYear.month)
  const dates = getDateKeys(range.start, range.end)
  const now = new Date()
  const today = getDateKey(now, policy.organizationTimeZone)
  const [records, approvedLeaves] = await Promise.all([
    Attendance.find({
      employee: result.employee._id,
      date: { $gte: range.start, $lte: range.end },
    }).lean(),
    Leave.find({
      employee: result.employee._id,
      status: 'Approved',
      startDate: { $lte: new Date(`${range.end}T00:00:00.000Z`) },
      endDate: { $gte: new Date(`${range.start}T00:00:00.000Z`) },
    }).select('startDate endDate').lean(),
  ])
  const recordsByDate = new Map(records.map((record) => [record.date, record]))
  const leaveDates = new Set()
  for (const leave of approvedLeaves) {
    const leaveStart = leave.startDate.toISOString().slice(0, 10)
    const leaveEnd = leave.endDate.toISOString().slice(0, 10)
    for (const date of dates) {
      if (date >= leaveStart && date <= leaveEnd && isWorkday(date, policy)) leaveDates.add(date)
    }
  }
  const summary = {
    month: monthYear.month,
    year: monthYear.year,
    presentDays: 0,
    halfDays: 0,
    absentDays: 0,
    approvedLeaveDays: 0,
    holidays: 0,
    totalWorkingMinutes: 0,
    lateArrivals: 0,
  }
  for (const date of dates) {
    const record = recordsByDate.get(date)
    if (leaveDates.has(date)) {
      summary.approvedLeaveDays += 1
      if (record) {
        summary.totalWorkingMinutes += record.workDurationMinutes
        if (record.lateMinutes > 0) summary.lateArrivals += 1
      }
      continue
    }
    if (record) {
      summary.totalWorkingMinutes += record.workDurationMinutes
      if (record.lateMinutes > 0) summary.lateArrivals += 1
      if (isConfiguredHoliday(date, policy)) {
        summary.holidays += 1
        continue
      }
      if (record.status === 'Present') summary.presentDays += 1
      if (record.status === 'Half Day') summary.halfDays += 1
      if (record.status === 'Absent' && isWorkdayClosed(date, policy, now)) summary.absentDays += 1
      if (record.status === 'Holiday') summary.holidays += 1
      continue
    }
    if (isConfiguredHoliday(date, policy)) {
      summary.holidays += 1
      continue
    }
    if (isWorkday(date, policy) && (date < today || isWorkdayClosed(date, policy, now))) {
      summary.absentDays += 1
    }
  }
  summary.totalWorkingHours = Math.round((summary.totalWorkingMinutes / 60) * 100) / 100
  return sendSuccess(response, summary)
}

export async function listAttendance(request, response) {
  const pagination = readPagination(request.query)
  if (!pagination) return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers.')
  const range = parseRange(request.query, true)
  if (range?.error) {
    return sendError(
      response,
      400,
      'INVALID_DATE_RANGE',
      range.tooLong ? `Date range cannot exceed ${MAX_DATE_RANGE_DAYS} days.` : 'A valid date range is required.',
    )
  }
  const status = request.query.status
  if (status && !STATUS_FILTERS.has(status)) return sendError(response, 400, 'INVALID_STATUS', 'Attendance status is invalid.')
  const policy = await getPolicyDocument()
  const selectedRange = range || (() => {
    const today = getDateKey(new Date(), policy.organizationTimeZone)
    return { start: today, end: today, dates: [today] }
  })()
  const matchResult = await getMatchingEmployees(request.query)
  if (matchResult.error) return sendError(response, 400, 'INVALID_FILTER', matchResult.error)
  const employees = matchResult.employees
  const employeeIds = employees.map((employee) => employee._id)
  const [records, approvedLeaves] = employeeIds.length
    ? await Promise.all([
      employeePopulate(Attendance.find({
        employee: { $in: employeeIds },
        date: { $gte: selectedRange.start, $lte: selectedRange.end },
      }).sort({ date: -1, checkIn: -1 })).lean(),
      Leave.find({
        employee: { $in: employeeIds },
        status: 'Approved',
        startDate: { $lte: new Date(`${selectedRange.end}T00:00:00.000Z`) },
        endDate: { $gte: new Date(`${selectedRange.start}T00:00:00.000Z`) },
      }).select('employee startDate endDate').lean(),
    ])
    : [[], []]
  const recordsByKey = new Map(records.map((record) => [`${record.employee._id}:${record.date}`, record]))
  const leavesByEmployee = new Map()
  for (const leave of approvedLeaves) {
    const key = leave.employee.toString()
    if (!leavesByEmployee.has(key)) leavesByEmployee.set(key, [])
    leavesByEmployee.get(key).push(leave)
  }
  const now = new Date()
  const rows = []
  for (const employee of employees) {
    for (const date of selectedRange.dates) {
      const key = `${employee._id}:${date}`
      const record = recordsByKey.get(key)
      if (record) {
        const leaveMatch = (leavesByEmployee.get(employee._id.toString()) || [])
          .some((leave) => new Date(`${date}T00:00:00.000Z`) >= leave.startDate
            && new Date(`${date}T00:00:00.000Z`) <= leave.endDate)
        const responseRecord = attendanceResponse(record, record.employee)
        if (isConfiguredHoliday(date, policy)) responseRecord.status = 'Holiday'
        else if (leaveMatch) responseRecord.status = 'On Leave'
        if (compareStatus(responseRecord, status)) rows.push(responseRecord)
        continue
      }
      const dateValue = new Date(`${date}T00:00:00.000Z`)
      const onLeave = (leavesByEmployee.get(employee._id.toString()) || [])
        .some((leave) => dateValue >= leave.startDate && dateValue <= leave.endDate)
      let generatedStatus = null
      if (onLeave) generatedStatus = 'On Leave'
      else if (isConfiguredHoliday(date, policy)) generatedStatus = 'Holiday'
      else if (
        isWorkday(date, policy)
        && !['Inactive', 'Terminated'].includes(employee.employmentStatus)
        && isWorkdayClosed(date, policy, now)
      ) generatedStatus = 'Absent'
      if (generatedStatus && compareStatus({ status: generatedStatus }, status)) {
        rows.push({
          _id: null,
          employee: attendanceEmployee(employee),
          date,
          timeZone: policy.organizationTimeZone,
          checkIn: null,
          checkOut: null,
          status: generatedStatus,
          workDurationMinutes: 0,
          lateMinutes: 0,
          overtimeMinutes: 0,
          source: 'System',
          remarks: '',
          createdBy: null,
          updatedBy: null,
        })
      }
    }
  }
  rows.sort((left, right) => (
    right.date.localeCompare(left.date)
      || (left.employee?.employeeId || '').localeCompare(right.employee?.employeeId || '')
  ))
  const total = rows.length
  const startIndex = (pagination.page - 1) * pagination.limit
  return sendSuccess(response, {
    attendance: rows.slice(startIndex, startIndex + pagination.limit),
    pagination: getPaginationResponse(pagination.page, pagination.limit, total),
    dateRange: { start: selectedRange.start, end: selectedRange.end },
    timeZone: policy.organizationTimeZone,
  })
}

export async function getAttendanceStats(request, response) {
  if (!validateDateParam(request.query.date)) {
    return sendError(response, 400, 'INVALID_DATE', 'Date must use a valid YYYY-MM-DD value.')
  }
  const policy = await getPolicyDocument()
  const date = request.query.date || getDateKey(new Date(), policy.organizationTimeZone)
  const [employees, records, approvedLeaves] = await Promise.all([
    Employee.find({ employmentStatus: { $nin: ['Inactive', 'Terminated'] } }).select('_id').lean(),
    Attendance.find({ date }).select('employee status lateMinutes').lean(),
    Leave.find({
      status: 'Approved',
      startDate: { $lte: new Date(`${date}T00:00:00.000Z`) },
      endDate: { $gte: new Date(`${date}T00:00:00.000Z`) },
    }).select('employee').lean(),
  ])
  const activeEmployeeIds = new Set(employees.map((employee) => employee._id.toString()))
  const leaveIds = new Set(
    isWorkday(date, policy)
      ? approvedLeaves
        .map((leave) => leave.employee.toString())
        .filter((employeeId) => activeEmployeeIds.has(employeeId))
      : [],
  )
  const activeRecords = records.filter((record) => activeEmployeeIds.has(record.employee.toString()))
  const attendanceByEmployee = new Map(activeRecords.map((record) => [record.employee.toString(), record]))
  const excludedIds = new Set([...leaveIds, ...attendanceByEmployee.keys()])
  const isHoliday = isConfiguredHoliday(date, policy)
  const isClosed = isWorkdayClosed(date, policy)
  const isWorkdayDate = isWorkday(date, policy)
  const unrecordedCount = employees.filter((employee) => !excludedIds.has(employee._id.toString())).length
  const holiday = isHoliday
    ? Math.max(0, employees.length - leaveIds.size)
    : activeRecords.filter((record) => (
      record.status === 'Holiday' && !leaveIds.has(record.employee.toString())
    )).length
  const onLeave = leaveIds.size
  const regularRecords = activeRecords.filter((record) => (
    !leaveIds.has(record.employee.toString()) && !isHoliday
  ))
  const recordedAbsent = regularRecords.filter((record) => record.status === 'Absent').length
  const eligibleAbsent = isWorkdayDate && isClosed ? unrecordedCount + recordedAbsent : 0
  return sendSuccess(response, {
    date,
    timeZone: policy.organizationTimeZone,
    present: regularRecords.filter((record) => record.status === 'Present').length,
    halfDay: regularRecords.filter((record) => record.status === 'Half Day').length,
    absent: eligibleAbsent,
    onLeave,
    holiday,
    lateArrivals: regularRecords.filter((record) => record.lateMinutes > 0).length,
    totalActiveEmployees: employees.length,
    workingDay: isWorkdayDate,
    workdayClosed: isClosed,
  })
}

export async function getAttendance(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return sendError(response, 400, 'INVALID_ATTENDANCE_ID', 'Attendance ID is invalid.')
  }
  const attendance = await employeePopulate(Attendance.findById(request.params.id))
    .populate('createdBy', 'name role')
    .populate('updatedBy', 'name role')
    .lean()
  if (!attendance) return sendError(response, 404, 'ATTENDANCE_NOT_FOUND', 'Attendance record not found.')
  const [approvedLeave, policy] = await Promise.all([
    hasApprovedLeave(attendance.employee._id, attendance.date),
    getPolicyDocument(),
  ])
  const result = attendanceResponse(attendance, attendance.employee)
  if (isConfiguredHoliday(attendance.date, policy)) result.status = 'Holiday'
  else if (approvedLeave) result.status = 'On Leave'
  return sendSuccess(response, result)
}

export async function createManualAttendance(request, response) {
  const validationError = validateAttendancePayload(request.body, { requireCheckIn: true, allowEmployeeId: true })
  if (validationError) return sendError(response, 400, 'INVALID_ATTENDANCE', validationError)
  if (!request.body.employeeId || !request.body.date) {
    return sendError(response, 400, 'INVALID_ATTENDANCE', 'Employee ID and date are required.')
  }
  const policy = await getPolicyDocument()
  const employee = await Employee.findById(request.body.employeeId)
    .select('_id employmentStatus')
    .lean()
  if (!employee) return sendError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.')
  if (['Inactive', 'Terminated'].includes(employee.employmentStatus)) {
    return sendError(response, 409, 'EMPLOYEE_INACTIVE', 'Attendance cannot be recorded for an inactive employee.')
  }
  if (await hasApprovedLeave(employee._id, request.body.date)) {
    return sendError(response, 409, 'APPROVED_LEAVE_EXISTS', 'Approved leave exists for this date; attendance cannot override it.')
  }
  let checkIn
  let checkOut = null
  try {
    checkIn = localDateTimeToUtc(request.body.date, request.body.checkIn, policy.organizationTimeZone)
    if (request.body.checkOut) {
      checkOut = localDateTimeToUtc(request.body.date, request.body.checkOut, policy.organizationTimeZone)
    }
  } catch (error) {
    return sendError(response, 400, 'INVALID_LOCAL_TIME', error.message)
  }
  const now = new Date()
  if (request.body.date > getDateKey(now, policy.organizationTimeZone) || checkIn > now || (checkOut && checkOut > now)) {
    return sendError(response, 400, 'FUTURE_ATTENDANCE', 'Attendance cannot be recorded for a future date or time.')
  }
  if (checkOut && checkOut <= checkIn) {
    return sendError(response, 400, 'INVALID_CHECK_OUT', 'Check-out must be later than check-in.')
  }
  const metrics = getAttendanceMetrics(checkIn, checkOut, request.body.date, policy)
  const status = checkOut
    ? getAttendanceStatus(metrics.workDurationMinutes, policy, false, isConfiguredHoliday(request.body.date, policy))
    : (isConfiguredHoliday(request.body.date, policy) ? 'Holiday' : 'Present')
  try {
    const attendance = await Attendance.create({
      employee: employee._id,
      date: request.body.date,
      timeZone: policy.organizationTimeZone,
      checkIn,
      checkOut,
      status,
      ...metrics,
      source: request.user.role,
      remarks: request.body.remarks?.trim() || '',
      createdBy: request.user.id,
      updatedBy: request.user.id,
    })
    return sendSuccess(response, attendanceResponse(attendance, null), 201)
  } catch (error) {
    if (isDuplicateKey(error)) {
      return sendError(response, 409, 'ATTENDANCE_ALREADY_EXISTS', 'An attendance record already exists for this employee and date.')
    }
    if (error.name === 'ValidationError') {
      return sendError(response, 400, 'INVALID_ATTENDANCE', error.message)
    }
    throw error
  }
}

export async function updateAttendance(request, response) {
  if (!mongoose.isValidObjectId(request.params.id)) {
    return sendError(response, 400, 'INVALID_ATTENDANCE_ID', 'Attendance ID is invalid.')
  }
  const validationError = validateAttendancePayload(request.body)
  if (validationError) return sendError(response, 400, 'INVALID_ATTENDANCE', validationError)
  const policy = await getPolicyDocument()
  const attendance = await Attendance.findById(request.params.id)
  if (!attendance) return sendError(response, 404, 'ATTENDANCE_NOT_FOUND', 'Attendance record not found.')
  const date = request.body.date ?? attendance.date
  const employeeId = attendance.employee
  if (await hasApprovedLeave(employeeId, date)) {
    return sendError(response, 409, 'APPROVED_LEAVE_EXISTS', 'Approved leave exists for this date; attendance cannot override it.')
  }
  const recordTimeZone = attendance.timeZone || policy.organizationTimeZone
  let checkIn = attendance.checkIn
  let checkOut = attendance.checkOut
  try {
    if (request.body.checkIn !== undefined) {
      if (!request.body.checkIn) return sendError(response, 400, 'INVALID_CHECK_IN', 'A check-in time is required.')
      checkIn = localDateTimeToUtc(date, request.body.checkIn, recordTimeZone)
    } else if (request.body.date !== undefined && request.body.date !== attendance.date) {
      const priorLocalTime = new Intl.DateTimeFormat('en-GB', {
        timeZone: attendance.timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(attendance.checkIn)
      checkIn = localDateTimeToUtc(date, priorLocalTime, recordTimeZone)
    }
    if (request.body.checkOut !== undefined) {
      checkOut = request.body.checkOut
        ? localDateTimeToUtc(date, request.body.checkOut, recordTimeZone)
        : null
    } else if (request.body.date !== undefined && request.body.date !== attendance.date && attendance.checkOut) {
      const priorLocalTime = new Intl.DateTimeFormat('en-GB', {
        timeZone: attendance.timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(attendance.checkOut)
      checkOut = localDateTimeToUtc(date, priorLocalTime, recordTimeZone)
    }
  } catch (error) {
    return sendError(response, 400, 'INVALID_LOCAL_TIME', error.message)
  }
  if (date > getDateKey(new Date(), recordTimeZone) || checkIn > new Date() || (checkOut && checkOut > new Date())) {
    return sendError(response, 400, 'FUTURE_ATTENDANCE', 'Attendance cannot be recorded for a future date or time.')
  }
  if (checkOut && checkOut <= checkIn) {
    return sendError(response, 400, 'INVALID_CHECK_OUT', 'Check-out must be later than check-in.')
  }
  const timeZonePolicy = { ...getPolicyPayload(policy), organizationTimeZone: recordTimeZone }
  const metrics = getAttendanceMetrics(checkIn, checkOut, date, timeZonePolicy)
  attendance.date = date
  attendance.checkIn = checkIn
  attendance.checkOut = checkOut
  attendance.status = checkOut
    ? getAttendanceStatus(metrics.workDurationMinutes, policy, false, isConfiguredHoliday(date, policy))
    : isConfiguredHoliday(date, policy) ? 'Holiday' : 'Present'
  attendance.workDurationMinutes = metrics.workDurationMinutes
  attendance.lateMinutes = metrics.lateMinutes
  attendance.overtimeMinutes = metrics.overtimeMinutes
  attendance.source = request.user.role
  attendance.updatedBy = request.user.id
  if (request.body.remarks !== undefined) attendance.remarks = request.body.remarks.trim()
  try {
    await attendance.save()
  } catch (error) {
    if (isDuplicateKey(error)) {
      return sendError(response, 409, 'ATTENDANCE_ALREADY_EXISTS', 'An attendance record already exists for this employee and date.')
    }
    if (error.name === 'ValidationError') {
      return sendError(response, 400, 'INVALID_ATTENDANCE', error.message)
    }
    throw error
  }
  return sendSuccess(response, attendanceResponse(attendance, null))
}

export async function getMonthlyAttendanceReport(request, response) {
  const pagination = readPagination(request.query)
  if (!pagination) return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers.')
  const policy = await getPolicyDocument()
  const monthYear = parseMonthYear(request.query, policy.organizationTimeZone)
  if (!monthYear) return sendError(response, 400, 'INVALID_DATE', 'Month and year are invalid.')
  const range = getMonthDateRange(monthYear.year, monthYear.month)
  const matchResult = await getMatchingEmployees(request.query)
  if (matchResult.error) return sendError(response, 400, 'INVALID_FILTER', matchResult.error)
  const employees = matchResult.employees
  const employeeIds = employees.map((employee) => employee._id)
  const [records, approvedLeaves] = employeeIds.length
    ? await Promise.all([
      Attendance.find({
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).lean(),
      Leave.find({
        employee: { $in: employeeIds },
        status: 'Approved',
        startDate: { $lte: new Date(`${range.end}T00:00:00.000Z`) },
        endDate: { $gte: new Date(`${range.start}T00:00:00.000Z`) },
      }).select('employee startDate endDate').lean(),
    ])
    : [[], []]
  const recordsByEmployeeDate = new Map(records.map((record) => [`${record.employee}:${record.date}`, record]))
  const leaveByEmployee = new Map()
  for (const leave of approvedLeaves) {
    const key = leave.employee.toString()
    if (!leaveByEmployee.has(key)) leaveByEmployee.set(key, [])
    leaveByEmployee.get(key).push(leave)
  }
  const dates = getDateKeys(range.start, range.end)
  const now = new Date()
  const rows = employees.map((employee) => {
    const summary = {
      employee: attendanceEmployee(employee),
      presentDays: 0,
      halfDays: 0,
      absentDays: 0,
      approvedLeaveDays: 0,
      totalWorkingMinutes: 0,
      lateArrivals: 0,
    }
    const leaves = leaveByEmployee.get(employee._id.toString()) || []
    for (const date of dates) {
      const record = recordsByEmployeeDate.get(`${employee._id}:${date}`)
      const leaveDate = new Date(`${date}T00:00:00.000Z`)
      const onLeave = leaves.some((leave) => leaveDate >= leave.startDate && leaveDate <= leave.endDate)
      if (onLeave && isWorkday(date, policy)) {
        summary.approvedLeaveDays += 1
        if (record) {
          summary.totalWorkingMinutes += record.workDurationMinutes
          if (record.lateMinutes > 0) summary.lateArrivals += 1
        }
        continue
      }
      if (record) {
        summary.totalWorkingMinutes += record.workDurationMinutes
        if (record.lateMinutes > 0) summary.lateArrivals += 1
        if (isConfiguredHoliday(date, policy)) continue
        if (record.status === 'Present') summary.presentDays += 1
        if (record.status === 'Half Day') summary.halfDays += 1
        if (record.status === 'Absent' && isWorkdayClosed(date, policy, now)) summary.absentDays += 1
        continue
      }
      if (!isWorkday(date, policy)) continue
      if (
        !['Inactive', 'Terminated'].includes(employee.employmentStatus)
        && isWorkdayClosed(date, policy, now)
      ) {
        summary.absentDays += 1
      }
    }
    summary.totalWorkingHours = Math.round((summary.totalWorkingMinutes / 60) * 100) / 100
    return summary
  })
  const total = rows.length
  const startIndex = (pagination.page - 1) * pagination.limit
  return sendSuccess(response, {
    month: monthYear.month,
    year: monthYear.year,
    employees: rows.slice(startIndex, startIndex + pagination.limit),
    pagination: getPaginationResponse(pagination.page, pagination.limit, total),
    timeZone: policy.organizationTimeZone,
  })
}
