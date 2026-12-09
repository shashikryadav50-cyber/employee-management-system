import mongoose from 'mongoose'
import PDFDocument from 'pdfkit'
import Employee from '../models/Employee.js'
import MonthlyPayroll from '../models/MonthlyPayroll.js'
import SalaryStructure from '../models/SalaryStructure.js'
import User from '../models/User.js'
import { calculateSalaryAmounts, createPayrollSnapshot } from '../services/salaryCalculator.js'
import { sendApiError } from '../utils/http.js'

const MAX_PAGE_SIZE = 100
const MAX_SALARY_AMOUNT = 999999999999
const EMPLOYEE_STATUSES_WITH_PAYROLL = ['Active', 'On Leave']
const SALARY_AMOUNT_FIELDS = [
  'basicSalary',
  'houseRentAllowance',
  'medicalAllowance',
  'travelAllowance',
  'otherAllowances',
  'providentFundDeduction',
  'professionalTax',
  'otherDeductions',
]
const STRUCTURE_FIELDS = [
  'employee',
  ...SALARY_AMOUNT_FIELDS,
  'currency',
  'effectiveFrom',
  'status',
]

const sendError = sendApiError

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function readPagination(query) {
  function readValue(value, fallback, maximum) {
    if (value === undefined) return fallback
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
    const parsed = Number(value)
    return Number.isSafeInteger(parsed) && parsed <= maximum ? parsed : null
  }

  const page = readValue(query.page, 1, Number.MAX_SAFE_INTEGER)
  const limit = readValue(query.limit, 10, MAX_PAGE_SIZE)
  if (
    page === null
    || limit === null
    || !Number.isSafeInteger((page - 1) * limit)
  ) return null
  return { page, limit }
}

function readSearch(value) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > 100) return null
  return value.trim()
}

function readDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date
}

function readPeriodValue(value, minimum, maximum) {
  if (
    typeof value !== 'number'
    && (typeof value !== 'string' || !/^\d+$/.test(value))
  ) return null
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : null
}

function readSalaryStructureInput(body, { creating = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be an object.' }
  }
  const unknownFields = Object.keys(body).filter((field) => !STRUCTURE_FIELDS.includes(field))
  if (unknownFields.length) return { error: `Unsupported salary field: ${unknownFields[0]}.` }

  const values = {}
  if (creating) {
    if (typeof body.employee !== 'string' || !mongoose.isObjectIdOrHexString(body.employee)) {
      return { error: 'Choose a valid employee.' }
    }
    values.employee = body.employee
  } else if (body.employee !== undefined) {
    return { error: 'The employee linked to a salary structure cannot be changed.' }
  }

  if (creating && body.basicSalary === undefined) {
    return { error: 'Basic salary is required.' }
  }

  for (const field of SALARY_AMOUNT_FIELDS) {
    if (body[field] === undefined) {
      if (creating && field !== 'basicSalary') values[field] = 0
      continue
    }
    const amount = body[field]
    if (
      typeof amount !== 'number'
      || !Number.isFinite(amount)
      || amount < 0
      || amount > MAX_SALARY_AMOUNT
    ) {
      return { error: `${field} must be a non-negative number within the supported range.` }
    }
    values[field] = Math.round((amount + Number.EPSILON) * 100) / 100
  }

  if (body.currency !== undefined) {
    if (body.currency !== 'INR') return { error: 'Only INR currency is supported.' }
    values.currency = body.currency
  } else if (creating) {
    values.currency = 'INR'
  }

  if (body.effectiveFrom !== undefined) {
    const effectiveFrom = readDate(body.effectiveFrom)
    if (!effectiveFrom) return { error: 'Effective date must be a valid YYYY-MM-DD date.' }
    values.effectiveFrom = effectiveFrom
  } else if (creating) {
    return { error: 'Effective date is required.' }
  }

  if (body.status !== undefined) {
    if (!['Active', 'Inactive'].includes(body.status)) {
      return { error: 'Salary status must be Active or Inactive.' }
    }
    if (creating && body.status === 'Inactive') {
      return { error: 'New salary structures must be Active; replacement structures preserve older records as Inactive.' }
    }
    values.status = body.status
  } else if (creating) {
    values.status = 'Active'
  }

  if (!creating && Object.keys(values).length === 0) {
    return { error: 'Provide at least one salary field to update.' }
  }

  const salary = { ...values }
  if (!creating) {
    for (const field of SALARY_AMOUNT_FIELDS) {
      if (salary[field] === undefined) salary[field] = 0
    }
  }
  const currentAmounts = calculateSalaryAmounts(salary)
  const hasAllSalaryFields = creating
    || SALARY_AMOUNT_FIELDS.every((field) => body[field] !== undefined)
  if (hasAllSalaryFields) {
    if (
      currentAmounts.totalAllowances > MAX_SALARY_AMOUNT
      || currentAmounts.grossSalary > MAX_SALARY_AMOUNT
      || currentAmounts.totalDeductions > MAX_SALARY_AMOUNT
      || currentAmounts.netSalary > MAX_SALARY_AMOUNT
    ) {
      return { error: 'Calculated salary totals exceed the supported amount.' }
    }
    if (currentAmounts.netSalary < 0) return { error: 'Total deductions cannot exceed gross salary.' }
  }

  return { values }
}

function readPayrollPeriod(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be an object containing a month and year.' }
  }
  const unknownFields = Object.keys(body).filter((field) => !['month', 'year'].includes(field))
  if (unknownFields.length) return { error: `Unsupported payroll generation field: ${unknownFields[0]}.` }
  const month = readPeriodValue(body?.month, 1, 12)
  const year = readPeriodValue(body?.year, 2000, 2100)
  if (month === null || year === null) {
    return { error: 'Month must be 1–12 and year must be between 2000 and 2100.' }
  }
  return { month, year }
}

function buildEmployeeFilter(search, department) {
  const conditions = []
  if (department) conditions.push({ department })
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    return User.find({ $or: [{ name: regex }, { email: regex }] })
      .select('_id')
      .lean()
      .then((users) => {
        conditions.push({
          $or: [
            { employeeId: regex },
            { user: { $in: users.map(({ _id }) => _id) } },
          ],
        })
        return conditions.length > 1 ? { $and: conditions } : conditions[0]
      })
  }
  return Promise.resolve(conditions.length > 1 ? { $and: conditions } : conditions[0] || {})
}

function populateStructure(query) {
  return query
    .populate({
      path: 'employee',
      select: 'employeeId designation joiningDate employmentStatus department',
      populate: [
        { path: 'user', select: 'name email' },
        { path: 'department', select: 'name' },
      ],
    })
    .populate('createdBy', 'name email')
}

function populatePayroll(query) {
  return query
    .populate({
      path: 'employee',
      select: 'employeeId designation joiningDate employmentStatus department',
      populate: [
        { path: 'user', select: 'name email' },
        { path: 'department', select: 'name' },
      ],
    })
    .populate('generatedBy', 'name email')
}

function addSalaryCalculations(structure) {
  if (!structure) return null
  return { ...structure, calculations: calculateSalaryAmounts(structure) }
}

function addPayrollCalculations(payroll) {
  if (!payroll) return null
  return { ...payroll, calculations: calculateSalaryAmounts(payroll) }
}

function isDuplicateKey(error) {
  return error?.code === 11000
}

const employeeLocks = new Map()

async function withEmployeeLock(employeeId, action) {
  const key = employeeId.toString()
  const previous = employeeLocks.get(key) || Promise.resolve()
  let release
  const current = new Promise((resolve) => {
    release = resolve
  })
  employeeLocks.set(key, current)
  await previous
  try {
    return await action()
  } finally {
    release()
    if (employeeLocks.get(key) === current) employeeLocks.delete(key)
  }
}

async function requirePayrollEligibleEmployee(employeeId) {
  const employee = await Employee.findById(employeeId)
    .select('_id employeeId employmentStatus')
    .lean()
  if (!employee) return { error: 'Employee profile not found.', status: 404 }
  if (!EMPLOYEE_STATUSES_WITH_PAYROLL.includes(employee.employmentStatus)) {
    return { error: 'Payroll can only be managed for active or on-leave employees.', status: 409 }
  }
  return { employee }
}

export async function listSalaryEmployees(request, response) {
  const pagination = readPagination(request.query)
  const search = readSearch(request.query.search)
  if (!pagination) {
    return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }
  if (search === null) {
    return sendError(response, 400, 'INVALID_SEARCH', 'Search must be a string of at most 100 characters.')
  }

  const employeeFilter = { employmentStatus: { $in: EMPLOYEE_STATUSES_WITH_PAYROLL } }
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    const users = await User.find({ $or: [{ name: regex }, { email: regex }] }).select('_id').lean()
    employeeFilter.$or = [
      { employeeId: regex },
      { user: { $in: users.map(({ _id }) => _id) } },
    ]
  }

  const [employees, total] = await Promise.all([
    Employee.find(employeeFilter)
      .populate('user', 'name email')
      .populate('department', 'name')
      .sort({ employeeId: 1 })
      .skip((pagination.page - 1) * pagination.limit)
      .limit(pagination.limit)
      .lean(),
    Employee.countDocuments(employeeFilter),
  ])
  const employeeIds = employees.map(({ _id }) => _id)
  const activeStructures = await SalaryStructure.find({
    employee: { $in: employeeIds },
    status: 'Active',
  }).select('employee').lean()
  const activeStructureIds = new Set(activeStructures.map(({ employee }) => employee.toString()))

  return response.status(200).json({
    success: true,
    data: {
      employees: employees.map((employee) => ({
        _id: employee._id,
        employeeId: employee.employeeId,
        designation: employee.designation,
        employmentStatus: employee.employmentStatus,
        user: employee.user,
        department: employee.department,
        hasActiveSalaryStructure: activeStructureIds.has(employee._id.toString()),
      })),
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    },
    message: 'Eligible employees loaded.',
  })
}

export async function listSalaryStructures(request, response) {
  const pagination = readPagination(request.query)
  const search = readSearch(request.query.search)
  if (!pagination) {
    return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }
  if (search === null) {
    return sendError(response, 400, 'INVALID_SEARCH', 'Search must be a string of at most 100 characters.')
  }

  const employeeFilter = {}
  if (request.query.department !== undefined) {
    if (
      typeof request.query.department !== 'string'
      || !mongoose.isObjectIdOrHexString(request.query.department)
    ) {
      return sendError(response, 400, 'INVALID_DEPARTMENT_ID', 'Department filter must be a valid MongoDB ObjectId.')
    }
    employeeFilter.department = request.query.department
  }
  const employeeQuery = await buildEmployeeFilter(search, employeeFilter.department)
  const hasEmployeeFilters = Boolean(search || employeeFilter.department)
  const employeeIds = hasEmployeeFilters
    ? await Employee.find(employeeQuery).select('_id').lean()
    : null

  const filter = {}
  if (request.query.status !== undefined) {
    if (!['Active', 'Inactive'].includes(request.query.status)) {
      return sendError(response, 400, 'INVALID_STATUS', 'Status must be Active or Inactive.')
    }
    filter.status = request.query.status
  }
  if (hasEmployeeFilters) filter.employee = { $in: employeeIds.map(({ _id }) => _id) }

  const [structures, total] = await Promise.all([
    populateStructure(
      SalaryStructure.find(filter)
        .sort({ effectiveFrom: -1, createdAt: -1 })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit),
    ).lean(),
    SalaryStructure.countDocuments(filter),
  ])
  return response.status(200).json({
    success: true,
    data: {
      salaryStructures: structures.map(addSalaryCalculations),
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    },
    message: 'Salary structures loaded.',
  })
}

export async function getSalaryStructure(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendError(response, 400, 'INVALID_ID', 'Salary structure ID must be a valid MongoDB ObjectId.')
  }
  const structure = await populateStructure(SalaryStructure.findById(request.params.id)).lean()
  if (!structure) return sendError(response, 404, 'SALARY_STRUCTURE_NOT_FOUND', 'Salary structure not found.')
  return response.status(200).json({
    success: true,
    data: { salaryStructure: addSalaryCalculations(structure) },
    message: 'Salary structure loaded.',
  })
}

export async function listEmployeeSalaryStructures(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.employeeId)) {
    return sendError(response, 400, 'INVALID_ID', 'Employee ID must be a valid MongoDB ObjectId.')
  }
  const employee = await Employee.findById(request.params.employeeId)
    .populate('user', 'name email')
    .populate('department', 'name')
    .lean()
  if (!employee) return sendError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.')

  const structures = await populateStructure(
    SalaryStructure.find({ employee: employee._id }).sort({ effectiveFrom: -1, createdAt: -1 }),
  ).lean()
  return response.status(200).json({
    success: true,
    data: {
      employee: {
        _id: employee._id,
        employeeId: employee.employeeId,
        user: employee.user,
        department: employee.department,
      },
      salaryStructures: structures.map(addSalaryCalculations),
    },
    message: 'Employee salary history loaded.',
  })
}

async function restoreActiveStructure(structureId) {
  const candidate = await SalaryStructure.findById(structureId).select('employee')
  if (!candidate) throw new Error('The previous salary structure could not be found for rollback.')
  const active = await SalaryStructure.findOne({
    employee: candidate.employee,
    status: 'Active',
  }).select('_id')
  if (active && active._id.toString() !== structureId.toString()) return
  const restored = await SalaryStructure.findByIdAndUpdate(
    structureId,
    { $set: { status: 'Active' } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!restored) throw new Error('The previous active salary structure could not be restored.')
}

export async function createSalaryStructure(request, response) {
  const { values, error } = readSalaryStructureInput(request.body, { creating: true })
  if (error) return sendError(response, 400, 'INVALID_SALARY_STRUCTURE', error)
  const eligible = await requirePayrollEligibleEmployee(values.employee)
  if (eligible.error) return sendError(response, eligible.status, 'EMPLOYEE_NOT_ELIGIBLE', eligible.error)

  return withEmployeeLock(values.employee, async () => {
    let previousActive = null
    if (values.status === 'Active') {
      const currentActive = await SalaryStructure.findOne({
        employee: values.employee,
        status: 'Active',
      }).select('_id effectiveFrom')
      if (
        currentActive?.effectiveFrom
        && values.effectiveFrom < currentActive.effectiveFrom
      ) {
        return sendError(response, 400, 'INVALID_EFFECTIVE_DATE', 'A replacement salary structure cannot take effect before the current active structure.')
      }
      previousActive = await SalaryStructure.findOneAndUpdate(
        { employee: values.employee, status: 'Active' },
        { $set: { status: 'Inactive' } },
        { returnDocument: 'after' },
      )
    }

    let created
    try {
      const [createdRecord] = await SalaryStructure.create([{
        ...values,
        createdBy: request.user.id,
      }])
      created = createdRecord
    } catch (createError) {
      if (previousActive) {
        try {
          await restoreActiveStructure(previousActive._id)
        } catch (rollbackError) {
          console.error('Salary structure rollback failed:', rollbackError.message)
          throw new AggregateError(
            [createError, rollbackError],
            'Salary structure creation failed and the previous active structure could not be restored.',
          )
        }
      }
      if (isDuplicateKey(createError)) {
        return sendError(response, 409, 'ACTIVE_SALARY_EXISTS', 'An active salary structure already exists for this employee. Refresh and try again.')
      }
      throw createError
    }
    return response.status(201).json({
      success: true,
      data: { salaryStructure: addSalaryCalculations(created.toObject()) },
      message: 'Salary structure created. The previous structure remains in salary history.',
    })
  })
}

export async function updateSalaryStructure(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendError(response, 400, 'INVALID_ID', 'Salary structure ID must be a valid MongoDB ObjectId.')
  }
  const { values, error } = readSalaryStructureInput(request.body)
  if (error) return sendError(response, 400, 'INVALID_SALARY_STRUCTURE', error)
  const structure = await SalaryStructure.findById(request.params.id)
  if (!structure) return sendError(response, 404, 'SALARY_STRUCTURE_NOT_FOUND', 'Salary structure not found.')
  if (values.status === 'Active' || (values.status === undefined && structure.status === 'Active')) {
    const eligible = await requirePayrollEligibleEmployee(structure.employee)
    if (eligible.error) return sendError(response, eligible.status, 'EMPLOYEE_NOT_ELIGIBLE', eligible.error)
  }
  const updatedAmounts = calculateSalaryAmounts({ ...structure.toObject(), ...values })
  if (
    updatedAmounts.totalAllowances > MAX_SALARY_AMOUNT
    || updatedAmounts.grossSalary > MAX_SALARY_AMOUNT
    || updatedAmounts.totalDeductions > MAX_SALARY_AMOUNT
    || updatedAmounts.netSalary > MAX_SALARY_AMOUNT
  ) {
    return sendError(response, 400, 'INVALID_SALARY_STRUCTURE', 'Calculated salary totals exceed the supported amount.')
  }
  if (updatedAmounts.netSalary < 0) {
    return sendError(response, 400, 'INVALID_SALARY_STRUCTURE', 'Total deductions cannot exceed gross salary.')
  }

  return withEmployeeLock(structure.employee, async () => {
    let deactivatedStructure = null
    if (values.status === 'Active') {
      const currentActive = await SalaryStructure.findOne({
        employee: structure.employee,
        status: 'Active',
        _id: { $ne: structure._id },
      }).select('_id effectiveFrom')
      const effectiveFrom = values.effectiveFrom || structure.effectiveFrom
      if (currentActive?.effectiveFrom && effectiveFrom < currentActive.effectiveFrom) {
        return sendError(response, 400, 'INVALID_EFFECTIVE_DATE', 'An active salary structure cannot take effect before the current active structure.')
      }
      if (currentActive) {
        deactivatedStructure = await SalaryStructure.findOneAndUpdate(
          {
            employee: structure.employee,
            status: 'Active',
            _id: { $ne: structure._id },
          },
          { $set: { status: 'Inactive' } },
          { returnDocument: 'after' },
        )
      }
    }

    let updated
    try {
      updated = await SalaryStructure.findByIdAndUpdate(
        structure._id,
        { $set: values },
        { returnDocument: 'after', runValidators: true },
      )
    } catch (updateError) {
      if (deactivatedStructure) {
        try {
          await restoreActiveStructure(deactivatedStructure._id)
        } catch (rollbackError) {
          console.error('Salary structure update rollback failed:', rollbackError.message)
          throw new AggregateError(
            [updateError, rollbackError],
            'Salary structure update failed and the previous active structure could not be restored.',
          )
        }
      }
      if (isDuplicateKey(updateError)) {
        return sendError(response, 409, 'ACTIVE_SALARY_EXISTS', 'An active salary structure already exists for this employee.')
      }
      throw updateError
    }
    if (!updated) {
      if (deactivatedStructure) await restoreActiveStructure(deactivatedStructure._id)
      return sendError(response, 404, 'SALARY_STRUCTURE_NOT_FOUND', 'Salary structure not found.')
    }
    return response.status(200).json({
      success: true,
      data: { salaryStructure: addSalaryCalculations(updated.toObject()) },
      message: 'Salary structure updated.',
    })
  })
}

export async function listPayroll(request, response) {
  const pagination = readPagination(request.query)
  const search = readSearch(request.query.search)
  if (!pagination) {
    return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }
  if (search === null) {
    return sendError(response, 400, 'INVALID_SEARCH', 'Search must be a string of at most 100 characters.')
  }

  const filter = {}
  if (request.query.month !== undefined) {
    const month = readPeriodValue(request.query.month, 1, 12)
    if (month === null) return sendError(response, 400, 'INVALID_MONTH', 'Month must be an integer from 1 to 12.')
    filter.month = month
  }
  if (request.query.year !== undefined) {
    const year = readPeriodValue(request.query.year, 2000, 2100)
    if (year === null) return sendError(response, 400, 'INVALID_YEAR', 'Year must be an integer from 2000 to 2100.')
    filter.year = year
  }
  if (request.query.status !== undefined) {
    if (!['Draft', 'Paid', 'On Hold'].includes(request.query.status)) {
      return sendError(response, 400, 'INVALID_STATUS', 'Payroll status must be Draft, Paid or On Hold.')
    }
    filter.status = request.query.status
  }
  if (request.query.department !== undefined) {
    if (
      typeof request.query.department !== 'string'
      || !mongoose.isObjectIdOrHexString(request.query.department)
    ) {
      return sendError(response, 400, 'INVALID_DEPARTMENT_ID', 'Department filter must be a valid MongoDB ObjectId.')
    }
  }
  const employeeFilter = await buildEmployeeFilter(search, request.query.department)
  if (search || request.query.department) {
    const employees = await Employee.find(employeeFilter).select('_id').lean()
    filter.employee = { $in: employees.map(({ _id }) => _id) }
  }

  const [payrollRecords, total] = await Promise.all([
    populatePayroll(
      MonthlyPayroll.find(filter)
        .sort({ year: -1, month: -1, createdAt: -1 })
        .skip((pagination.page - 1) * pagination.limit)
        .limit(pagination.limit),
    ).lean(),
    MonthlyPayroll.countDocuments(filter),
  ])
  return response.status(200).json({
    success: true,
    data: {
      payroll: payrollRecords.map(addPayrollCalculations),
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    },
    message: 'Payroll records loaded.',
  })
}

export async function getPayrollStats(request, response) {
  const now = new Date()
  const month = request.query.month === undefined
    ? now.getUTCMonth() + 1
    : readPeriodValue(request.query.month, 1, 12)
  const year = request.query.year === undefined
    ? now.getUTCFullYear()
    : readPeriodValue(request.query.year, 2000, 2100)
  if (month === null) return sendError(response, 400, 'INVALID_MONTH', 'Month must be an integer from 1 to 12.')
  if (year === null) return sendError(response, 400, 'INVALID_YEAR', 'Year must be an integer from 2000 to 2100.')

  const [employeesWithSalaryStructures, [periodStats]] = await Promise.all([
    SalaryStructure.countDocuments({ status: 'Active' }),
    MonthlyPayroll.aggregate([
      { $match: { month, year } },
      {
        $group: {
          _id: null,
          totalPayrollRecords: { $sum: 1 },
          monthlyPayrollAmount: { $sum: '$netSalary' },
          draftPayrollCount: { $sum: { $cond: [{ $eq: ['$status', 'Draft'] }, 1, 0] } },
        },
      },
      { $project: { _id: 0 } },
    ]),
  ])
  return response.status(200).json({
    success: true,
    data: {
      period: { month, year },
      employeesWithSalaryStructures,
      totalPayrollRecords: periodStats?.totalPayrollRecords || 0,
      monthlyPayrollAmount: periodStats?.monthlyPayrollAmount || 0,
      draftPayrollCount: periodStats?.draftPayrollCount || 0,
    },
    message: 'Payroll statistics loaded.',
  })
}

export async function getPayroll(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendError(response, 400, 'INVALID_ID', 'Payroll ID must be a valid MongoDB ObjectId.')
  }
  const payroll = await populatePayroll(MonthlyPayroll.findById(request.params.id)).lean()
  if (!payroll) return sendError(response, 404, 'PAYROLL_NOT_FOUND', 'Payroll record not found.')
  return response.status(200).json({
    success: true,
    data: { payroll: addPayrollCalculations(payroll) },
    message: 'Payroll record loaded.',
  })
}

export async function generatePayroll(request, response) {
  const period = readPayrollPeriod(request.body)
  if (period.error) return sendError(response, 400, 'INVALID_PAYROLL_PERIOD', period.error)

  const employees = await Employee.find({
    employmentStatus: { $in: EMPLOYEE_STATUSES_WITH_PAYROLL },
  })
    .populate('user', 'name email')
    .populate('department', 'name')
    .lean()
  const salaryStructures = await SalaryStructure.find({
    employee: { $in: employees.map(({ _id }) => _id) },
  }).sort({ effectiveFrom: -1, createdAt: -1 }).lean()
  const activeStructuresByEmployee = new Map(
    salaryStructures
      .filter((structure) => structure.status === 'Active')
      .map((structure) => [structure.employee.toString(), structure]),
  )
  const periodEnd = new Date(Date.UTC(period.year, period.month, 0, 23, 59, 59, 999))
  const structuresByEmployee = new Map()
  for (const [employeeId, activeStructure] of activeStructuresByEmployee) {
    if (new Date(activeStructure.effectiveFrom) <= periodEnd) {
      structuresByEmployee.set(employeeId, activeStructure)
      continue
    }
    const historicalStructure = salaryStructures.find((structure) => (
      structure.employee.toString() === employeeId
      && structure.status === 'Inactive'
      && new Date(structure.effectiveFrom) <= periodEnd
    ))
    if (historicalStructure) {
      structuresByEmployee.set(employeeId, historicalStructure)
    }
  }
  const employeesWithoutStructure = employees
    .filter((employee) => !structuresByEmployee.has(employee._id.toString()))
    .map((employee) => ({
      employeeId: employee.employeeId,
      name: employee.user?.name || 'Unknown employee',
    }))
  const eligibleEmployees = employees.filter((employee) => (
    structuresByEmployee.has(employee._id.toString())
  ))
  if (!eligibleEmployees.length) {
    return sendError(
      response,
      422,
      'NO_ELIGIBLE_SALARY_STRUCTURES',
      'No active or on-leave employees have an active salary structure for this payroll period.',
      { employeesWithoutStructure },
    )
  }

  const existingRecords = await MonthlyPayroll.find({
    month: period.month,
    year: period.year,
    employee: { $in: eligibleEmployees.map(({ _id }) => _id) },
  }).select('employee').lean()
  const existingEmployees = new Set(existingRecords.map(({ employee }) => employee.toString()))
  const alreadyGenerated = eligibleEmployees
    .filter((employee) => existingEmployees.has(employee._id.toString()))
    .map((employee) => employee.employeeId)
  const createdPayroll = []

  try {
    for (const employee of eligibleEmployees) {
      if (existingEmployees.has(employee._id.toString())) continue
      const structure = structuresByEmployee.get(employee._id.toString())
      const snapshot = createPayrollSnapshot(structure)
      try {
        const [payroll] = await MonthlyPayroll.create([{
          employee: employee._id,
          salaryStructure: structure._id,
          month: period.month,
          year: period.year,
          ...snapshot,
          generatedBy: request.user.id,
        }])
        createdPayroll.push(payroll)
      } catch (error) {
        if (isDuplicateKey(error)) {
          alreadyGenerated.push(employee.employeeId)
          continue
        }
        throw error
      }
    }
  } catch (generationError) {
    if (createdPayroll.length) {
      try {
        const rollback = await MonthlyPayroll.deleteMany({
          _id: { $in: createdPayroll.map(({ _id }) => _id) },
          generatedBy: request.user.id,
          status: 'Draft',
        })
        if (rollback.deletedCount !== createdPayroll.length) {
          throw new Error('Some newly generated payroll records were not removed.')
        }
      } catch (rollbackError) {
        console.error('Payroll generation rollback failed:', rollbackError.message)
        throw new AggregateError(
          [generationError, rollbackError],
          'Payroll generation failed and some new payroll records could not be rolled back.',
        )
      }
    }
    throw generationError
  }

  if (!createdPayroll.length) {
    return sendError(
      response,
      409,
      'PAYROLL_ALREADY_EXISTS',
      'Payroll records already exist for all eligible employees in the selected month.',
      { alreadyGenerated, employeesWithoutStructure },
    )
  }

  return response.status(201).json({
    success: true,
    data: {
      period,
      generatedCount: createdPayroll.length,
      alreadyGenerated,
      employeesWithoutStructure,
    },
    message: `Payroll records created for ${createdPayroll.length} employee(s). No money transfer was initiated.`,
  })
}

export async function updatePayrollStatus(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendError(response, 400, 'INVALID_ID', 'Payroll ID must be a valid MongoDB ObjectId.')
  }
  const body = request.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendError(response, 400, 'INVALID_PAYROLL_STATUS', 'Request body must be an object.')
  }
  const unknownFields = Object.keys(body).filter((field) => (
    !['status', 'paymentDate', 'remarks'].includes(field)
  ))
  if (unknownFields.length) {
    return sendError(response, 400, 'INVALID_PAYROLL_STATUS', `Unsupported payroll field: ${unknownFields[0]}.`)
  }
  if (!['Draft', 'Paid', 'On Hold'].includes(body.status)) {
    return sendError(response, 400, 'INVALID_PAYROLL_STATUS', 'Payroll status must be Draft, Paid or On Hold.')
  }
  if (body.remarks !== undefined && (
    typeof body.remarks !== 'string' || body.remarks.length > 1000
  )) {
    return sendError(response, 400, 'INVALID_REMARKS', 'Remarks must be a string of at most 1,000 characters.')
  }

  let paymentDate = null
  if (body.status === 'Paid') {
    if (body.paymentDate === undefined) {
      paymentDate = new Date()
    } else {
      paymentDate = readDate(body.paymentDate)
      if (!paymentDate) return sendError(response, 400, 'INVALID_PAYMENT_DATE', 'Payment date must be a valid YYYY-MM-DD date.')
    }
  } else if (body.paymentDate !== undefined && body.paymentDate !== null) {
    return sendError(response, 400, 'INVALID_PAYMENT_DATE', 'A payment date can only be recorded for Paid payroll.')
  }

  const changes = {
    status: body.status,
    paymentDate,
  }
  if (body.remarks !== undefined) changes.remarks = body.remarks.trim()
  const payroll = await MonthlyPayroll.findOneAndUpdate(
    { _id: request.params.id, status: { $ne: 'Paid' } },
    { $set: changes },
    { returnDocument: 'after', runValidators: true },
  )
  if (!payroll) {
    const exists = await MonthlyPayroll.exists({ _id: request.params.id })
    if (!exists) return sendError(response, 404, 'PAYROLL_NOT_FOUND', 'Payroll record not found.')
    return sendError(response, 409, 'PAYROLL_ALREADY_PAID', 'A Paid payroll record cannot be changed.')
  }
  const result = await populatePayroll(MonthlyPayroll.findById(payroll._id)).lean()
  return response.status(200).json({
    success: true,
    data: { payroll: addPayrollCalculations(result) },
    message: 'Payroll record status updated. This records payroll status only; it does not initiate a money transfer.',
  })
}

async function getEmployeeAndPayrollForUser(userId, payrollId) {
  const employee = await Employee.findOne({ user: userId }).select('_id')
  if (!employee) return { error: 'Employee profile not found.', status: 404 }
  const payroll = await populatePayroll(
    MonthlyPayroll.findOne({ _id: payrollId, employee: employee._id }),
  ).lean()
  if (!payroll) return { error: 'Payroll record not found.', status: 404 }
  return { employee, payroll }
}

export async function getMySalary(request, response) {
  const pagination = readPagination(request.query)
  if (!pagination) {
    return sendError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }
  const employee = await Employee.findOne({ user: request.user.id })
    .populate('user', 'name email')
    .populate('department', 'name')
    .lean()
  if (!employee) return sendError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee profile not found.')

  const [structures, [payroll, total]] = await Promise.all([
    populateStructure(
      SalaryStructure.find({ employee: employee._id }).sort({ effectiveFrom: -1, createdAt: -1 }),
    ).lean(),
    Promise.all([
      populatePayroll(
        MonthlyPayroll.find({ employee: employee._id })
          .sort({ year: -1, month: -1 })
          .skip((pagination.page - 1) * pagination.limit)
          .limit(pagination.limit),
      ).lean(),
      MonthlyPayroll.countDocuments({ employee: employee._id }),
    ]),
  ])
  const today = new Date()
  const endOfToday = new Date(Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
    23,
    59,
    59,
    999,
  ))
  const activeStructure = structures.find((structure) => structure.status === 'Active')
  const currentStructure = activeStructure
    && new Date(activeStructure.effectiveFrom) <= endOfToday
    ? activeStructure
    : activeStructure && structures.find((structure) => (
      structure.status === 'Inactive'
      && new Date(structure.effectiveFrom) <= endOfToday
    ))
  return response.status(200).json({
    success: true,
    data: {
      employee: {
        _id: employee._id,
        employeeId: employee.employeeId,
        user: employee.user,
        department: employee.department,
      },
      currentSalaryStructure: addSalaryCalculations(currentStructure || null),
      salaryHistory: structures.map(addSalaryCalculations),
      payroll: payroll.map(addPayrollCalculations),
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    },
    message: 'Your salary information loaded.',
  })
}

export async function getMyPayroll(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendError(response, 400, 'INVALID_ID', 'Payroll ID must be a valid MongoDB ObjectId.')
  }
  const result = await getEmployeeAndPayrollForUser(request.user.id, request.params.id)
  if (result.error) return sendError(response, result.status, 'PAYROLL_NOT_FOUND', result.error)
  return response.status(200).json({
    success: true,
    data: { payroll: addPayrollCalculations(result.payroll) },
    message: 'Your payroll record loaded.',
  })
}

function formatCurrency(value) {
  return `INR ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`
}

function formatPayrollMonth(month, year) {
  return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)))
}

function addPdfRow(document, label, value, y, { bold = false, shaded = false } = {}) {
  if (shaded) document.rect(54, y - 4, 504, 26).fill('#f1f5f9')
  document
    .fillColor('#0f172a')
    .font(bold ? 'Helvetica-Bold' : 'Helvetica')
    .fontSize(bold ? 11 : 10)
    .text(label, 66, y + 3, { width: 300 })
    .text(value, 365, y + 3, { width: 180, align: 'right' })
}

export async function downloadSalarySlip(request, response, next) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendError(response, 400, 'INVALID_ID', 'Payroll ID must be a valid MongoDB ObjectId.')
  }
  let payroll
  if (request.user.role === 'Employee') {
    const result = await getEmployeeAndPayrollForUser(request.user.id, request.params.id)
    if (result.error) return sendError(response, 404, 'PAYROLL_NOT_FOUND', result.error)
    payroll = result.payroll
  } else {
    payroll = await populatePayroll(MonthlyPayroll.findById(request.params.id)).lean()
    if (!payroll) return sendError(response, 404, 'PAYROLL_NOT_FOUND', 'Payroll record not found.')
  }

  const employee = payroll.employee
  const document = new PDFDocument({ size: 'A4', margin: 54 })
  const safeEmployeeId = (employee.employeeId || 'employee').replace(/[^a-zA-Z0-9_-]/g, '-')
  const filename = `salary-slip-${safeEmployeeId}-${payroll.year}-${String(payroll.month).padStart(2, '0')}.pdf`
  response.setHeader('Content-Type', 'application/pdf')
  response.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  document.on('error', next)
  document.pipe(response)

  const organizationName = (process.env.ORGANIZATION_NAME || 'Employee Management System').slice(0, 120)
  document.rect(0, 0, document.page.width, 128).fill('#0f172a')
  document.fillColor('#ffffff').font('Helvetica-Bold').fontSize(18).text(organizationName, 54, 35, { width: 504 })
  document.fillColor('#cbd5e1').font('Helvetica').fontSize(10).text('SALARY SLIP', 54, 76)
  document.fillColor('#0f172a').font('Helvetica-Bold').fontSize(18).text(formatPayrollMonth(payroll.month, payroll.year), 54, 150)
  document.font('Helvetica').fontSize(10).fillColor('#475569')
    .text(`Employee: ${employee.user?.name || 'Employee'}`, 54, 184)
    .text(`Employee ID: ${employee.employeeId}`, 54, 201)
    .text(`Department: ${employee.department?.name || '—'}`, 54, 218)

  document.moveTo(54, 248).lineTo(558, 248).strokeColor('#cbd5e1').stroke()
  let y = 266
  const rows = [
    ['Basic salary', payroll.basicSalary],
    ['House rent allowance', payroll.houseRentAllowance],
    ['Medical allowance', payroll.medicalAllowance],
    ['Travel allowance', payroll.travelAllowance],
    ['Other allowances', payroll.otherAllowances],
    ['Total allowances', payroll.totalAllowances],
    ['Gross salary', payroll.grossSalary],
    ['Provident fund deduction', payroll.providentFundDeduction],
    ['Professional tax', payroll.professionalTax],
    ['Other deductions', payroll.otherDeductions],
    ['Total deductions', payroll.totalDeductions],
    ['Net salary', payroll.netSalary],
  ]
  rows.forEach(([label, amount], index) => {
    addPdfRow(document, label, formatCurrency(amount), y, {
      bold: ['Total allowances', 'Gross salary', 'Total deductions', 'Net salary'].includes(label),
      shaded: index % 2 === 1,
    })
    y += 28
  })
  document.moveTo(54, y + 2).lineTo(558, y + 2).strokeColor('#cbd5e1').stroke()
  document.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a')
    .text(`Payroll status: ${payroll.status}`, 54, y + 18)
  if (payroll.paymentDate) {
    document.font('Helvetica').fillColor('#475569')
      .text(`Payment date recorded: ${new Date(payroll.paymentDate).toISOString().slice(0, 10)}`, 54, y + 37)
  }
  document.font('Helvetica').fontSize(8).fillColor('#64748b')
    .text('Payroll record only. This document does not confirm or initiate a money transfer.', 54, 740, { width: 504 })
  document.end()
}
