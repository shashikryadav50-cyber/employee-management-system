import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import mongoose from 'mongoose'
import Employee from '../models/Employee.js'
import OrganizationSettings from '../models/OrganizationSettings.js'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const [
  { default: settingsRoutes },
  { AUTH_COOKIE, CSRF_COOKIE, signAccessToken },
  { errorHandler },
] = await Promise.all([
  import('../routes/settingsRoutes.js'),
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
  name: 'Employee User',
  email: 'employee@example.invalid',
  role: 'Employee',
}
const csrfToken = 'a'.repeat(64)

function createQuery(resolve) {
  let selector = ''
  const query = {
    select(value) {
      selector = value
      return this
    },
    populate() {
      return this
    },
    lean() {
      return Promise.resolve(resolve(selector))
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve(resolve(selector)).then(onFulfilled, onRejected)
    },
  }
  return query
}

function authHeaders(user, includeCsrf = true) {
  const headers = {
    Cookie: [`${AUTH_COOKIE}=${signAccessToken(user)}`, `${CSRF_COOKIE}=${csrfToken}`].join('; '),
  }
  if (includeCsrf) headers['X-CSRF-Token'] = csrfToken
  return headers
}

test('settings routes protect and persist profile, preferences, notifications, organization details, and photos', async (t) => {
  const departmentId = new mongoose.Types.ObjectId()
  const employeeId = new mongoose.Types.ObjectId()
  const employee = {
    _id: employeeId,
    employeeId: 'EMP-SETTINGS-1',
    department: { _id: departmentId, name: 'Engineering' },
    designation: 'Developer',
    joiningDate: new Date('2024-01-01T00:00:00.000Z'),
    employmentStatus: 'Active',
    phone: '+1 555 0100',
    address: 'Old address',
    async save() {},
  }
  const authUser = { ...employeeAccount, _id: employeeAccount.id }
  const userDocument = {
    ...employeeAccount,
    _id: employeeAccount.id,
    phone: '',
    address: '',
    preferences: { dateFormat: 'MMM d, yyyy', timeFormat: '12-hour', compactMode: false },
    notificationPreferences: { leaveUpdates: true, attendanceReminders: true, payrollUpdates: true },
    async save() {},
  }
  const profileUser = {
    ...employeeAccount,
    _id: employeeAccount.id,
    hasProfilePhoto: false,
    createdAt: new Date('2024-01-01T00:00:00.000Z'),
  }
  const organization = {
    key: 'default',
    organizationName: 'Example Organization',
    contactEmail: 'contact@example.invalid',
    phone: '+1 555 0200',
    address: '100 Main Street',
    updatedAt: new Date('2025-01-01T00:00:00.000Z'),
  }
  const organizationPayload = {
    organizationName: organization.organizationName,
    contactEmail: organization.contactEmail,
    phone: organization.phone,
    address: organization.address,
  }

  t.mock.method(User, 'findById', (id) => createQuery((selector) => {
    if (selector === '+tokenVersion') return id.toString() === admin.id ? admin : authUser
    if (selector?.startsWith('name email')) return profileUser
    if (selector === 'preferences notificationPreferences') return userDocument
    if (selector?.includes('+profilePhoto')) return userDocument
    return userDocument
  }))
  t.mock.method(Employee, 'findOne', () => createQuery(() => employee))
  t.mock.method(OrganizationSettings, 'findOne', () => createQuery(() => organization))
  t.mock.method(OrganizationSettings, 'findOneAndUpdate', (_filter, update) => ({
    lean: async () => ({ ...organization, ...update.$set }),
  }))

  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/settings', settingsRoutes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/settings`

  const anonymous = await fetch(`${baseUrl}/profile`)
  assert.equal(anonymous.status, 401)

  const profile = await fetch(`${baseUrl}/profile`, { headers: authHeaders(employeeAccount) })
  assert.equal(profile.status, 200)
  const profileBody = await profile.json()
  assert.equal(profileBody.data.user.email, employeeAccount.email)
  assert.equal(profileBody.data.user.role, 'Employee')
  assert.equal(profileBody.data.employee.employeeId, 'EMP-SETTINGS-1')
  assert.equal(profileBody.data.employee.department.name, 'Engineering')
  assert.equal(Object.hasOwn(profileBody.data.user, 'password'), false)

  const invalidProfile = await fetch(`${baseUrl}/profile`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'changed@example.invalid' }),
  })
  assert.equal(invalidProfile.status, 400)

  const updatedProfile = await fetch(`${baseUrl}/profile`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Updated Employee', phone: '+1 555 0111', address: 'Updated address' }),
  })
  assert.equal(updatedProfile.status, 200)
  assert.equal(employee.phone, '+1 555 0111')
  assert.equal(employee.address, 'Updated address')
  assert.equal(userDocument.name, 'Updated Employee')

  const missingCsrf = await fetch(`${baseUrl}/preferences`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount, false), 'Content-Type': 'application/json' },
    body: JSON.stringify({ dateFormat: 'dd/MM/yyyy', timeFormat: '24-hour', compactMode: true }),
  })
  assert.equal(missingCsrf.status, 403)

  const preferences = await fetch(`${baseUrl}/preferences`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'application/json' },
    body: JSON.stringify({ dateFormat: 'dd/MM/yyyy', timeFormat: '24-hour', compactMode: true }),
  })
  assert.equal(preferences.status, 200)
  assert.equal((await preferences.json()).data.compactMode, true)
  assert.deepEqual(userDocument.preferences, {
    dateFormat: 'dd/MM/yyyy',
    timeFormat: '24-hour',
    compactMode: true,
  })

  const invalidNotifications = await fetch(`${baseUrl}/notifications`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'application/json' },
    body: JSON.stringify({ leaveUpdates: 'yes', attendanceReminders: true, payrollUpdates: true }),
  })
  assert.equal(invalidNotifications.status, 400)

  const updatedNotifications = await fetch(`${baseUrl}/notifications`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'application/json' },
    body: JSON.stringify({ leaveUpdates: false, attendanceReminders: true, payrollUpdates: false }),
  })
  assert.equal(updatedNotifications.status, 200)
  assert.deepEqual(userDocument.notificationPreferences, {
    leaveUpdates: false,
    attendanceReminders: true,
    payrollUpdates: false,
  })

  const forbiddenOrganizationUpdate = await fetch(`${baseUrl}/organization`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'application/json' },
    body: JSON.stringify(organizationPayload),
  })
  assert.equal(forbiddenOrganizationUpdate.status, 403)

  const organizationUpdate = await fetch(`${baseUrl}/organization`, {
    method: 'PUT',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify(organizationPayload),
  })
  assert.equal(organizationUpdate.status, 200)
  assert.equal((await organizationUpdate.json()).data.organizationName, organization.organizationName)

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])
  const uploadedPhoto = await fetch(`${baseUrl}/profile/photo`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'image/png' },
    body: png,
  })
  assert.equal(uploadedPhoto.status, 200)
  assert.deepEqual(userDocument.profilePhoto, png)
  assert.equal(userDocument.profilePhotoContentType, 'image/png')

  const spoofedPhoto = await fetch(`${baseUrl}/profile/photo`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'image/png' },
    body: Buffer.from('not an image'),
  })
  assert.equal(spoofedPhoto.status, 400)

  const oversizedPhoto = await fetch(`${baseUrl}/profile/photo`, {
    method: 'PUT',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'image/png' },
    body: Buffer.alloc(1024 * 1024 + 1, 0),
  })
  assert.equal(oversizedPhoto.status, 413)
})
