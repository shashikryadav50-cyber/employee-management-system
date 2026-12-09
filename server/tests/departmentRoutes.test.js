import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import mongoose from 'mongoose'
import Department from '../models/Department.js'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const [
  { default: departmentRoutes },
  { AUTH_COOKIE, CSRF_COOKIE, signAccessToken },
  { errorHandler },
] = await Promise.all([
  import('../routes/departmentRoutes.js'),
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
const employeeUser = {
  ...admin,
  id: '507f1f77bcf86cd799439012',
  name: 'Employee User',
  email: 'employee@example.invalid',
  role: 'Employee',
}
const activeCsrf = 'a'.repeat(64)

function createUserQuery(user) {
  return {
    select: async () => user,
    sort() {
      return this
    },
    lean: async () => user ? [user] : [],
  }
}

function createUsersQuery(users) {
  return {
    select() {
      return this
    },
    sort() {
      return this
    },
    lean: async () => users,
  }
}

function createDepartmentQuery(resolve) {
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
    lean: resolve,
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

test('department routes validate, authorize, search, update, and safely delete departments', async (t) => {
  const departments = []
  const departmentId = () => new mongoose.Types.ObjectId()
  const findDepartment = (id) => departments.find((department) => department._id.toString() === id.toString())
  const assertUniqueName = (name, exceptId) => {
    if (departments.some((department) => (
      department._id.toString() !== exceptId?.toString()
      && department.name.toLowerCase() === name.toLowerCase()
    ))) {
      throw Object.assign(new Error('duplicate key'), { code: 11000, keyPattern: { name: 1 } })
    }
  }

  t.mock.method(User, 'findById', (id) => createUserQuery(
    id === admin.id ? admin : id === employeeUser.id ? employeeUser : null,
  ))
  t.mock.method(User, 'findOne', async () => null)
  t.mock.method(User, 'find', () => createUsersQuery([
    { _id: admin.id, name: admin.name, email: admin.email, role: admin.role },
  ]))
  t.mock.method(Department, 'find', (filter) => createDepartmentQuery(async () => departments
    .filter((department) => (
      (!filter.status || department.status === filter.status)
      && (!filter.name || new RegExp(filter.name.$regex, filter.name.$options).test(department.name))
    ))
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((department) => ({ ...department }))))
  t.mock.method(Department, 'countDocuments', async (filter) => departments.filter((department) => (
    (!filter.status || department.status === filter.status)
    && (!filter.name || new RegExp(filter.name.$regex, filter.name.$options).test(department.name))
  )).length)
  t.mock.method(Department, 'create', async (values) => {
    assertUniqueName(values.name)
    const department = { _id: departmentId(), ...values }
    departments.push(department)
    return { ...department, id: department._id.toString() }
  })
  t.mock.method(Department, 'findById', (id) => createDepartmentQuery(async () => {
    const department = findDepartment(id)
    return department ? { ...department } : null
  }))
  t.mock.method(Department, 'findByIdAndUpdate', (id, update) => createDepartmentQuery(async () => {
    const department = findDepartment(id)
    if (!department) return null
    assertUniqueName(update.$set.name, department._id)
    Object.assign(department, update.$set)
    return { ...department }
  }))
  t.mock.method(Department, 'findByIdAndDelete', async (id) => {
    const index = departments.findIndex((department) => department._id.toString() === id.toString())
    return index < 0 ? null : departments.splice(index, 1)[0]
  })
  t.mock.method(Department, 'aggregate', async () => {
    const active = departments.filter(({ status }) => status === 'Active').length
    const inactive = departments.length - active
    return departments.length ? [{ total: departments.length, active, inactive }] : []
  })

  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/departments', departmentRoutes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))
  const url = `http://127.0.0.1:${server.address().port}/api/departments`

  const unauthenticated = await fetch(url)
  assert.equal(unauthenticated.status, 401)

  const forbidden = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }, employeeUser),
    body: JSON.stringify({ name: 'Unauthorized' }),
  })
  assert.equal(forbidden.status, 403)

  const invalid = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name: '   ', status: 'Archived' }),
  })
  assert.equal(invalid.status, 400)

  const createdResponse = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name: 'Engineering', description: 'Builds products', status: 'Active' }),
  })
  assert.equal(createdResponse.status, 201)
  const created = (await createdResponse.json()).data.department
  assert.equal(created.name, 'Engineering')
  assert.equal(created.employeeCount, 0)
  assert.equal(JSON.stringify(created).includes('password'), false)

  const duplicate = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name: 'engineering' }),
  })
  assert.equal(duplicate.status, 409)
  assert.equal((await duplicate.json()).error.code, 'DEPARTMENT_NAME_EXISTS')

  const secondResponse = await fetch(url, {
    method: 'POST',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name: 'People', status: 'Inactive' }),
  })
  assert.equal(secondResponse.status, 201)

  const listed = await fetch(`${url}?search=engine&status=Active`, {
    headers: addRequestAuth({}),
  })
  assert.equal(listed.status, 200)
  assert.deepEqual((await listed.json()).data.departments.map(({ name }) => name), ['Engineering'])

  const paginated = await fetch(`${url}?page=1&limit=1`, { headers: addRequestAuth({}) })
  assert.equal((await paginated.json()).data.pagination.total, 2)

  const heads = await fetch(`${url}/department-heads`, { headers: addRequestAuth({}) })
  const headUser = (await heads.json()).data.users[0]
  assert.equal(heads.status, 200)
  assert.deepEqual(Object.keys(headUser).sort(), ['_id', 'email', 'name', 'role'])

  const invalidId = await fetch(`${url}/not-an-id`, { headers: addRequestAuth({}) })
  assert.equal(invalidId.status, 400)

  const detail = await fetch(`${url}/${created._id}`, { headers: addRequestAuth({}) })
  assert.equal(detail.status, 200)
  assert.equal((await detail.json()).data.department.name, 'Engineering')

  const updatedResponse = await fetch(`${url}/${created._id}`, {
    method: 'PUT',
    headers: addRequestAuth({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name: 'Engineering & Design', status: 'Inactive' }),
  })
  assert.equal(updatedResponse.status, 200)
  assert.equal((await updatedResponse.json()).data.department.status, 'Inactive')

  const statsResponse = await fetch(`${url}/stats`, { headers: addRequestAuth({}) })
  assert.equal(statsResponse.status, 200)
  assert.deepEqual((await statsResponse.json()).data.departments, {
    total: 2,
    active: 0,
    inactive: 2,
  })

  const employeeSchema = new mongoose.Schema({
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
  })
  const Employee = mongoose.model('Employee', employeeSchema)
  t.after(() => mongoose.deleteModel('Employee'))
  let employeeAssigned = true
  t.mock.method(Employee, 'exists', async () => employeeAssigned ? { _id: departmentId() } : null)
  t.mock.method(Employee, 'aggregate', async () => [])
  const blockedDelete = await fetch(`${url}/${created._id}`, {
    method: 'DELETE',
    headers: addRequestAuth({}),
  })
  assert.equal(blockedDelete.status, 409)
  assert.equal((await blockedDelete.json()).error.code, 'DEPARTMENT_HAS_EMPLOYEES')

  employeeAssigned = false
  const deleted = await fetch(`${url}/${created._id}`, {
    method: 'DELETE',
    headers: addRequestAuth({}),
  })
  assert.equal(deleted.status, 200)
  const missing = await fetch(`${url}/${created._id}`, { method: 'DELETE', headers: addRequestAuth({}) })
  assert.equal(missing.status, 404)
})

test('department schema defines timestamped documents with a case-insensitive unique name index', () => {
  assert.equal(Department.schema.options.timestamps, true)
  const nameIndex = Department.schema.indexes().find(([keys, options]) => (
    keys.name === 1 && options.unique
  ))
  assert.deepEqual(nameIndex[1].collation, { locale: 'en', strength: 2 })
  assert.equal(Department.schema.path('departmentHead').options.ref, 'User')
  assert.equal(Department.schema.path('status').options.default, 'Active')
})
