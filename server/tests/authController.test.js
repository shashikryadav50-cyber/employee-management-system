import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import bcrypt from 'bcrypt'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const {
  changePassword,
  issueCsrfToken,
  login,
  logout,
} = await import('../controllers/authController.js')

const originalPassword = 'temporary-test-password-42'
const testUserId = '507f1f77bcf86cd799439011'

function createUser(overrides = {}) {
  return {
    id: testUserId,
    name: 'Test User',
    email: 'test@example.invalid',
    role: 'Admin',
    status: 'Active',
    tokenVersion: 0,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  }
}

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    cookies: [],
    clearedCookies: [],
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
    cookie(name, value, options) {
      this.cookies.push({ name, value, options })
      return this
    },
    clearCookie(name, options) {
      this.clearedCookies.push({ name, options })
      return this
    },
  }
}

function findOneQuery(user) {
  return { select: async () => user }
}

test('CSRF cookie is available to protected API routes', () => {
  const response = createResponse()

  issueCsrfToken({ cookies: {} }, response)

  assert.equal(response.cookies[0].name, 'ems_csrf')
  assert.equal(response.cookies[0].options.path, '/api')
})

test('login accepts an active user and returns only safe profile fields', async (t) => {
  const passwordHash = await bcrypt.hash(originalPassword, 4)
  const user = createUser({ password: passwordHash })
  t.mock.method(User, 'findOne', () => findOneQuery(user))
  const response = createResponse()

  await login({
    body: { email: ' TEST@example.invalid ', password: originalPassword },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(response.body.success, true)
  assert.equal(response.body.data.user.role, 'Admin')
  assert.equal(Object.hasOwn(response.body.data.user, 'password'), false)
  assert.equal(JSON.stringify(response.body).includes(passwordHash), false)
  assert.deepEqual(
    response.clearedCookies.map(({ options }) => options.path),
    ['/api', '/api/auth'],
  )
  assert.equal(response.cookies[0].name, 'ems_access')
  assert.equal(response.cookies[0].options.httpOnly, true)
  assert.equal(response.cookies[0].options.sameSite, 'strict')
  assert.equal(response.cookies[0].options.path, '/api')
})

test('login rejects an incorrect password with 401', async (t) => {
  const user = createUser({ password: await bcrypt.hash(originalPassword, 4) })
  t.mock.method(User, 'findOne', () => findOneQuery(user))
  const response = createResponse()

  await login({
    body: { email: user.email, password: 'incorrect-test-password' },
  }, response)

  assert.equal(response.statusCode, 401)
  assert.equal(response.body.error.code, 'INVALID_CREDENTIALS')
  assert.equal(response.cookies.length, 0)
})

test('login rejects an unregistered email with the same 401 response', async (t) => {
  t.mock.method(User, 'findOne', () => findOneQuery(null))
  const response = createResponse()

  await login({
    body: { email: 'missing@example.invalid', password: originalPassword },
  }, response)

  assert.equal(response.statusCode, 401)
  assert.equal(response.body.error.code, 'INVALID_CREDENTIALS')
  assert.equal(response.cookies.length, 0)
})

test('login rejects an inactive account with 403', async (t) => {
  const user = createUser({
    password: await bcrypt.hash(originalPassword, 4),
    status: 'Inactive',
  })
  t.mock.method(User, 'findOne', () => findOneQuery(user))
  const response = createResponse()

  await login({
    body: { email: user.email, password: originalPassword },
  }, response)

  assert.equal(response.statusCode, 403)
  assert.equal(response.body.error.code, 'ACCOUNT_INACTIVE')
  assert.equal(response.cookies.length, 0)
})

test('change-password verifies the current password and increments token version', async (t) => {
  const user = createUser({
    password: await bcrypt.hash(originalPassword, 4),
    mustChangePassword: true,
    save: async function saveUser() {
      this.password = await bcrypt.hash(this.password, 4)
    },
  })
  t.mock.method(User, 'findById', () => ({ select: async () => user }))
  const response = createResponse()

  await changePassword({
    auth: { userId: testUserId },
    body: {
      currentPassword: originalPassword,
      newPassword: 'new-temporary-test-password-57',
    },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(user.tokenVersion, 1)
  assert.equal(user.mustChangePassword, false)
  assert.equal(response.clearedCookies[0].name, 'ems_access')
  assert.equal(await bcrypt.compare(originalPassword, user.password), false)
  assert.equal(await bcrypt.compare('new-temporary-test-password-57', user.password), true)
  assert.equal(Object.hasOwn(response.body.data.user, 'password'), false)
})

test('logout increments the token version and clears the auth cookie', async (t) => {
  let update
  t.mock.method(User, 'updateOne', async (filter, changes) => {
    update = { filter, changes }
    return { matchedCount: 1 }
  })
  const response = createResponse()

  await logout({
    auth: { userId: testUserId, tokenVersion: 3 },
  }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(update.filter.tokenVersion, 3)
  assert.equal(update.changes.$inc.tokenVersion, 1)
  assert.equal(response.clearedCookies[0].name, 'ems_access')
  assert.deepEqual(
    response.clearedCookies.map(({ options }) => options.path),
    ['/api', '/api/auth'],
  )
})
