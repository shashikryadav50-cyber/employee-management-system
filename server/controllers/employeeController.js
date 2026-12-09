/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Handles employee management requests and persistence workflows.
 */
import mongoose from 'mongoose'
import Employee, { EMPLOYMENT_STATUSES, GENDERS } from '../models/Employee.js'
import Department from '../models/Department.js'
import User from '../models/User.js'
import {
  getPasswordValidationError,
  isValidEmail,
  normalizeEmail,
} from '../utils/validation.js'
import { sendApiError } from '../utils/http.js'

const MAX_PAGE_SIZE = 100
const MAX_SEARCH_LENGTH = 100
const EMPLOYEE_FIELDS = new Set([
  'name',
  'email',
  'temporaryPassword',
  'department',
  'designation',
  'joiningDate',
  'phone',
  'dateOfBirth',
  'gender',
  'address',
  'emergencyContact',
  'employmentStatus',
])
const EMPLOYEE_PROFILE_FIELDS = [
  'department',
  'designation',
  'joiningDate',
  'phone',
  'dateOfBirth',
  'gender',
  'address',
  'emergencyContact',
  'employmentStatus',
]

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseDate(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { error: `${label} must be a valid date in YYYY-MM-DD format.` }
  }
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    return { error: `${label} must be a valid date in YYYY-MM-DD format.` }
  }
  return { value: date }
}

function validateEmergencyContact(value) {
  if (value === null || value === '') return { value: null }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'Emergency contact must be an object or empty.' }
  }
  const allowedFields = new Set(['name', 'relationship', 'phone'])
  const unknownField = Object.keys(value).find((field) => !allowedFields.has(field))
  if (unknownField) return { error: `Unsupported emergency contact field: ${unknownField}.` }

  const contact = {}
  for (const [field, maximum] of [['name', 100], ['relationship', 50], ['phone', 30]]) {
    if (value[field] === undefined || value[field] === '') continue
    if (typeof value[field] !== 'string' || value[field].trim().length > maximum) {
      return { error: `Emergency contact ${field} must be at most ${maximum} characters.` }
    }
    contact[field] = value[field].trim()
  }
  if (contact.phone && !/^[+()\d\s.-]{7,30}$/.test(contact.phone)) {
    return { error: 'Emergency contact phone number is invalid.' }
  }
  return { value: Object.keys(contact).length ? contact : null }
}

function validateEmployeeInput(body, { creating = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be an object.' }
  }
  const unknownField = Object.keys(body).find((field) => !EMPLOYEE_FIELDS.has(field))
  if (unknownField) return { error: `Unsupported employee field: ${unknownField}.` }

  if (creating) {
    for (const field of ['name', 'email', 'temporaryPassword', 'department', 'designation', 'joiningDate', 'phone']) {
      if (body[field] === undefined || body[field] === null || body[field] === '') {
        return { error: `${field === 'name' ? 'Full name' : field} is required.` }
      }
    }
  }

  const values = {}
  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100) {
      return { error: 'Full name must be between 2 and 100 characters.' }
    }
    values.name = body.name.trim()
  }

  if (body.email !== undefined) {
    const email = normalizeEmail(body.email)
    if (!isValidEmail(email)) return { error: 'Enter a valid email address.' }
    values.email = email
  }

  if (creating) {
    const passwordError = getPasswordValidationError(body.temporaryPassword)
    if (passwordError) return { error: `Temporary password: ${passwordError}` }
  } else if (body.temporaryPassword !== undefined) {
    return { error: 'Temporary passwords cannot be changed through employee updates.' }
  }

  if (body.department !== undefined) {
    if (typeof body.department !== 'string' || !mongoose.isObjectIdOrHexString(body.department)) {
      return { error: 'Department must be a valid MongoDB ObjectId.' }
    }
    values.department = body.department
  }

  if (body.designation !== undefined) {
    if (typeof body.designation !== 'string' || !body.designation.trim() || body.designation.trim().length > 100) {
      return { error: 'Designation must be between 1 and 100 characters.' }
    }
    values.designation = body.designation.trim()
  }

  if (body.joiningDate !== undefined) {
    const parsed = parseDate(body.joiningDate, 'Joining date')
    if (parsed.error) return parsed
    values.joiningDate = parsed.value
  }

  if (body.phone !== undefined) {
    if (
      typeof body.phone !== 'string'
      || !/^[+()\d\s.-]{7,30}$/.test(body.phone.trim())
    ) {
      return { error: 'Phone number must contain 7–30 valid phone characters.' }
    }
    values.phone = body.phone.trim()
  }

  if (body.dateOfBirth !== undefined) {
    if (body.dateOfBirth === null || body.dateOfBirth === '') {
      values.dateOfBirth = null
    } else {
      const parsed = parseDate(body.dateOfBirth, 'Date of birth')
      if (parsed.error) return parsed
      if (parsed.value > new Date()) return { error: 'Date of birth cannot be in the future.' }
      values.dateOfBirth = parsed.value
    }
  }

  if (body.gender !== undefined) {
    if (body.gender === null || body.gender === '') {
      values.gender = null
    } else if (typeof body.gender !== 'string' || !GENDERS.includes(body.gender)) {
      return { error: `Gender must be one of: ${GENDERS.join(', ')}.` }
    } else {
      values.gender = body.gender
    }
  }

  if (body.address !== undefined) {
    if (body.address === null) {
      values.address = ''
    } else if (typeof body.address !== 'string' || body.address.length > 500) {
      return { error: 'Address must be at most 500 characters.' }
    } else {
      values.address = body.address.trim()
    }
  }

  if (body.emergencyContact !== undefined) {
    const contact = validateEmergencyContact(body.emergencyContact)
    if (contact.error) return contact
    values.emergencyContact = contact.value
  }

  if (body.employmentStatus !== undefined) {
    if (
      typeof body.employmentStatus !== 'string'
      || !EMPLOYMENT_STATUSES.includes(body.employmentStatus)
    ) {
      return { error: `Employment status must be one of: ${EMPLOYMENT_STATUSES.join(', ')}.` }
    }
    values.employmentStatus = body.employmentStatus
  } else if (creating) {
    values.employmentStatus = 'Active'
  }

  if (creating) values.temporaryPassword = body.temporaryPassword
  return { values }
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

function isTransactionsUnsupported(error) {
  return /transaction numbers are only allowed|does not support transactions|does not support retryable writes/i
    .test(error.message || '')
}

async function createLinkedRecords(userValues, employeeValues) {
  const session = await mongoose.startSession()
  let createdEmployee
  try {
    try {
      await session.withTransaction(async () => {
        const [user] = await User.create([userValues], { session })
        const [employee] = await Employee.create([{ ...employeeValues, user: user._id }], { session })
        createdEmployee = employee
      })
    } catch (error) {
      if (!isTransactionsUnsupported(error)) throw error

      const user = await User.create(userValues)
      try {
        createdEmployee = await Employee.create({ ...employeeValues, user: user._id })
      } catch (employeeError) {
        try {
          const rollback = await User.deleteOne({ _id: user._id })
          if (rollback.deletedCount !== 1) {
            throw new Error('The newly created User record was not removed.')
          }
        } catch (rollbackError) {
          console.error('Employee creation rollback failed:', rollbackError.message)
          throw new AggregateError(
            [employeeError, rollbackError],
            'Employee creation failed and the new User account could not be rolled back.',
          )
        }
        throw employeeError
      }
    }
    return createdEmployee
  } finally {
    await session.endSession()
  }
}

function getSafeEmployeeQuery(query) {
  return query
    .populate('user', 'name email')
    .populate('department', 'name status')
    .lean()
}

async function validateActiveDepartment(departmentId) {
  const department = await Department.findById(departmentId).select('_id status')
  return Boolean(department && department.status === 'Active')
}

async function restoreUserAfterFailedEmployeeUpdate(user, previousUser, incrementTokenVersion) {
  const rollback = await User.updateOne(
    { _id: user._id },
    {
      $set: previousUser,
      ...(incrementTokenVersion ? { $inc: { tokenVersion: 1 } } : {}),
    },
  )
  if (rollback.matchedCount !== 1) {
    throw new Error('The linked User account could not be restored.')
  }
}

function getLinkedUserStatus(employmentStatus) {
  return employmentStatus === 'Inactive' || employmentStatus === 'Terminated'
    ? 'Inactive'
    : 'Active'
}

export async function listEmployees(request, response) {
  const pagination = getPagination(request.query)
  if (!pagination) {
    return sendApiError(response, 400, 'INVALID_PAGINATION', 'Page and limit must be positive integers; limit cannot exceed 100.')
  }

  const filter = {}
  const { page, limit } = pagination
  if (request.query.department !== undefined) {
    if (
      typeof request.query.department !== 'string'
      || !mongoose.isObjectIdOrHexString(request.query.department)
    ) {
      return sendApiError(response, 400, 'INVALID_DEPARTMENT_ID', 'Department filter must be a valid MongoDB ObjectId.')
    }
    filter.department = request.query.department
  }
  if (request.query.employmentStatus !== undefined) {
    if (
      typeof request.query.employmentStatus !== 'string'
      || !EMPLOYMENT_STATUSES.includes(request.query.employmentStatus)
    ) {
      return sendApiError(response, 400, 'INVALID_EMPLOYMENT_STATUS', `Employment status must be one of: ${EMPLOYMENT_STATUSES.join(', ')}.`)
    }
    filter.employmentStatus = request.query.employmentStatus
  }
  if (request.query.designation !== undefined) {
    if (typeof request.query.designation !== 'string' || request.query.designation.length > MAX_SEARCH_LENGTH) {
      return sendApiError(response, 400, 'INVALID_DESIGNATION', `Designation filter must be at most ${MAX_SEARCH_LENGTH} characters.`)
    }
    if (request.query.designation.trim()) {
      filter.designation = { $regex: escapeRegex(request.query.designation.trim()), $options: 'i' }
    }
  }
  if (request.query.search !== undefined) {
    if (typeof request.query.search !== 'string' || request.query.search.length > MAX_SEARCH_LENGTH) {
      return sendApiError(response, 400, 'INVALID_SEARCH', `Search must be at most ${MAX_SEARCH_LENGTH} characters.`)
    }
    const search = request.query.search.trim()
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i')
      const matchingUsers = await User.find({
        $or: [{ name: regex }, { email: regex }],
      }).select('_id').lean()
      filter.$or = [
        { employeeId: regex },
        { user: { $in: matchingUsers.map(({ _id }) => _id) } },
      ]
    }
  }

  const [employees, total] = await Promise.all([
    getSafeEmployeeQuery(
      Employee.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ),
    Employee.countDocuments(filter),
  ])
  return response.status(200).json({
    success: true,
    data: {
      employees,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
    message: 'Employees loaded.',
  })
}

export async function getEmployee(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Employee ID must be a valid MongoDB ObjectId.')
  }
  const employee = await getSafeEmployeeQuery(Employee.findById(request.params.id))
  if (!employee) return sendApiError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.')
  return response.status(200).json({
    success: true,
    data: { employee },
    message: 'Employee loaded.',
  })
}

export async function createEmployee(request, response) {
  const { values, error } = validateEmployeeInput(request.body, { creating: true })
  if (error) return sendApiError(response, 400, 'INVALID_EMPLOYEE', error)

  if (!(await validateActiveDepartment(values.department))) {
    return sendApiError(response, 400, 'INVALID_DEPARTMENT', 'Choose an existing active department.')
  }

  const existingUser = await User.findOne({ email: values.email }).select('_id')
  if (existingUser) {
    return sendApiError(response, 409, 'EMPLOYEE_EMAIL_EXISTS', 'An account with that email already exists.')
  }

  const { temporaryPassword, name, email, ...employeeValues } = values
  const employee = await createLinkedRecords({
    name,
    email,
    password: temporaryPassword,
    role: 'Employee',
    status: getLinkedUserStatus(employeeValues.employmentStatus),
    mustChangePassword: true,
  }, employeeValues)
  const result = await getSafeEmployeeQuery(Employee.findById(employee.id || employee._id))
  return response.status(201).json({
    success: true,
    data: { employee: result },
    message: 'Employee created. The employee must change their temporary password at first sign-in.',
  })
}

function getUserUpdates(values, currentAccountStatus) {
  const updates = {}
  if (values.name !== undefined) updates.name = values.name
  if (values.email !== undefined) updates.email = values.email
  if (values.employmentStatus !== undefined) {
    updates.status = getLinkedUserStatus(values.employmentStatus)
    if (updates.status === 'Inactive' && currentAccountStatus !== 'Inactive') {
      updates.incrementTokenVersion = true
    }
  }
  return updates
}

export async function updateEmployee(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Employee ID must be a valid MongoDB ObjectId.')
  }
  const { values, error } = validateEmployeeInput(request.body)
  if (error) return sendApiError(response, 400, 'INVALID_EMPLOYEE', error)
  const employee = await Employee.findById(request.params.id)
  if (!employee) return sendApiError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.')
  const updatesEmployee = Object.keys(values).filter((field) => EMPLOYEE_PROFILE_FIELDS.includes(field))
  if (updatesEmployee.length === 0 && values.name === undefined && values.email === undefined) {
    return sendApiError(response, 400, 'INVALID_EMPLOYEE', 'Provide at least one employee field to update.')
  }

  if (
    values.department !== undefined
    && values.department.toString() !== employee.department.toString()
    && !(await validateActiveDepartment(values.department))
  ) {
    return sendApiError(response, 400, 'INVALID_DEPARTMENT', 'Choose an existing active department.')
  }

  const user = await User.findById(employee.user)
  if (!user) {
    return sendApiError(response, 409, 'LINKED_USER_NOT_FOUND', 'The employee has no linked User account.')
  }

  if (values.email && values.email !== user.email) {
    const duplicateEmail = await User.findOne({
      email: values.email,
      _id: { $ne: user._id },
    }).select('_id')
    if (duplicateEmail) {
      return sendApiError(response, 409, 'EMPLOYEE_EMAIL_EXISTS', 'An account with that email already exists.')
    }
  }

  const userUpdates = getUserUpdates(values, user.status)
  const previousUser = {
    name: user.name,
    email: user.email,
    status: user.status,
  }

  if (Object.keys(userUpdates).length) {
    const changes = { $set: { ...userUpdates } }
    delete changes.$set.incrementTokenVersion
    if (userUpdates.incrementTokenVersion) changes.$inc = { tokenVersion: 1 }
    const updatedUser = await User.findByIdAndUpdate(
      user._id,
      changes,
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedUser) return sendApiError(response, 409, 'LINKED_USER_NOT_FOUND', 'The employee has no linked User account.')
  }

  let updatedEmployee = employee
  try {
    if (updatesEmployee.length) {
      updatedEmployee = await Employee.findByIdAndUpdate(
        request.params.id,
        { $set: Object.fromEntries(updatesEmployee.map((field) => [field, values[field]])) },
        { returnDocument: 'after', runValidators: true },
      )
    }
  } catch (updateError) {
    if (Object.keys(userUpdates).length) {
      try {
        await restoreUserAfterFailedEmployeeUpdate(
          user,
          previousUser,
          userUpdates.incrementTokenVersion,
        )
      } catch (rollbackError) {
        console.error('Employee update rollback failed:', rollbackError.message)
        throw new AggregateError(
          [updateError, rollbackError],
          'Employee update failed and linked User changes could not be rolled back.',
        )
      }
    }
    throw updateError
  }

  if (!updatedEmployee) {
    if (Object.keys(userUpdates).length) {
      try {
        await restoreUserAfterFailedEmployeeUpdate(
          user,
          previousUser,
          userUpdates.incrementTokenVersion,
        )
      } catch (rollbackError) {
        console.error('Employee update rollback failed:', rollbackError.message)
        throw new AggregateError(
          [new Error('Employee record no longer exists.'), rollbackError],
          'Employee update failed and linked User changes could not be rolled back.',
        )
      }
    }
    return sendApiError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.')
  }
  const result = await getSafeEmployeeQuery(Employee.findById(updatedEmployee._id))
  return response.status(200).json({
    success: true,
    data: { employee: result },
    message: 'Employee updated.',
  })
}

export async function terminateEmployee(request, response) {
  if (!mongoose.isObjectIdOrHexString(request.params.id)) {
    return sendApiError(response, 400, 'INVALID_ID', 'Employee ID must be a valid MongoDB ObjectId.')
  }
  const employee = await Employee.findById(request.params.id)
  if (!employee) return sendApiError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.')

  const updatedEmployee = await Employee.findByIdAndUpdate(
    request.params.id,
    { $set: { employmentStatus: 'Terminated' } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!updatedEmployee) return sendApiError(response, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.')

  try {
    const updatedUser = await User.findByIdAndUpdate(
      employee.user,
      { $set: { status: 'Inactive' }, $inc: { tokenVersion: 1 } },
      { returnDocument: 'after', runValidators: true },
    )
    if (!updatedUser) throw new Error('The employee has no linked User account.')
  } catch (userUpdateError) {
    try {
      const rollback = await Employee.updateOne(
        { _id: employee._id },
        { $set: { employmentStatus: employee.employmentStatus } },
      )
      if (rollback.matchedCount !== 1) throw new Error('The employee record could not be restored.')
    } catch (rollbackError) {
      console.error('Employee termination rollback failed:', rollbackError.message)
      throw new AggregateError(
        [userUpdateError, rollbackError],
        'Employee termination failed and the employee profile could not be restored.',
      )
    }
    if (userUpdateError.message === 'The employee has no linked User account.') {
      return sendApiError(response, 409, 'LINKED_USER_NOT_FOUND', userUpdateError.message)
    }
    throw userUpdateError
  }

  const result = await getSafeEmployeeQuery(Employee.findById(updatedEmployee._id))
  return response.status(200).json({
    success: true,
    data: { employee: result },
    message: 'Employee terminated and linked account deactivated.',
  })
}

export async function getEmployeeStats(_request, response) {
  const [result] = await Employee.aggregate([
    {
      $facet: {
        overview: [
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              active: { $sum: { $cond: [{ $eq: ['$employmentStatus', 'Active'] }, 1, 0] } },
              inactive: { $sum: { $cond: [{ $eq: ['$employmentStatus', 'Inactive'] }, 1, 0] } },
              onLeave: { $sum: { $cond: [{ $eq: ['$employmentStatus', 'On Leave'] }, 1, 0] } },
              terminated: { $sum: { $cond: [{ $eq: ['$employmentStatus', 'Terminated'] }, 1, 0] } },
            },
          },
          { $project: { _id: 0 } },
        ],
        departments: [
          { $group: { _id: '$department', count: { $sum: 1 } } },
          {
            $lookup: {
              from: Department.collection.name,
              localField: '_id',
              foreignField: '_id',
              as: 'department',
            },
          },
          { $unwind: '$department' },
          { $project: { _id: 0, departmentId: '$department._id', name: '$department.name', count: 1 } },
          { $sort: { name: 1 } },
        ],
      },
    },
  ])

  return response.status(200).json({
    success: true,
    data: {
      employees: result?.overview[0] || {
        total: 0,
        active: 0,
        inactive: 0,
        onLeave: 0,
        terminated: 0,
      },
      departments: result?.departments || [],
    },
    message: 'Employee statistics loaded.',
  })
}
