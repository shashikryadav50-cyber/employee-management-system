import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import mongoose from 'mongoose'
import Department from '../models/Department.js'
import Employee from '../models/Employee.js'
import Leave from '../models/Leave.js'
import LeavePolicy from '../models/LeavePolicy.js'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const [
  { default: leaveRoutes },
  { default: leavePolicyRoutes },
  { AUTH_COOKIE, CSRF_COOKIE, signAccessToken },
  { errorHandler },
] = await Promise.all([
  import('../routes/leaveRoutes.js'),
  import('../routes/leavePolicyRoutes.js'),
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
const hr = {
  ...admin,
  id: '507f1f77bcf86cd799439013',
  name: 'HR User',
  email: 'hr@example.invalid',
  role: 'HR',
}
const csrfToken = 'l'.repeat(64)

function createQuery(resolve) {
  return {
    select() { return this },
    populate() { return this },
    session() { return this },
    sort() { return this },
    skip() { return this },
    limit() { return this },
    lean() { return Promise.resolve().then(resolve) },
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(resolve).then(onFulfilled, onRejected)
    },
  }
}

function authHeaders(user = admin, csrf = true) {
  const headers = {
    Cookie: [
      `${AUTH_COOKIE}=${signAccessToken(user)}`,
      `${CSRF_COOKIE}=${csrfToken}`,
    ].join('; '),
  }
  if (csrf) headers['X-CSRF-Token'] = csrfToken
  return headers
}

function matchesLeave(leave, filter) {
  if (filter._id && leave._id.toString() !== filter._id.toString()) return false
  if (filter.employee?.$in && !filter.employee.$in.some((id) => id.toString() === leave.employee.toString())) return false
  if (
    filter.employee
    && !filter.employee.$in
    && leave.employee.toString() !== filter.employee.toString()
  ) return false
  if (filter.status) {
    if (filter.status.$in && !filter.status.$in.includes(leave.status)) return false
    if (typeof filter.status === 'string' && leave.status !== filter.status) return false
  }
  if (filter.leaveType && leave.leaveType !== filter.leaveType) return false
  if (filter.startDate?.$lte && leave.startDate > filter.startDate.$lte) return false
  if (filter.startDate?.$gte && leave.startDate < filter.startDate.$gte) return false
  if (filter.endDate?.$gte && leave.endDate < filter.endDate.$gte) return false
  if (filter.endDate?.$lte && leave.endDate > filter.endDate.$lte) return false
  if (filter.createdAt?.$gte && leave.createdAt < filter.createdAt.$gte) return false
  if (filter.createdAt?.$lt && leave.createdAt >= filter.createdAt.$lt) return false
  return true
}

test('leave routes enforce roles and CSRF, manage applications, and protect paid balances', async (t) => {
  const employeeId = new mongoose.Types.ObjectId()
  const departmentId = new mongoose.Types.ObjectId()
  const leaveYear = new Date().getUTCFullYear()
  const employee = {
    _id: employeeId,
    user: employeeUser.id,
    employeeId: 'EMP-TEST',
    department: departmentId,
    employmentStatus: 'Active',
    leaveBalanceVersion: 0,
  }
  const accounts = new Map([
    [admin.id, admin],
    [employeeUser.id, employeeUser],
    [hr.id, hr],
  ])
  const leaves = []
  let policy = { key: 'default', allocations: { annual: 3, sick: 5, casual: 2 }, yearCycle: 'calendar' }
  let overlapApplications = false

  t.mock.method(User, 'findById', (id) => createQuery(() => accounts.get(id.toString()) || null))
  t.mock.method(Employee, 'findOne', (filter) => createQuery(() => (
    filter.user?.toString() === employee.user.toString() ? employee : null
  )))
  t.mock.method(Employee, 'findOneAndUpdate', (filter, update) => createQuery(() => {
    if (filter._id.toString() !== employeeId.toString()) return null
    employee.leaveBalanceVersion += update.$inc.leaveBalanceVersion
    return { ...employee }
  }))
  t.mock.method(Employee, 'find', (filter) => createQuery(() => (
    filter.$or?.some((condition) => condition.employeeId?.test(employee.employeeId))
      ? [employee]
      : []
  )))
  t.mock.method(Employee, 'findById', (id) => createQuery(() => (
    id.toString() === employeeId.toString() ? employee : null
  )))
  t.mock.method(Department, 'findById', (id) => createQuery(() => (
    id.toString() === departmentId.toString() ? { _id: departmentId } : null
  )))
  t.mock.method(User, 'find', () => createQuery(() => []))
  t.mock.method(Leave, 'exists', async () => overlapApplications)
  t.mock.method(Leave, 'create', async (values) => {
    const leave = {
      _id: new mongoose.Types.ObjectId(),
      ...values,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    leaves.push(leave)
    return leave
  })
  t.mock.method(Leave, 'findById', (id) => createQuery(() => (
    leaves.find((leave) => leave._id.toString() === id.toString()) || null
  )))
  t.mock.method(Leave, 'findOne', (filter) => createQuery(() => (
    leaves.find((leave) => matchesLeave(leave, filter)) || null
  )))
  t.mock.method(Leave, 'find', (filter) => createQuery(() => (
    leaves.filter((leave) => matchesLeave(leave, filter))
  )))
  t.mock.method(Leave, 'findOneAndUpdate', (filter, update) => createQuery(() => {
    const leave = leaves.find((item) => (
      item._id.toString() === filter._id.toString()
      && (!filter.employee || item.employee.toString() === filter.employee.toString())
      && item.status === filter.status
    ))
    if (!leave) return null
    Object.assign(leave, update.$set)
    return leave
  }))
  t.mock.method(Leave, 'countDocuments', async (filter = {}) => (
    leaves.filter((leave) => matchesLeave(leave, filter)).length
  ))
  t.mock.method(LeavePolicy, 'findOne', () => createQuery(() => policy))
  t.mock.method(LeavePolicy, 'findOneAndUpdate', (_filter, update) => createQuery(() => {
    policy = { ...policy, ...update.$set }
    return policy
  }))
  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/leaves', leaveRoutes)
  app.use('/api/leave-policies', leavePolicyRoutes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`

  const anonymous = await fetch(`${baseUrl}/leaves`)
  assert.equal(anonymous.status, 401)

  const forbidden = await fetch(`${baseUrl}/leaves`, {
    headers: authHeaders(employeeUser),
  })
  assert.equal(forbidden.status, 403)

  const csrfRejected = await fetch(`${baseUrl}/leaves`, {
    method: 'POST',
    headers: { ...authHeaders(employeeUser, false), 'Content-Type': 'application/json' },
    body: JSON.stringify({ leaveType: 'Annual', startDate: '2027-01-10', endDate: '2027-01-10', reason: 'Personal' }),
  })
  assert.equal(csrfRejected.status, 403)

  const created = await fetch(`${baseUrl}/leaves`, {
    method: 'POST',
    headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      leaveType: 'Annual',
      startDate: '2027-01-10',
      endDate: '2027-01-12',
      reason: 'Personal leave',
    }),
  })
  assert.equal(created.status, 201)
  const createdBody = await created.json()
  const leaveId = createdBody.data.leave._id
  assert.equal(createdBody.data.leave.totalDays, 3)
  assert.equal(createdBody.data.leave.status, 'Pending')

  const invalidBody = await fetch(`${baseUrl}/leaves`, {
    method: 'POST',
    headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      leaveType: 'Annual',
      startDate: '2027-01-10',
      endDate: '2027-01-10',
      reason: 'Personal',
      status: 'Approved',
    }),
  })
  assert.equal(invalidBody.status, 400)

  const ownList = await fetch(`${baseUrl}/leaves/my?page=1&limit=5`, {
    headers: authHeaders(employeeUser),
  })
  assert.equal(ownList.status, 200)
  assert.equal((await ownList.json()).data.pagination.total, 1)

  const adminList = await fetch(`${baseUrl}/leaves?page=1&limit=5&status=Pending`, {
    headers: authHeaders(admin),
  })
  assert.equal(adminList.status, 200)
  assert.equal((await adminList.json()).data.leaves.length, 1)

  const searchedList = await fetch(`${baseUrl}/leaves?page=1&limit=1&search=EMP-TEST`, {
    headers: authHeaders(admin),
  })
  assert.equal(searchedList.status, 200)
  const searchedBody = await searchedList.json()
  assert.equal(searchedBody.data.leaves.length, 1)
  assert.equal(searchedBody.data.pagination.limit, 1)
  assert.equal(searchedBody.data.pagination.total, 1)

  const detailed = await fetch(`${baseUrl}/leaves/${leaveId}`, {
    headers: authHeaders(employeeUser),
  })
  assert.equal(detailed.status, 200)

  const selfReview = await fetch(`${baseUrl}/leaves/${leaveId}/review`, {
    method: 'PATCH',
    headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Approved' }),
  })
  assert.equal(selfReview.status, 403)

  const policyUpdatedByHr = await fetch(`${baseUrl}/leave-policies`, {
    method: 'PUT',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({ allocations: { annual: 10, sick: 5, casual: 2 } }),
  })
  assert.equal(policyUpdatedByHr.status, 403)

  const cancelled = await fetch(`${baseUrl}/leaves/${leaveId}/cancel`, {
    method: 'PATCH',
    headers: authHeaders(employeeUser),
  })
  assert.equal(cancelled.status, 200)
  assert.equal(leaves[0].status, 'Cancelled')

  overlapApplications = true
  const overlapConflict = await fetch(`${baseUrl}/leaves`, {
    method: 'POST',
    headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      leaveType: 'Casual',
      startDate: '2027-02-01',
      endDate: '2027-02-01',
      reason: 'Another request',
    }),
  })
  assert.equal(overlapConflict.status, 409)
  overlapApplications = false
  const acceptedAfterOverlapCleared = await fetch(`${baseUrl}/leaves`, {
    method: 'POST',
    headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      leaveType: 'Casual',
      startDate: '2027-02-01',
      endDate: '2027-02-01',
      reason: 'Overlapping dates',
    }),
  })
  assert.equal(acceptedAfterOverlapCleared.status, 201)
  const rejected = await fetch(`${baseUrl}/leaves/${(await acceptedAfterOverlapCleared.json()).data.leave._id}/review`, {
    method: 'PATCH',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Rejected', reviewComment: 'Dates not available' }),
  })
  assert.equal(rejected.status, 200)

  const preexistingApproved = {
    _id: new mongoose.Types.ObjectId(),
    employee: employeeId,
    leaveType: 'Annual',
    startDate: new Date(`${leaveYear}-01-01T00:00:00.000Z`),
    endDate: new Date(`${leaveYear}-01-02T00:00:00.000Z`),
    totalDays: 2,
    reason: 'Previously approved',
    status: 'Approved',
    createdAt: new Date(),
  }
  leaves.push(preexistingApproved)
  const pendingForReview = await fetch(`${baseUrl}/leaves`, {
    method: 'POST',
    headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      leaveType: 'Annual',
      startDate: `${leaveYear}-01-10`,
      endDate: `${leaveYear}-01-12`,
      reason: 'Balance check',
    }),
  })
  const pendingForReviewBody = await pendingForReview.json()
  const insufficientBalance = await fetch(`${baseUrl}/leaves/${pendingForReviewBody.data.leave._id}/review`, {
    method: 'PATCH',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Approved' }),
  })
  assert.equal(insufficientBalance.status, 409)
  assert.equal((await insufficientBalance.json()).error.code, 'INSUFFICIENT_LEAVE_BALANCE')
  assert.equal(leaves[0].status, 'Cancelled')

  const withinBalance = await fetch(`${baseUrl}/leaves`, {
    method: 'POST',
    headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      leaveType: 'Annual',
      startDate: `${leaveYear}-01-20`,
      endDate: `${leaveYear}-01-20`,
      reason: 'One day off',
    }),
  })
  const withinBalanceBody = await withinBalance.json()
  const approved = await fetch(`${baseUrl}/leaves/${withinBalanceBody.data.leave._id}/review`, {
    method: 'PATCH',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Approved' }),
  })
  assert.equal(approved.status, 200)
  const alreadyReviewed = await fetch(`${baseUrl}/leaves/${withinBalanceBody.data.leave._id}/review`, {
    method: 'PATCH',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Rejected' }),
  })
  assert.equal(alreadyReviewed.status, 409)

  const balanceResponse = await fetch(`${baseUrl}/leaves/my/balance`, {
    headers: authHeaders(employeeUser),
  })
  assert.equal(balanceResponse.status, 200)
  const balanceBody = await balanceResponse.json()
  assert.equal(balanceBody.data.balance.balances.Annual.usedDays, 3)

  policy.allocations.annual = 5
  const concurrentRequests = await Promise.all([
    fetch(`${baseUrl}/leaves`, {
      method: 'POST',
      headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leaveType: 'Annual',
        startDate: `${leaveYear}-03-01`,
        endDate: `${leaveYear}-03-02`,
        reason: 'Concurrent request one',
      }),
    }),
    fetch(`${baseUrl}/leaves`, {
      method: 'POST',
      headers: { ...authHeaders(employeeUser), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        leaveType: 'Annual',
        startDate: `${leaveYear}-03-04`,
        endDate: `${leaveYear}-03-05`,
        reason: 'Concurrent request two',
      }),
    }),
  ])
  const concurrentBodies = await Promise.all(concurrentRequests.map((item) => item.json()))
  const concurrentReviews = await Promise.all(concurrentBodies.map((item) => (
    fetch(`${baseUrl}/leaves/${item.data.leave._id}/review`, {
      method: 'PATCH',
      headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Approved' }),
    })
  )))
  assert.deepEqual(concurrentReviews.map((item) => item.status).sort(), [200, 409])
  const deniedReview = concurrentReviews.find((item) => item.status === 409)
  assert.equal((await deniedReview.json()).error.code, 'INSUFFICIENT_LEAVE_BALANCE')

  const stats = await fetch(`${baseUrl}/leaves/stats`, { headers: authHeaders(hr) })
  assert.equal(stats.status, 200)
  assert.equal((await stats.json()).data.total, leaves.length)

  const adminPolicyUpdate = await fetch(`${baseUrl}/leave-policies`, {
    method: 'PUT',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ allocations: { annual: 6, sick: 5, casual: 2 } }),
  })
  assert.equal(adminPolicyUpdate.status, 200)
  assert.equal(policy.allocations.annual, 6)
})
