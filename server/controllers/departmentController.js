import mongoose from 'mongoose'
import Department from '../models/Department.js'
import User from '../models/User.js'
import { sendApiError } from '../utils/http.js'
import { ACCOUNT_STATUSES } from '../utils/validation.js'

const MAX_PAGE_SIZE = 100
const MAX_SEARCH_LENGTH = 100
const MAX_DESCRIPTION_LENGTH = 1000
const DEPARTMENT_FIELDS = new Set(['name', 'description', 'departmentHead', 'status'])

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function getPaginationValue(value, fallback, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum ? parsed : null
}

function validateDepartmentInput(body, { creating = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be an object.' }
  }

  const unknownFields = Object.keys(body).filter((field) => !DEPARTMENT_FIELDS.has(field))
  if (unknownFields.length) {
    return { error: `Unsupported field: ${unknownFields[0]}.` }
  }

  if (typeof body.name !== 'string') {
    return { error: 'Department name is required.' }
  }

  const values = {}
  const name = body.name.trim()
  if (!name || name.length > 100) {
    return { error: 'Department name must be between 1 and 100 characters.' }
  }
  values.name = name

  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > MAX_DESCRIPTION_LENGTH) {
      return { error: `Description must be a string of at most ${MAX_DESCRIPTION_LENGTH} characters.` }
    }
    values.description = body.description.trim()
  }

  if (body.status !== undefined) {
    if (typeof body.status !== 'string' || !ACCOUNT_STATUSES.includes(body.status)) {
      return { error: `Status must be one of: ${ACCOUNT_STATUSES.join(', ')}.` }
    }
    values.status = body.status
  } else if (creating) {
    values.status = 'Active'
  }

  if (body.departmentHead !== undefined) {
    if (body.departmentHead === null || body.departmentHead === '') {
      values.departmentHead = null
    } else if (
      typeof body.departmentHead !== 'string'
      || !mongoose.isObjectIdOrHexString(body.departmentHead)
    ) {
      return { error: 'Department head must be a valid user ID or empty.' }
    } else {
      values.departmentHead = body.departmentHead
    }
  } else if (creating) {
    values.departmentHead = null
  }

  return { values }
}

function getEmployeeModel() {
  const model = mongoose.models.Employee
  const departmentPath = model?.schema.path('department')
  if (departmentPath?.options.ref !== 'Department') return null
  return model
}

async function getEmployeeCounts(departments) {
  const employeeModel = getEmployeeModel()
  if (!employeeModel || departments.length === 0) return new Map()

  const counts = await employeeModel.aggregate([
    { $match: { department: { $in: departments.map(({ _id }) => _id) } } },
    { $group: { _id: '$department', count: { $sum: 1 } } },
  ])
  return new Map(counts.map(({ _id, count }) => [_id.toString(), count]))
}

async function includeEmployeeCounts(departments) {
  const counts = await getEmployeeCounts(departments)
  return departments.map((department) => ({
    ...department,
    employeeCount: counts.get(department._id.toString()) || 0,
  }))
}

function getPageAndLimit(query) {
  const page = getPaginationValue(query.page, 1)
  const limit = getPaginationValue(query.limit, 10, MAX_PAGE_SIZE)
  if (page === null || limit === null) return null
  return { page, limit }
}

export async function listDepartments(request, response) {
  const pagination = getPageAndLimit(request.query)
  if (!pagination) {
    return sendApiError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }

  const { page, limit } = pagination
  const filter = {}
  if (request.query.status !== undefined) {
    if (
      typeof request.query.status !== 'string'
      || !ACCOUNT_STATUSES.includes(request.query.status)
    ) {
      return sendApiError(response, 400, 'INVALID_STATUS', `Status must be one of: ${ACCOUNT_STATUSES.join(', ')}.`)
    }
    filter.status = request.query.status
  }

  if (request.query.search !== undefined) {
    if (
      typeof request.query.search !== 'string'
      || request.query.search.length > MAX_SEARCH_LENGTH
    ) {
      return sendApiError(response, 400, 'INVALID_SEARCH', `Search must be at most ${MAX_SEARCH_LENGTH} characters.`)
    }
    const search = request.query.search.trim()
    if (search) filter.name = { $regex: escapeRegex(search), $options: 'i' }
  }

  const [departments, total] = await Promise.all([
    Department.find(filter)
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('departmentHead', 'name email role')
      .lean(),
    Department.countDocuments(filter),
  ])

  return response.status(200).json({
    success: true,
    data: {
      departments: await includeEmployeeCounts(departments),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
    message: 'Departments loaded.',
  })
}

export async function getDepartment(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Department ID must be a valid MongoDB ObjectId.')
  }

  const department = await Department.findById(request.params.id)
    .populate('departmentHead', 'name email role')
    .lean()
  if (!department) {
    return sendApiError(response, 404, 'DEPARTMENT_NOT_FOUND', 'Department not found.')
  }

  const [result] = await includeEmployeeCounts([department])
  return response.status(200).json({
    success: true,
    data: { department: result },
    message: 'Department loaded.',
  })
}

async function validateDepartmentHead(response, departmentHead) {
  if (!departmentHead) return true
  const user = await User.findOne({ _id: departmentHead, status: 'Active' }).select('_id')
  if (!user) {
    sendApiError(response, 400, 'INVALID_DEPARTMENT_HEAD', 'Department head must be an active user.')
    return false
  }
  return true
}

export async function createDepartment(request, response) {
  const { values, error } = validateDepartmentInput(request.body, { creating: true })
  if (error) return sendApiError(response, 400, 'INVALID_DEPARTMENT', error)
  if (!(await validateDepartmentHead(response, values.departmentHead))) return

  const department = await Department.create(values)
  const populated = await Department.findById(department.id)
    .populate('departmentHead', 'name email role')
    .lean()
  const [result] = await includeEmployeeCounts([populated])
  return response.status(201).json({
    success: true,
    data: { department: result },
    message: 'Department created.',
  })
}

export async function updateDepartment(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Department ID must be a valid MongoDB ObjectId.')
  }

  const { values, error } = validateDepartmentInput(request.body)
  if (error) return sendApiError(response, 400, 'INVALID_DEPARTMENT', error)
  if (
    Object.hasOwn(request.body, 'departmentHead')
    && !(await validateDepartmentHead(response, values.departmentHead))
  ) return

  const department = await Department.findByIdAndUpdate(
    request.params.id,
    { $set: values },
    { new: true, runValidators: true }
  )
    .populate('departmentHead', 'name email role')
    .lean()

  if (!department) {
    return sendApiError(response, 404, 'DEPARTMENT_NOT_FOUND', 'Department not found.')
  }

  const [result] = await includeEmployeeCounts([department])
  return response.status(200).json({
    success: true,
    data: { department: result },
    message: 'Department updated.',
  })
}

export async function deleteDepartment(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Department ID must be a valid MongoDB ObjectId.')
  }

  const employeeModel = getEmployeeModel()
  if (employeeModel && await employeeModel.exists({ department: request.params.id })) {
    return sendApiError(response, 409, 'DEPARTMENT_HAS_EMPLOYEES', 'This department cannot be deleted while employees are assigned to it.')
  }

  const department = await Department.findByIdAndDelete(request.params.id)
  if (!department) {
    return sendApiError(response, 404, 'DEPARTMENT_NOT_FOUND', 'Department not found.')
  }

  return response.status(200).json({
    success: true,
    data: { id: department.id },
    message: 'Department deleted.',
  })
}

export async function getDepartmentStats(_request, response) {
  const [stats] = await Department.aggregate([
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        active: { $sum: { $cond: [{ $eq: ['$status', 'Active'] }, 1, 0] } },
        inactive: { $sum: { $cond: [{ $eq: ['$status', 'Inactive'] }, 1, 0] } },
      },
    },
    { $project: { _id: 0, total: 1, active: 1, inactive: 1 } },
  ])

  return response.status(200).json({
    success: true,
    data: { departments: stats || { total: 0, active: 0, inactive: 0 } },
    message: 'Department statistics loaded.',
  })
}

export async function listDepartmentHeads(_request, response) {
  const users = await User.find({ status: 'Active' })
    .select('name email role')
    .sort({ name: 1 })
    .lean()
  return response.status(200).json({
    success: true,
    data: { users },
    message: 'Eligible department heads loaded.',
  })
}
