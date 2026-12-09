import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import Employee from '../models/Employee.js'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const [{ default: adminRoutes }, { AUTH_COOKIE, signAccessToken }, { errorHandler }] = await Promise.all([
  import('../routes/adminRoutes.js'),
  import('../utils/auth.js'),
  import('../middleware/errorHandler.js'),
])

function createUser(role, id) {
  return {
    id,
    name: `${role} Test`,
    email: `${role.toLowerCase()}@example.invalid`,
    role,
    status: 'Active',
    tokenVersion: 0,
  }
}

test('Admin dashboard stats require Admin and return aggregate employee counts', async (t) => {
  const counts = { total: 4, active: 3, inactive: 1 }
  let pipeline
  const users = new Map([
    ['507f1f77bcf86cd799439011', createUser('Admin', '507f1f77bcf86cd799439011')],
    ['507f1f77bcf86cd799439012', createUser('Employee', '507f1f77bcf86cd799439012')],
  ])
  t.mock.method(User, 'findById', (id) => ({ select: async () => users.get(id) }))
  t.mock.method(Employee, 'aggregate', async (value) => {
    pipeline = value
    return [counts]
  })

  const app = express()
  app.use(cookieParser())
  app.use('/api/admin', adminRoutes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))

  const address = server.address()
  const url = `http://127.0.0.1:${address.port}/api/admin/dashboard/stats`
  const adminCookie = `${AUTH_COOKIE}=${signAccessToken(createUser('Admin', '507f1f77bcf86cd799439011'))}`
  const employeeCookie = `${AUTH_COOKIE}=${signAccessToken(createUser('Employee', '507f1f77bcf86cd799439012'))}`

  const adminResponse = await fetch(url, { headers: { Cookie: adminCookie } })
  const adminBody = await adminResponse.json()
  assert.equal(adminResponse.status, 200)
  assert.deepEqual(adminBody.data.employees, counts)
  assert.deepEqual(pipeline[0], {
    $group: {
      _id: null,
      total: { $sum: 1 },
      active: { $sum: { $cond: [{ $eq: ['$employmentStatus', 'Active'] }, 1, 0] } },
      inactive: { $sum: { $cond: [{ $ne: ['$employmentStatus', 'Active'] }, 1, 0] } },
    },
  })
  assert.equal(JSON.stringify(adminBody).includes('password'), false)

  const employeeResponse = await fetch(url, { headers: { Cookie: employeeCookie } })
  assert.equal(employeeResponse.status, 403)

  const unauthenticatedResponse = await fetch(url)
  assert.equal(unauthenticatedResponse.status, 401)
})
