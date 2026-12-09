import mongoose from 'mongoose'
import Department from '../models/Department.js'
import Employee from '../models/Employee.js'
import Leave, { LEAVE_STATUSES, LEAVE_TYPES } from '../models/Leave.js'
import LeavePolicy from '../models/LeavePolicy.js'
import User from '../models/User.js'
import { sendApiError } from '../utils/http.js'

const MAX_PAGE_SIZE = 100
const MAX_SEARCH_LENGTH = 100
const MAX_REASON_LENGTH = 1000
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000
const PAID_LEAVE_ALLOCATIONS = Object.freeze({
  Annual: 'annual',
  Sick: 'sick',
  Casual: 'casual',
})
const DEFAULT_ALLOCATIONS = Object.freeze({ annual: 0, sick: 0, casual: 0 })
const REVIEW_STATUSES = Object.freeze(['Approved', 'Rejected'])
const SORT_FIELDS = Object.freeze(['createdAt', 'startDate', 'endDate'])
const employeeApprovalLocks = new Map()
let transactionSupport

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseDate(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { error: `${label} must use YYYY-MM-DD format.` }
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    return { error: `${label} must be a valid calendar date.` }
  }
  return { value: date }
}

function getPaginationValue(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum ? parsed : null
}

function getPagination(query) {
  const page = getPaginationValue(query.page, 1)
  const limit = getPaginationValue(query.limit, 10, MAX_PAGE_SIZE)
  return page === null || limit === null ? null : { page, limit }
}

function getLeaveQuery(query) {
  return query
    .populate({
      path: 'employee',
      select: 'employeeId user department employmentStatus',
      populate: [
        { path: 'user', select: 'name email' },
        { path: 'department', select: 'name' },
      ],
    })
    .populate('reviewedBy', 'name role')
    .lean()
}

async function findEmployeeForUser(userId) {
  const employee = await Employee.findOne({ user: userId })
    .select('_id user employmentStatus')
    .lean()
  if (!employee) {
    return { error: { status: 404, code: 'EMPLOYEE_PROFILE_NOT_FOUND', message: 'Employee profile not found.' } }
  }
  if (employee.employmentStatus === 'Inactive' || employee.employmentStatus === 'Terminated') {
    return { error: { status: 403, code: 'EMPLOYEE_INACTIVE', message: 'An active employee profile is required.' } }
  }
  return { employee }
}

function getInclusiveDays(startDate, endDate) {
  return Math.floor((endDate.getTime() - startDate.getTime()) / DAY_IN_MILLISECONDS) + 1
}

function getDaysInYearRange(startDate, endDate, year) {
  const rangeStart = Date.UTC(year, 0, 1)
  const rangeEnd = Date.UTC(year + 1, 0, 1) - DAY_IN_MILLISECONDS
  const clippedStart = Math.max(startDate.getTime(), rangeStart)
  const clippedEnd = Math.min(endDate.getTime(), rangeEnd)
  return clippedEnd < clippedStart
    ? 0
    : Math.floor((clippedEnd - clippedStart) / DAY_IN_MILLISECONDS) + 1
}

function getAllocations(policy) {
  return {
    annual: policy?.allocations?.annual ?? DEFAULT_ALLOCATIONS.annual,
    sick: policy?.allocations?.sick ?? DEFAULT_ALLOCATIONS.sick,
    casual: policy?.allocations?.casual ?? DEFAULT_ALLOCATIONS.casual,
  }
}

async function getApprovedLeaves(employeeId, startDate, endDate, leaveType, session) {
  const filter = {
    employee: employeeId,
    status: 'Approved',
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  }
  if (leaveType) filter.leaveType = leaveType
  const query = Leave.find(filter).select('leaveType startDate endDate')
  if (session) query.session(session)
  return query.lean()
}

async function getCurrentBalance(employeeId, year, policy) {
  const yearStart = new Date(Date.UTC(year, 0, 1))
  const yearEnd = new Date(Date.UTC(year + 1, 0, 1) - DAY_IN_MILLISECONDS)
  const approvedLeaves = await getApprovedLeaves(employeeId, yearStart, yearEnd)
  const usedDays = Object.fromEntries(LEAVE_TYPES.map((leaveType) => [leaveType, 0]))

  for (const leave of approvedLeaves) {
    usedDays[leave.leaveType] += getDaysInYearRange(leave.startDate, leave.endDate, year)
  }

  const allocations = getAllocations(policy)
  return {
    year,
    yearCycle: 'calendar',
    balances: {
      Annual: {
        allocatedDays: allocations.annual,
        usedDays: usedDays.Annual,
        remainingDays: Math.max(0, allocations.annual - usedDays.Annual),
      },
      Sick: {
        allocatedDays: allocations.sick,
        usedDays: usedDays.Sick,
        remainingDays: Math.max(0, allocations.sick - usedDays.Sick),
      },
      Casual: {
        allocatedDays: allocations.casual,
        usedDays: usedDays.Casual,
        remainingDays: Math.max(0, allocations.casual - usedDays.Casual),
      },
      Unpaid: {
        allocatedDays: null,
        usedDays: usedDays.Unpaid,
        remainingDays: null,
      },
    },
  }
}

async function hasSufficientPaidLeaveBalance(leave, session) {
  const allocationKey = PAID_LEAVE_ALLOCATIONS[leave.leaveType]
  if (!allocationKey) return true

  const policyQuery = LeavePolicy.findOne({ key: 'default' })
  if (session) policyQuery.session(session)
  const policy = await policyQuery.lean()
  const allocation = getAllocations(policy)[allocationKey]
  const firstYear = leave.startDate.getUTCFullYear()
  const lastYear = leave.endDate.getUTCFullYear()
  const approvedLeaves = await getApprovedLeaves(
    leave.employee,
    new Date(Date.UTC(firstYear, 0, 1)),
    new Date(Date.UTC(lastYear + 1, 0, 1) - DAY_IN_MILLISECONDS),
    leave.leaveType,
    session,
  )

  for (let year = firstYear; year <= lastYear; year += 1) {
    const requestedDays = getDaysInYearRange(leave.startDate, leave.endDate, year)
    const usedDays = approvedLeaves.reduce(
      (total, approvedLeave) => total + getDaysInYearRange(approvedLeave.startDate, approvedLeave.endDate, year),
      0,
    )
    if (usedDays + requestedDays > allocation) return false
  }
  return true
}

class LeaveReviewError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function withEmployeeApprovalLock(employeeId, operation) {
  const key = employeeId.toString()
  const previous = employeeApprovalLocks.get(key) || Promise.resolve()
  let release
  const current = new Promise((resolve) => {
    release = resolve
  })
  employeeApprovalLocks.set(key, current)
  await previous
  try {
    return await operation()
  } finally {
    release()
    if (employeeApprovalLocks.get(key) === current) employeeApprovalLocks.delete(key)
  }
}

async function approveLeaveWithProcessLock(leaveId, reviewerId, reviewComment) {
  const initialLeave = await Leave.findById(leaveId).select('employee').lean()
  if (!initialLeave) {
    throw new LeaveReviewError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.')
  }
  return withEmployeeApprovalLock(initialLeave.employee, async () => {
    const leave = await Leave.findById(leaveId).lean()
    if (!leave) throw new LeaveReviewError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.')
    if (leave.status !== 'Pending') {
      throw new LeaveReviewError(409, 'LEAVE_ALREADY_REVIEWED', 'Only Pending leave applications can be reviewed.')
    }

    const employee = await Employee.findById(leave.employee).select('user').lean()
    if (!employee) {
      throw new LeaveReviewError(404, 'EMPLOYEE_PROFILE_NOT_FOUND', 'Employee profile not found.')
    }
    if (employee.user.toString() === reviewerId.toString()) {
      throw new LeaveReviewError(403, 'SELF_REVIEW_FORBIDDEN', 'You cannot review your own leave application.')
    }
    if (!await hasSufficientPaidLeaveBalance(leave)) {
      throw new LeaveReviewError(
        409,
        'INSUFFICIENT_LEAVE_BALANCE',
        'The employee does not have enough remaining paid leave for this request.',
      )
    }

    const updatedLeave = await Leave.findOneAndUpdate(
      { _id: leaveId, status: 'Pending' },
      {
        $set: {
          status: 'Approved',
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
          reviewComment,
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedLeave) {
      throw new LeaveReviewError(409, 'LEAVE_ALREADY_REVIEWED', 'Only Pending leave applications can be reviewed.')
    }
    return updatedLeave
  })
}

function isTransactionsUnsupported(error) {
  return error.code === 20
    || /does not support transactions|transaction numbers are only allowed|replica set|mongos/i.test(error.message || '')
}

async function supportsMongoTransactions() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return false
  if (!transactionSupport) {
    transactionSupport = mongoose.connection.db.admin().command({ hello: 1 })
      .then((hello) => Boolean(hello.setName || hello.msg === 'isdbgrid'))
      .catch((error) => {
        transactionSupport = undefined
        throw error
      })
  }
  return transactionSupport
}

function policyResponse(policy) {
  return {
    allocations: getAllocations(policy),
    yearCycle: 'calendar',
  }
}

export async function listMyLeaves(request, response) {
  const pagination = getPagination(request.query)
  if (!pagination) {
    return sendApiError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }

  const employeeResult = await findEmployeeForUser(request.auth.userId)
  if (employeeResult.error) {
    return sendApiError(response, employeeResult.error.status, employeeResult.error.code, employeeResult.error.message)
  }
  const { employee } = employeeResult
  const filter = { employee: employee._id }
  const [leaves, total, pending, approved, rejected] = await Promise.all([
    getLeaveQuery(
      Leave.find(filter)
        .sort({ startDate: -1, createdAt: -1 })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit),
    ),
    Leave.countDocuments(filter),
    Leave.countDocuments({ ...filter, status: 'Pending' }),
    Leave.countDocuments({ ...filter, status: 'Approved' }),
    Leave.countDocuments({ ...filter, status: 'Rejected' }),
  ])
  return response.status(200).json({
    success: true,
    data: {
      leaves,
      summary: { total, pending, approved, rejected },
      pagination: {
        ...pagination,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    },
    message: 'Your leave applications loaded.',
  })
}

export async function createLeave(request, response) {
  const body = request.body
  const allowedFields = new Set(['leaveType', 'startDate', 'endDate', 'reason'])
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendApiError(response, 400, 'INVALID_LEAVE_REQUEST', 'Request body must be an object.')
  }
  const unknownField = Object.keys(body).find((field) => !allowedFields.has(field))
  if (unknownField) {
    return sendApiError(response, 400, 'INVALID_LEAVE_REQUEST', `Unsupported leave field: ${unknownField}.`)
  }
  if (typeof body.leaveType !== 'string' || !LEAVE_TYPES.includes(body.leaveType)) {
    return sendApiError(response, 400, 'INVALID_LEAVE_TYPE', `Leave type must be one of: ${LEAVE_TYPES.join(', ')}.`)
  }
  const parsedStart = parseDate(body.startDate, 'Start date')
  if (parsedStart.error) return sendApiError(response, 400, 'INVALID_START_DATE', parsedStart.error)
  const parsedEnd = parseDate(body.endDate, 'End date')
  if (parsedEnd.error) return sendApiError(response, 400, 'INVALID_END_DATE', parsedEnd.error)
  if (parsedStart.value > parsedEnd.value) {
    return sendApiError(response, 400, 'INVALID_DATE_RANGE', 'Start date must be on or before end date.')
  }
  if (
    typeof body.reason !== 'string'
    || !body.reason.trim()
    || body.reason.trim().length > MAX_REASON_LENGTH
  ) {
    return sendApiError(response, 400, 'INVALID_REASON', `Reason is required and must be at most ${MAX_REASON_LENGTH} characters.`)
  }

  const employeeResult = await findEmployeeForUser(request.auth.userId)
  if (employeeResult.error) {
    return sendApiError(response, employeeResult.error.status, employeeResult.error.code, employeeResult.error.message)
  }
  const { employee } = employeeResult
  const overlappingLeave = await Leave.exists({
    employee: employee._id,
    status: { $in: ['Pending', 'Approved'] },
    startDate: { $lte: parsedEnd.value },
    endDate: { $gte: parsedStart.value },
  })
  if (overlappingLeave) {
    return sendApiError(response, 409, 'LEAVE_DATE_OVERLAP', 'This application overlaps a Pending or Approved leave request.')
  }

  const leave = await Leave.create({
    employee: employee._id,
    leaveType: body.leaveType,
    startDate: parsedStart.value,
    endDate: parsedEnd.value,
    totalDays: getInclusiveDays(parsedStart.value, parsedEnd.value),
    reason: body.reason.trim(),
    status: 'Pending',
  })
  const result = await getLeaveQuery(Leave.findById(leave._id))
  return response.status(201).json({
    success: true,
    data: { leave: result },
    message: 'Leave application submitted for review.',
  })
}

export async function getLeave(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Leave ID must be a valid MongoDB ObjectId.')
  }

  const filter = { _id: request.params.id }
  if (request.user.role === 'Employee') {
    const employeeResult = await findEmployeeForUser(request.auth.userId)
    if (employeeResult.error) {
      return sendApiError(response, employeeResult.error.status, employeeResult.error.code, employeeResult.error.message)
    }
    filter.employee = employeeResult.employee._id
  }

  const leave = await getLeaveQuery(Leave.findOne(filter))
  if (!leave) return sendApiError(response, 404, 'LEAVE_NOT_FOUND', 'Leave application not found.')
  return response.status(200).json({
    success: true,
    data: { leave },
    message: 'Leave application loaded.',
  })
}

export async function cancelMyLeave(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Leave ID must be a valid MongoDB ObjectId.')
  }
  const employeeResult = await findEmployeeForUser(request.auth.userId)
  if (employeeResult.error) {
    return sendApiError(response, employeeResult.error.status, employeeResult.error.code, employeeResult.error.message)
  }
  const { employee } = employeeResult
  const leave = await Leave.findById(request.params.id).select('employee status').lean()
  if (!leave || leave.employee.toString() !== employee._id.toString()) {
    return sendApiError(response, 404, 'LEAVE_NOT_FOUND', 'Leave application not found.')
  }
  if (leave.status !== 'Pending') {
    return sendApiError(response, 409, 'LEAVE_NOT_PENDING', 'Only Pending leave applications can be cancelled.')
  }

  const cancelled = await Leave.findOneAndUpdate(
    { _id: request.params.id, employee: employee._id, status: 'Pending' },
    { $set: { status: 'Cancelled' } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!cancelled) {
    return sendApiError(response, 409, 'LEAVE_NOT_PENDING', 'Only Pending leave applications can be cancelled.')
  }
  const result = await getLeaveQuery(Leave.findById(cancelled._id))
  return response.status(200).json({
    success: true,
    data: { leave: result },
    message: 'Leave application cancelled.',
  })
}

export async function getMyLeaveBalance(request, response) {
  const employeeResult = await findEmployeeForUser(request.auth.userId)
  if (employeeResult.error) {
    return sendApiError(response, employeeResult.error.status, employeeResult.error.code, employeeResult.error.message)
  }
  const policy = await LeavePolicy.findOne({ key: 'default' }).lean()
  const balance = await getCurrentBalance(
    employeeResult.employee._id,
    new Date().getUTCFullYear(),
    policy,
  )
  return response.status(200).json({
    success: true,
    data: { balance },
    message: 'Leave balance loaded.',
  })
}

async function getEmployeeFilterIds(search, departmentId) {
  const filters = []
  if (departmentId) {
    const departmentEmployees = await Employee.find({ department: departmentId }).select('_id').lean()
    filters.push(new Set(departmentEmployees.map(({ _id }) => _id.toString())))
  }
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i')
    const users = await User.find({
      role: 'Employee',
      $or: [{ name: expression }, { email: expression }],
    }).select('_id').lean()
    const matchingEmployees = await Employee.find({
      $or: [
        { employeeId: expression },
        { user: { $in: users.map(({ _id }) => _id) } },
      ],
    }).select('_id').lean()
    filters.push(new Set(matchingEmployees.map(({ _id }) => _id.toString())))
  }
  if (filters.length === 0) return null
  return [...filters[0]].filter((id) => filters.every((filter) => filter.has(id)))
}

export async function listLeaves(request, response) {
  const pagination = getPagination(request.query)
  if (!pagination) {
    return sendApiError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }

  const query = request.query
  const filter = {}
  let search = ''
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.length > MAX_SEARCH_LENGTH) {
      return sendApiError(response, 400, 'INVALID_SEARCH', `Search must be at most ${MAX_SEARCH_LENGTH} characters.`)
    }
    search = query.search.trim()
  }
  if (query.employee !== undefined) {
    if (typeof query.employee !== 'string' || !mongoose.isObjectIdOrHexString(query.employee)) {
      return sendApiError(response, 400, 'INVALID_EMPLOYEE_ID', 'Employee filter must be a valid MongoDB ObjectId.')
    }
    const employee = await Employee.findById(query.employee).select('_id').lean()
    if (!employee) {
      filter.employee = { $in: [] }
    } else {
      filter.employee = employee._id
    }
  }
  if (query.department !== undefined) {
    if (typeof query.department !== 'string' || !mongoose.isObjectIdOrHexString(query.department)) {
      return sendApiError(response, 400, 'INVALID_DEPARTMENT_ID', 'Department filter must be a valid MongoDB ObjectId.')
    }
    const department = await Department.findById(query.department).select('_id').lean()
    if (!department) filter.employee = { $in: [] }
  }
  if (query.leaveType !== undefined) {
    if (typeof query.leaveType !== 'string' || !LEAVE_TYPES.includes(query.leaveType)) {
      return sendApiError(response, 400, 'INVALID_LEAVE_TYPE', `Leave type must be one of: ${LEAVE_TYPES.join(', ')}.`)
    }
    filter.leaveType = query.leaveType
  }
  if (query.status !== undefined) {
    if (typeof query.status !== 'string' || !LEAVE_STATUSES.includes(query.status)) {
      return sendApiError(response, 400, 'INVALID_STATUS', `Status must be one of: ${LEAVE_STATUSES.join(', ')}.`)
    }
    filter.status = query.status
  }

  let startDate
  let endDate
  if (query.from !== undefined) {
    const parsed = parseDate(query.from, 'From date')
    if (parsed.error) return sendApiError(response, 400, 'INVALID_DATE_FILTER', parsed.error)
    startDate = parsed.value
  }
  if (query.to !== undefined) {
    const parsed = parseDate(query.to, 'To date')
    if (parsed.error) return sendApiError(response, 400, 'INVALID_DATE_FILTER', parsed.error)
    endDate = parsed.value
  }
  if (startDate && endDate && startDate > endDate) {
    return sendApiError(response, 400, 'INVALID_DATE_FILTER', 'From date must be on or before to date.')
  }
  if (startDate) filter.endDate = { $gte: startDate }
  if (endDate) filter.startDate = { $lte: endDate }

  const departmentId = query.department
  const matchingEmployeeIds = await getEmployeeFilterIds(search, departmentId)
  if (matchingEmployeeIds) {
    const currentFilter = filter.employee
    const currentIds = currentFilter?._id
      ? [currentFilter._id.toString()]
      : currentFilter?.$in
        ? currentFilter.$in.map((id) => id.toString())
        : null
    const ids = currentIds
      ? matchingEmployeeIds.filter((id) => currentIds.includes(id))
      : matchingEmployeeIds
    filter.employee = { $in: ids }
  }

  const sortBy = query.sortBy === undefined ? 'createdAt' : query.sortBy
  if (typeof sortBy !== 'string' || !SORT_FIELDS.includes(sortBy)) {
    return sendApiError(response, 400, 'INVALID_SORT', `Sort field must be one of: ${SORT_FIELDS.join(', ')}.`)
  }
  const sortOrder = query.sortOrder === undefined ? 'desc' : query.sortOrder
  if (typeof sortOrder !== 'string' || !['asc', 'desc'].includes(sortOrder)) {
    return sendApiError(response, 400, 'INVALID_SORT', 'Sort order must be asc or desc.')
  }
  const direction = sortOrder === 'asc' ? 1 : -1
  const [leaves, total] = await Promise.all([
    getLeaveQuery(
      Leave.find(filter)
        .sort({ [sortBy]: direction, _id: direction })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit),
    ),
    Leave.countDocuments(filter),
  ])
  return response.status(200).json({
    success: true,
    data: {
      leaves,
      pagination: {
        ...pagination,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    },
    message: 'Leave applications loaded.',
  })
}

export async function reviewLeave(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Leave ID must be a valid MongoDB ObjectId.')
  }
  const body = request.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendApiError(response, 400, 'INVALID_REVIEW', 'Review body must be an object.')
  }
  const unknownField = Object.keys(body).find((field) => !['status', 'reviewComment'].includes(field))
  if (unknownField) return sendApiError(response, 400, 'INVALID_REVIEW', `Unsupported review field: ${unknownField}.`)
  if (typeof body.status !== 'string' || !REVIEW_STATUSES.includes(body.status)) {
    return sendApiError(response, 400, 'INVALID_REVIEW_STATUS', 'Review status must be Approved or Rejected.')
  }
  const reviewComment = body.reviewComment === undefined ? '' : body.reviewComment
  if (
    typeof reviewComment !== 'string'
    || reviewComment.trim().length > MAX_REASON_LENGTH
  ) {
    return sendApiError(response, 400, 'INVALID_REVIEW_COMMENT', `Review comment must be at most ${MAX_REASON_LENGTH} characters.`)
  }

  let updated
  if (body.status === 'Rejected') {
    const leave = await Leave.findById(request.params.id).lean()
    if (!leave) return sendApiError(response, 404, 'LEAVE_NOT_FOUND', 'Leave application not found.')
    if (leave.status !== 'Pending') {
      return sendApiError(response, 409, 'LEAVE_ALREADY_REVIEWED', 'Only Pending leave applications can be reviewed.')
    }
    const employee = await Employee.findById(leave.employee).select('user').lean()
    if (!employee) return sendApiError(response, 404, 'EMPLOYEE_PROFILE_NOT_FOUND', 'Employee profile not found.')
    if (employee.user.toString() === request.auth.userId.toString()) {
      return sendApiError(response, 403, 'SELF_REVIEW_FORBIDDEN', 'You cannot review your own leave application.')
    }
    updated = await Leave.findOneAndUpdate(
      { _id: request.params.id, status: 'Pending' },
      {
        $set: {
          status: 'Rejected',
          reviewedBy: request.auth.userId,
          reviewedAt: new Date(),
          reviewComment: reviewComment.trim(),
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updated) {
      return sendApiError(response, 409, 'LEAVE_ALREADY_REVIEWED', 'Only Pending leave applications can be reviewed.')
    }
    const result = await getLeaveQuery(Leave.findById(updated._id))
    return response.status(200).json({
      success: true,
      data: { leave: result },
      message: 'Leave application rejected.',
    })
  }

  let useProcessLock = !await supportsMongoTransactions()
  if (!useProcessLock) {
    const session = await mongoose.startSession()
    try {
      await session.withTransaction(async () => {
        const leaveQuery = Leave.findById(request.params.id).session(session)
        const leave = await leaveQuery.lean()
        if (!leave) throw new LeaveReviewError(404, 'LEAVE_NOT_FOUND', 'Leave application not found.')
        if (leave.status !== 'Pending') {
          throw new LeaveReviewError(409, 'LEAVE_ALREADY_REVIEWED', 'Only Pending leave applications can be reviewed.')
        }

        const employee = await Employee.findOneAndUpdate(
          { _id: leave.employee },
          { $inc: { leaveBalanceVersion: 1 } },
          { returnDocument: 'after', session },
        ).select('user')
        if (!employee) {
          throw new LeaveReviewError(404, 'EMPLOYEE_PROFILE_NOT_FOUND', 'Employee profile not found.')
        }
        if (employee.user.toString() === request.auth.userId.toString()) {
          throw new LeaveReviewError(403, 'SELF_REVIEW_FORBIDDEN', 'You cannot review your own leave application.')
        }

        if (!await hasSufficientPaidLeaveBalance(leave, session)) {
          throw new LeaveReviewError(
            409,
            'INSUFFICIENT_LEAVE_BALANCE',
            'The employee does not have enough remaining paid leave for this request.',
          )
        }
        updated = await Leave.findOneAndUpdate(
          { _id: request.params.id, status: 'Pending' },
          {
            $set: {
              status: 'Approved',
              reviewedBy: request.auth.userId,
              reviewedAt: new Date(),
              reviewComment: reviewComment.trim(),
            },
          },
          { returnDocument: 'after', runValidators: true, session },
        )
        if (!updated) {
          throw new LeaveReviewError(409, 'LEAVE_ALREADY_REVIEWED', 'Only Pending leave applications can be reviewed.')
        }
      })
    } catch (error) {
      if (error instanceof LeaveReviewError) {
        return sendApiError(response, error.status, error.code, error.message)
      }
      if (isTransactionsUnsupported(error)) {
        return sendApiError(
          response,
          503,
          'TRANSACTIONS_UNAVAILABLE',
          'MongoDB reported transaction support but could not perform the leave approval safely.',
        )
      } else {
        throw error
      }
    } finally {
      await session.endSession()
    }
  }

  if (useProcessLock) {
    try {
      updated = await approveLeaveWithProcessLock(
        request.params.id,
        request.auth.userId,
        reviewComment.trim(),
      )
    } catch (error) {
      if (error instanceof LeaveReviewError) {
        return sendApiError(response, error.status, error.code, error.message)
      }
      throw error
    }
  }

  const result = await getLeaveQuery(Leave.findById(updated._id))
  return response.status(200).json({
    success: true,
    data: { leave: result },
    message: `Leave application ${body.status.toLowerCase()}.`,
  })
}

export async function getLeaveStats(_request, response) {
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
  const [total, pending, approved, rejected, cancelled, currentMonth] = await Promise.all([
    Leave.countDocuments({}),
    Leave.countDocuments({ status: 'Pending' }),
    Leave.countDocuments({ status: 'Approved' }),
    Leave.countDocuments({ status: 'Rejected' }),
    Leave.countDocuments({ status: 'Cancelled' }),
    Leave.countDocuments({ createdAt: { $gte: monthStart, $lt: nextMonthStart } }),
  ])
  return response.status(200).json({
    success: true,
    data: { total, pending, approved, rejected, cancelled, currentMonth },
    message: 'Leave statistics loaded.',
  })
}

export async function getLeavePolicy(_request, response) {
  const policy = await LeavePolicy.findOne({ key: 'default' }).lean()
  return response.status(200).json({
    success: true,
    data: { policy: policyResponse(policy) },
    message: 'Leave policy loaded.',
  })
}

export async function updateLeavePolicy(request, response) {
  const body = request.body
  if (
    !body
    || typeof body !== 'object'
    || Array.isArray(body)
    || Object.keys(body).some((field) => field !== 'allocations')
    || !body.allocations
    || typeof body.allocations !== 'object'
    || Array.isArray(body.allocations)
  ) {
    return sendApiError(response, 400, 'INVALID_LEAVE_POLICY', 'Provide annual, sick, and casual allocations.')
  }
  const allocationFields = ['annual', 'sick', 'casual']
  if (
    Object.keys(body.allocations).length !== allocationFields.length
    || allocationFields.some((field) => (
      !Object.hasOwn(body.allocations, field)
      || !Number.isInteger(body.allocations[field])
      || body.allocations[field] < 0
      || body.allocations[field] > 366
    ))
  ) {
    return sendApiError(response, 400, 'INVALID_LEAVE_POLICY', 'Each allocation must be a whole number from 0 to 366 days.')
  }

  const policy = await LeavePolicy.findOneAndUpdate(
    { key: 'default' },
    {
      $set: { allocations: body.allocations },
      $setOnInsert: { key: 'default', yearCycle: 'calendar' },
    },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  ).lean()
  return response.status(200).json({
    success: true,
    data: { policy: policyResponse(policy) },
    message: 'Leave policy updated.',
  })
}
