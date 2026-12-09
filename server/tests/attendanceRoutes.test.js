import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import mongoose from 'mongoose'
import Attendance from '../models/Attendance.js'
import AttendancePolicy from '../models/AttendancePolicy.js'
import Employee from '../models/Employee.js'
import Leave from '../models/Leave.js'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const [
  { default: attendanceRoutes },
  { AUTH_COOKIE, CSRF_COOKIE, signAccessToken },
  { errorHandler },
] = await Promise.all([
  import('../routes/attendanceRoutes.js'),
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
const csrfToken = 'a'.repeat(64)

function createQuery(resolve) {
  return {
    select() { return this },
    populate() { return this },
    sort() { return this },
    skip() { return this },
    limit() { return this },
    lean() { return Promise.resolve().then(resolve) },
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(resolve).then(onFulfilled, onRejected)
    },
  }
}

function authHeaders(user = employeeUser, csrf = true) {
  const headers = {
    Cookie: [`${AUTH_COOKIE}=${signAccessToken(user)}`, `${CSRF_COOKIE}=${csrfToken}`].join('; '),
  }
  if (csrf) headers['X-CSRF-Token'] = csrfToken
  return headers
}

test('attendance check-in/out enforce role, CSRF, duplicate, approved leave, and server-side calculations', async (t) => {
  const employeeId = new mongoose.Types.ObjectId()
  const manualEmployeeId = new mongoose.Types.ObjectId()
  const employee = { _id: employeeId, user: employeeUser.id, employmentStatus: 'Active' }
  const managerEmployees = [
    {
      _id: employeeId,
      employeeId: 'EMP-TEST-1',
      user: { _id: employeeUser.id, name: employeeUser.name, email: employeeUser.email },
      department: { _id: new mongoose.Types.ObjectId(), name: 'Engineering' },
      employmentStatus: 'Active',
    },
    {
      _id: manualEmployeeId,
      employeeId: 'EMP-TEST-2',
      user: { _id: hr.id, name: 'Manual Employee', email: 'manual@example.invalid' },
      department: { _id: new mongoose.Types.ObjectId(), name: 'Operations' },
      employmentStatus: 'Active',
    },
  ]
  const accountById = new Map([
    [admin.id, admin],
    [employeeUser.id, employeeUser],
    [hr.id, hr],
  ])
  const records = new Map()
  let leaveStatus = 'None'
  let historyFilter
  const policy = {
    key: 'default',
    organizationTimeZone: 'UTC',
    officeStartTime: '',
    officeEndTime: '',
    gracePeriodMinutes: 0,
    halfDayThresholdMinutes: 240,
    fullDayThresholdMinutes: 480,
    weeklyOffDays: [],
    holidays: [],
    lateArrivalEnabled: true,
    overtimeEnabled: false,
  }

  t.mock.method(User, 'findById', (id) => createQuery(() => accountById.get(id.toString()) || null))
  t.mock.method(Employee, 'findOne', () => createQuery(() => employee))
  t.mock.method(Employee, 'findById', (id) => createQuery(() => (
    id.toString() === manualEmployeeId.toString()
      ? { _id: manualEmployeeId, employmentStatus: 'Active' }
      : null
  )))
  t.mock.method(Employee, 'find', () => createQuery(() => managerEmployees))
  t.mock.method(Attendance, 'find', (filter) => {
    if (filter.employee && !filter.employee.$in) historyFilter = filter
    return createQuery(() => [])
  })
  t.mock.method(Attendance, 'countDocuments', async () => 0)
  t.mock.method(Leave, 'find', () => createQuery(() => []))
  t.mock.method(AttendancePolicy, 'findOneAndUpdate', async () => policy)
  t.mock.method(Leave, 'exists', async (filter) => filter.status === 'Approved' && leaveStatus === 'Approved')
  t.mock.method(Attendance, 'create', async (values) => {
    const key = `${values.employee}:${values.date}`
    if (records.has(key)) {
      const error = new Error('duplicate attendance')
      error.code = 11000
      throw error
    }
    const record = {
      _id: new mongoose.Types.ObjectId(),
      ...values,
      createdAt: new Date(),
      updatedAt: new Date(),
      async save() { this.updatedAt = new Date() },
    }
    records.set(key, record)
    return record
  })
  t.mock.method(Attendance, 'findOne', (filter) => Promise.resolve(records.get(`${filter.employee}:${filter.date}`) || null))
  t.mock.method(Attendance, 'findOneAndUpdate', async (filter, update) => {
    const record = [...records.values()].find((item) => item._id.toString() === filter._id.toString())
    if (!record || record.checkOut) return null
    Object.assign(record, update.$set)
    return record
  })
  t.mock.method(Attendance, 'findById', async (id) => (
    [...records.values()].find((item) => item._id.toString() === id.toString()) || null
  ))

  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/attendance', attendanceRoutes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/attendance`

  const anonymous = await fetch(`${baseUrl}/check-in`, { method: 'POST' })
  assert.equal(anonymous.status, 401)

  const forbiddenRole = await fetch(`${baseUrl}/check-in`, {
    method: 'POST',
    headers: authHeaders(admin),
  })
  assert.equal(forbiddenRole.status, 403)

  const missingCsrf = await fetch(`${baseUrl}/check-in`, {
    method: 'POST',
    headers: authHeaders(employeeUser, false),
  })
  assert.equal(missingCsrf.status, 403)

  const checkoutWithoutCheckIn = await fetch(`${baseUrl}/check-out`, {
    method: 'PATCH',
    headers: authHeaders(),
  })
  assert.equal(checkoutWithoutCheckIn.status, 404)

  leaveStatus = 'Pending'
  const pendingLeaveDoesNotBlock = await fetch(`${baseUrl}/check-in`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      checkIn: '00:00',
      workDurationMinutes: 9999,
      status: 'Absent',
    }),
  })
  assert.equal(pendingLeaveDoesNotBlock.status, 201)
  leaveStatus = 'Approved'
  const leaveConflict = await fetch(`${baseUrl}/check-in`, {
    method: 'POST',
    headers: authHeaders(),
  })
  assert.equal(leaveConflict.status, 409)
  leaveStatus = 'None'

  const duplicate = await fetch(`${baseUrl}/check-in`, {
    method: 'POST',
    headers: authHeaders(),
  })
  assert.equal(duplicate.status, 409)

  const selfRecord = records.get(`${employeeId}:${new Date().toISOString().slice(0, 10)}`)
  assert.ok(selfRecord)
  assert.equal(selfRecord.status, 'Present')
  assert.equal(selfRecord.workDurationMinutes, 0)
  assert.equal(selfRecord.source, 'Self')

  const manualDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
  const manualResponse = await fetch(`${baseUrl}/manual`, {
    method: 'POST',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employeeId: manualEmployeeId.toString(),
      date: manualDate,
      checkIn: '09:00',
      checkOut: '17:00',
      remarks: 'Verified correction',
    }),
  })
  assert.equal(manualResponse.status, 201)
  const manualData = await manualResponse.json()
  assert.equal(manualData.data.source, 'Admin')
  assert.equal(manualData.data.workDurationMinutes, 480)
  assert.equal(manualData.data.status, 'Present')

  const duplicateManual = await fetch(`${baseUrl}/manual`, {
    method: 'POST',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employeeId: manualEmployeeId.toString(),
      date: manualDate,
      checkIn: '09:00',
    }),
  })
  assert.equal(duplicateManual.status, 409)

  const forbiddenMassAssignment = await fetch(`${baseUrl}/${manualData.data._id}`, {
    method: 'PATCH',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ employeeId: employeeId.toString() }),
  })
  assert.equal(forbiddenMassAssignment.status, 400)

  const correctionResponse = await fetch(`${baseUrl}/${manualData.data._id}`, {
    method: 'PATCH',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({ checkIn: '08:45', checkOut: '17:15', remarks: 'Corrected by HR' }),
  })
  assert.equal(correctionResponse.status, 200)
  const correction = await correctionResponse.json()
  assert.equal(correction.data.updatedBy, hr.id)
  assert.equal(correction.data.workDurationMinutes, 510)

  await new Promise((resolve) => setTimeout(resolve, 5))
  const checkOutResponse = await fetch(`${baseUrl}/check-out`, {
    method: 'PATCH',
    headers: authHeaders(),
  })
  assert.equal(checkOutResponse.status, 200)
  const checkOutData = await checkOutResponse.json()
  assert.ok(checkOutData.data.checkOut)
  assert.ok(checkOutData.data.workDurationMinutes >= 0)
  assert.equal(checkOutData.data.status, 'Absent')

  const duplicateCheckout = await fetch(`${baseUrl}/check-out`, {
    method: 'PATCH',
    headers: authHeaders(),
  })
  assert.equal(duplicateCheckout.status, 409)

  const employeeCannotListAll = await fetch(baseUrl, { headers: authHeaders() })
  assert.equal(employeeCannotListAll.status, 403)

  const otherEmployeeId = new mongoose.Types.ObjectId()
  const ownHistory = await fetch(`${baseUrl}/my?month=1&year=9999&employeeId=${otherEmployeeId}`, {
    headers: authHeaders(),
  })
  assert.equal(ownHistory.status, 200)
  assert.equal(historyFilter.employee.toString(), employeeId.toString())
  const ownSummary = await fetch(`${baseUrl}/my/summary?month=1&year=9999`, { headers: authHeaders() })
  assert.equal(ownSummary.status, 200)
  assert.equal((await ownSummary.json()).data.approvedLeaveDays, 0)

  const adminList = await fetch(`${baseUrl}?date=9999-01-01`, { headers: authHeaders(admin) })
  assert.equal(adminList.status, 200)
  const adminStats = await fetch(`${baseUrl}/stats`, { headers: authHeaders(admin) })
  assert.equal(adminStats.status, 200)
  assert.equal((await adminStats.json()).data.absent, 0)
  const monthlyReport = await fetch(`${baseUrl}/reports/monthly?month=1&year=9999`, {
    headers: authHeaders(hr),
  })
  assert.equal(monthlyReport.status, 200)
  assert.equal((await monthlyReport.json()).data.employees.length, 2)

  const invalidDetailId = await fetch(`${baseUrl}/not-an-object-id`, { headers: authHeaders(admin) })
  assert.equal(invalidDetailId.status, 400)

  const hrCanViewPolicy = await fetch(`${baseUrl}/policy`, { headers: authHeaders(hr) })
  assert.equal(hrCanViewPolicy.status, 200)

  const hrCannotUpdatePolicy = await fetch(`${baseUrl}/policy`, {
    method: 'PUT',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({ officeStartTime: '09:00' }),
  })
  assert.equal(hrCannotUpdatePolicy.status, 403)
})
