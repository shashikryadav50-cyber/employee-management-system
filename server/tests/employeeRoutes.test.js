import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import mongoose from 'mongoose'
import bcrypt from 'bcrypt'
import Department from '../models/Department.js'
import Employee from '../models/Employee.js'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const [
  { default: employeeRoutes },
  { AUTH_COOKIE, CSRF_COOKIE, signAccessToken },
  { errorHandler },
] = await Promise.all([
  import('../routes/employeeRoutes.js'),
  import('../utils/auth.js'),
  import('../middleware/errorHandler.js'),
])

const admin = {
  id: '507f1f77bcf86cd799439011',
  name: 'Admin User',
  email: 'admin@example.invalid',
  role: 'Admin',
  status: 'Active',
  tokenVersion: 0,
}
const employeeAccount = {
  ...admin,
  id: '507f1f77bcf86cd799439012',
  name: 'Existing Employee',
  email: 'existing@example.invalid',
  role: 'Employee',
}
const passwordChangeAccount = {
  ...employeeAccount,
  id: '507f1f77bcf86cd799439013',
  mustChangePassword: true,
}
const activeDepartmentId = '507f1f77bcf86cd799439021'
const activeCsrf = 'd'.repeat(64)

function createAuthQuery(user) {
  return {
    select: async () => user,
    then(onFulfilled, onRejected) {
      return Promise.resolve(user).then(onFulfilled, onRejected)
    },
  }
}

function createQuery(resolve, resolveLean = resolve) {
  return {
    sort() {
      return this
    },
    skip() {
      return this
    },
    limit() {
      return this
    },
    populate() {
      return this
    },
    select() {
      return this
    },
    lean: resolveLean,
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(resolve).then(onFulfilled, onRejected)
    },
  }
}

function addRequestAuth(headers, user = admin) {
  headers.Cookie = [
    `${AUTH_COOKIE}=${signAccessToken(user)}`,
    `${CSRF_COOKIE}=${activeCsrf}`,
  ].join('; ')
  headers['X-CSRF-Token'] = activeCsrf
  return headers
}

test('employee routes create linked profiles, validate, search, update, and terminate safely', async (t) => {
  const users = new Map([
    [admin.id, { ...admin }],
    [employeeAccount.id, { ...employeeAccount }],
    [passwordChangeAccount.id, { ...passwordChangeAccount }],
  ])
  const employees = []
  let duplicateEmployeeId = false
  let employeeCreationShouldFail = false
  let statsPipeline
  const createId = () => new mongoose.Types.ObjectId()
  const findEmployee = (id) => employees.find((employee) => employee._id.toString() === id.toString())
  const createEmployeeMatch = (employee, filter) => {
    if (filter.department && employee.department.toString() !== filter.department.toString()) return false
    if (filter.employmentStatus && employee.employmentStatus !== filter.employmentStatus) return false
    if (filter.designation && !filter.designation.$regex.test(employee.designation)) return false
    if (filter.$or) {
      const matches = filter.$or.some((condition) => {
        if (condition.employeeId) return condition.employeeId.test(employee.employeeId)
        if (condition.user) return condition.user.$in.some((id) => id.toString() === employee.user.toString())
        return false
      })
      if (!matches) return false
    }
    return true
  }
  const projectUser = (user) => user && ({
    _id: user._id || user.id,
    name: user.name,
    email: user.email,
  })

  t.mock.method(mongoose, 'startSession', async () => ({
    withTransaction: async () => {
      throw new Error('This MongoDB deployment does not support retryable writes. Please add retryWrites=false to your connection string.')
    },
    endSession: async () => {},
  }))
  t.mock.method(User, 'findById', (id) => createAuthQuery(users.get(id.toString()) || null))
  t.mock.method(User, 'findOne', (filter) => ({
    select: async () => [...users.values()].find((user) => (
      user.email === filter.email
      && (!filter._id?.$ne || user.id !== filter._id.$ne.toString())
    )) || null,
  }))
  t.mock.method(User, 'find', (filter) => createQuery(async () => [...users.values()]
    .filter((user) => !filter.$or || filter.$or.some((condition) => (
      condition.name?.test(user.name) || condition.email?.test(user.email)
    )))
    .map(({ id, name, email }) => ({ _id: id, name, email }))))
  t.mock.method(User, 'create', async (values) => {
    const userValues = Array.isArray(values) ? values[0] : values
    if ([...users.values()].some((user) => user.email === userValues.email)) {
      throw Object.assign(new Error('duplicate key'), { code: 11000, keyPattern: { email: 1 } })
    }
    const user = {
      _id: createId(),
      ...userValues,
      password: await bcrypt.hash(userValues.password, 4),
      tokenVersion: 0,
      id: null,
    }
    user.id = user._id.toString()
    users.set(user.id, user)
    return Array.isArray(values) ? [user] : user
  })
  t.mock.method(User, 'deleteOne', async ({ _id }) => ({
    deletedCount: users.delete(_id.toString()) ? 1 : 0,
  }))
  t.mock.method(User, 'findByIdAndUpdate', async (id, changes) => {
    const user = users.get(id.toString())
    if (!user) return null
    Object.assign(user, changes.$set || {})
    if (changes.$inc?.tokenVersion) user.tokenVersion += changes.$inc.tokenVersion
    return user
  })
  t.mock.method(User, 'updateOne', async (filter, changes) => {
    const user = users.get(filter._id.toString())
    if (!user) return { matchedCount: 0 }
    Object.assign(user, changes.$set || {})
    if (changes.$inc?.tokenVersion) user.tokenVersion += changes.$inc.tokenVersion
    return { matchedCount: 1 }
  })
  t.mock.method(Department, 'findById', (id) => ({
    select: async () => id.toString() === activeDepartmentId
      ? { _id: activeDepartmentId, status: 'Active' }
      : null,
  }))
  t.mock.method(Employee, 'create', async (values) => {
    if (employeeCreationShouldFail) throw Object.assign(new Error('employee creation failed'), { code: 11000, keyPattern: { employeeId: 1 } })
    if (duplicateEmployeeId) throw Object.assign(new Error('duplicate key'), { code: 11000, keyPattern: { employeeId: 1 } })
    const employeeValues = Array.isArray(values) ? values[0] : values
    const employee = {
      _id: createId(),
      ...employeeValues,
      employeeId: `EMP-${randomBytes(12).toString('hex').toUpperCase()}`,
      user: employeeValues.user,
      department: new mongoose.Types.ObjectId(employeeValues.department),
    }
    employees.push(employee)
    return Array.isArray(values) ? [employee] : employee
  })
  t.mock.method(Employee, 'find', (filter) => createQuery(async () => (
    employees.filter((employee) => createEmployeeMatch(employee, filter))
      .map((employee) => ({
        ...employee,
          user: projectUser(users.get(employee.user.toString())),
        department: { _id: employee.department, name: 'Engineering', status: 'Active' },
      }))
  )))
  t.mock.method(Employee, 'findById', (id) => createQuery(async () => {
    const employee = findEmployee(id)
    return employee ? { ...employee } : null
  }, async () => {
    const employee = findEmployee(id)
    return employee
      ? {
        ...employee,
        user: projectUser(users.get(employee.user.toString())),
        department: { _id: employee.department, name: 'Engineering', status: 'Active' },
      }
      : null
  }))
  t.mock.method(Employee, 'findByIdAndUpdate', (id, changes) => createQuery(async () => {
    const employee = findEmployee(id)
    if (!employee) return null
    Object.assign(employee, changes.$set || {})
    return { ...employee }
  }))
  t.mock.method(Employee, 'updateOne', async (filter, changes) => {
    const employee = findEmployee(filter._id)
    if (!employee) return { matchedCount: 0 }
    Object.assign(employee, changes.$set || {})
    return { matchedCount: 1 }
  })
  t.mock.method(Employee, 'countDocuments', async (filter) => (
    employees.filter((employee) => createEmployeeMatch(employee, filter)).length
  ))
  t.mock.method(Employee, 'aggregate', async (pipeline) => {
    statsPipeline = pipeline
    return [{
      overview: [{
        total: employees.length,
        active: employees.filter(({ employmentStatus }) => employmentStatus === 'Active').length,
        inactive: employees.filter(({ employmentStatus }) => employmentStatus === 'Inactive').length,
        onLeave: employees.filter(({ employmentStatus }) => employmentStatus === 'On Leave').length,
        terminated: employees.filter(({ employmentStatus }) => employmentStatus === 'Terminated').length,
      }],
      departments: employees.length
        ? [{ departmentId: activeDepartmentId, name: 'Engineering', count: employees.length }]
        : [],
    }]
  })

  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/employees', employeeRoutes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))
  const url = `http://127.0.0.1:${server.address().port}/api/employees`
  const payload = {
    name: 'Morgan Example',
    email: 'morgan@example.invalid',
    temporaryPassword: 'a'.repeat(48),
    department: activeDepartmentId,
    designation: 'Software Engineer',
    joiningDate: '2026-01-15',
    phone: '+1 (555) 123-4567',
    dateOfBirth: '1995-08-16',
    gender: 'Prefer not to say',
    address: 'Example Street',
    employmentStatus: 'Active',
  }

  const unauthenticated = await fetch(url)
  assert.equal(unauthenticated.status, 401)

  const employeeDenied = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }, employeeAccount),
    body: JSON.stringify(payload),
  })
  assert.equal(employeeDenied.status, 403)

  const forcedChangeDenied = await fetch(url, {
    headers: addRequestAuth({}, passwordChangeAccount),
  })
  assert.equal(forcedChangeDenied.status, 403)
  assert.equal((await forcedChangeDenied.json()).error.code, 'PASSWORD_CHANGE_REQUIRED')

  const missingCsrf = await fetch(url, {
    method: 'POST',
    headers: { Cookie: `${AUTH_COOKIE}=${signAccessToken(admin)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  assert.equal(missingCsrf.status, 403)

  const invalid = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...payload, department: 'invalid' }),
  })
  assert.equal(invalid.status, 400)

  const inactiveDepartment = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...payload, department: '507f1f77bcf86cd799439099' }),
  })
  assert.equal(inactiveDepartment.status, 400)

  const createdResponse = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  })
  assert.equal(createdResponse.status, 201)
  const created = (await createdResponse.json()).data.employee
  assert.match(created.employeeId, /^EMP-[A-F0-9]{24}$/)
  assert.equal(created.user.name, 'Morgan Example')
  assert.equal(created.user.email, 'morgan@example.invalid')
  assert.equal(JSON.stringify(created).includes(payload.temporaryPassword), false)
  assert.equal(JSON.stringify(created).includes('tokenVersion'), false)
  const createdUser = [...users.values()].find(({ email }) => email === payload.email)
  assert.equal(createdUser.role, 'Employee')
  assert.equal(createdUser.mustChangePassword, true)
  assert.notEqual(createdUser.password, payload.temporaryPassword)
  assert.equal(await bcrypt.compare(payload.temporaryPassword, createdUser.password), true)

  const duplicateEmail = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  })
  assert.equal(duplicateEmail.status, 409)
  assert.equal((await duplicateEmail.json()).error.code, 'EMPLOYEE_EMAIL_EXISTS')

  duplicateEmployeeId = true
  const duplicateId = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...payload, email: 'other@example.invalid' }),
  })
  duplicateEmployeeId = false
  assert.equal(duplicateId.status, 409)
  assert.equal((await duplicateId.json()).error.code, 'EMPLOYEE_ID_EXISTS')
  assert.equal([...users.values()].some(({ email }) => email === 'other@example.invalid'), false)

  const listResponse = await fetch(`${url}?search=morgan&page=1&limit=1`, {
    headers: addRequestAuth({}),
  })
  const list = (await listResponse.json()).data
  assert.equal(listResponse.status, 200)
  assert.equal(list.pagination.total, 1)
  assert.equal(list.employees[0].employeeId, created.employeeId)

  const invalidFilter = await fetch(`${url}?department=invalid`, { headers: addRequestAuth({}) })
  assert.equal(invalidFilter.status, 400)

  const detail = await fetch(`${url}/${created._id}`, { headers: addRequestAuth({}) })
  assert.equal(detail.status, 200)
  assert.equal((await detail.json()).data.employee.phone, payload.phone)

  const updatedResponse = await fetch(`${url}/${created._id}`, {
    method: 'PUT',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ designation: 'Senior Engineer', employmentStatus: 'On Leave' }),
  })
  assert.equal(updatedResponse.status, 200)
  assert.equal((await updatedResponse.json()).data.employee.designation, 'Senior Engineer')
  assert.equal(createdUser.status, 'Active')

  const statsResponse = await fetch(`${url}/stats`, { headers: addRequestAuth({}) })
  const stats = (await statsResponse.json()).data
  assert.equal(statsResponse.status, 200)
  assert.equal(stats.employees.total, 1)
  assert.equal(stats.employees.onLeave, 1)
  assert.equal(stats.departments[0].count, 1)
  assert.equal(statsPipeline[0].$facet.overview[0].$group.total.$sum, 1)

  employeeCreationShouldFail = true
  const beforeFailedCreate = users.size
  const failedCreate = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ ...payload, email: 'rollback@example.invalid' }),
  })
  employeeCreationShouldFail = false
  assert.equal(failedCreate.status, 409)
  assert.equal(users.size, beforeFailedCreate)

  const terminated = await fetch(`${url}/${created._id}`, {
    method: 'DELETE',
    headers: addRequestAuth({}),
  })
  assert.equal(terminated.status, 200)
  assert.equal((await terminated.json()).data.employee.employmentStatus, 'Terminated')
  assert.equal(createdUser.status, 'Inactive')
  assert.equal(createdUser.tokenVersion, 1)
  assert.equal(employees.length, 1)
})

test('employee schema enforces linked account uniqueness and generates an employee ID', async () => {
  const employee = new Employee({
    user: new mongoose.Types.ObjectId(),
    department: new mongoose.Types.ObjectId(),
    designation: 'Analyst',
    joiningDate: new Date('2026-01-01T00:00:00.000Z'),
    phone: '5551234567',
  })
  await employee.validate()
  assert.match(employee.employeeId, /^EMP-[A-F0-9]{24}$/)
  assert.equal(Employee.schema.path('user').options.ref, 'User')
  assert.equal(Employee.schema.path('department').options.ref, 'Department')
  assert.equal(Employee.schema.path('user').options.unique, true)
  assert.equal(Employee.schema.path('employeeId').options.unique, true)
  assert.equal(Employee.schema.path('password'), undefined)
})
