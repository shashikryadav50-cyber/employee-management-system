import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import jwt from 'jsonwebtoken'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} = await import('../middleware/authMiddleware.js')
const { default: User } = await import('../models/User.js')

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

test('authentication rejects missing, malformed, and expired JWT cookies', async () => {
  const expiredToken = jwt.sign(
    { tokenVersion: 0 },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      audience: 'ems-client',
      expiresIn: '-1s',
      issuer: 'ems-api',
      subject: '507f1f77bcf86cd799439011',
    },
  )

  for (const token of [undefined, 'not-a-jwt', expiredToken]) {
    const response = createResponse()
    let nextCalled = false
    await authenticate(
      { cookies: token ? { ems_access: token } : {} },
      response,
      () => { nextCalled = true },
    )

    assert.equal(response.statusCode, 401)
    assert.equal(response.body.error.code, 'UNAUTHENTICATED')
    assert.equal(nextCalled, false)
  }
})

test('role authorization permits Admin and HR for shared routes', () => {
  for (const role of ['Admin', 'HR']) {
    let nextCalled = false
    const response = createResponse()
    authorizeRoles('Admin', 'HR')(
      { user: { role } },
      response,
      () => { nextCalled = true },
    )

    assert.equal(nextCalled, true)
    assert.equal(response.statusCode, 200)
  }

  const adminOnlyResponse = createResponse()
  let adminOnlyNextCalled = false
  authorizeRoles('Admin')(
    { user: { role: 'Admin' } },
    adminOnlyResponse,
    () => { adminOnlyNextCalled = true },
  )
  assert.equal(adminOnlyNextCalled, true)
})

test('role authorization rejects Employee from Admin and HR routes', () => {
  const response = createResponse()
  let nextCalled = false

  authorizeRoles('Admin', 'HR')(
    { user: { role: 'Employee' } },
    response,
    () => { nextCalled = true },
  )

  assert.equal(response.statusCode, 403)
  assert.equal(response.body.error.code, 'FORBIDDEN')
  assert.equal(nextCalled, false)
})

test('Admin-only authorization rejects HR and Employee roles', () => {
  for (const role of ['HR', 'Employee']) {
    const response = createResponse()
    let nextCalled = false
    authorizeRoles('Admin')(
      { user: { role } },
      response,
      () => { nextCalled = true },
    )

    assert.equal(response.statusCode, 403)
    assert.equal(response.body.error.code, 'FORBIDDEN')
    assert.equal(nextCalled, false)
  }
})

test('role authorization rejects requests without an authenticated user', () => {
  const response = createResponse()
  authorizeRoles('Admin')({}, response, () => assert.fail('next must not be called'))

  assert.equal(response.statusCode, 401)
  assert.equal(response.body.error.code, 'UNAUTHENTICATED')
})

test('temporary-password accounts must change their password before accessing modules', () => {
  const response = createResponse()
  let nextCalled = false
  requirePasswordChangeComplete(
    { user: { mustChangePassword: true } },
    response,
    () => { nextCalled = true },
  )
  assert.equal(response.statusCode, 403)
  assert.equal(response.body.error.code, 'PASSWORD_CHANGE_REQUIRED')
  assert.equal(nextCalled, false)

  requirePasswordChangeComplete(
    { user: { mustChangePassword: false } },
    createResponse(),
    () => { nextCalled = true },
  )
  assert.equal(nextCalled, true)
})

test('demo accounts can read but mutations are blocked', async (t) => {
  const previousDemoEmail = process.env.DEMO_EMAIL
  process.env.DEMO_EMAIL = 'demo@ems.example'
  t.after(() => {
    if (previousDemoEmail === undefined) delete process.env.DEMO_EMAIL
    else process.env.DEMO_EMAIL = previousDemoEmail
  })

  const demoUser = {
    id: '507f1f77bcf86cd799439014',
    _id: '507f1f77bcf86cd799439014',
    name: 'Demo Employee',
    email: 'demo@ems.example',
    role: 'Employee',
    status: 'Active',
    tokenVersion: 0,
  }
  t.mock.method(User, 'findById', () => ({
    select: async () => demoUser,
  }))
  const token = jwt.sign(
    { tokenVersion: 0 },
    process.env.JWT_SECRET,
    {
      algorithm: 'HS256',
      audience: 'ems-client',
      issuer: 'ems-api',
      subject: demoUser.id,
    },
  )

  const mutationResponse = createResponse()
  let mutationNextCalled = false
  await authenticate(
    {
      method: 'POST',
      originalUrl: '/api/leaves',
      cookies: { ems_access: token },
    },
    mutationResponse,
    () => { mutationNextCalled = true },
  )
  assert.equal(mutationResponse.statusCode, 403)
  assert.equal(mutationResponse.body.error.code, 'DEMO_READ_ONLY')
  assert.equal(mutationNextCalled, false)

  let readNextCalled = false
  await authenticate(
    {
      method: 'GET',
      originalUrl: '/api/leaves/my',
      cookies: { ems_access: token },
    },
    createResponse(),
    () => { readNextCalled = true },
  )
  assert.equal(readNextCalled, true)

  let logoutNextCalled = false
  await authenticate(
    {
      method: 'POST',
      originalUrl: '/api/auth/logout',
      cookies: { ems_access: token },
    },
    createResponse(),
    () => { logoutNextCalled = true },
  )
  assert.equal(logoutNextCalled, true)
})

test('CSRF middleware requires matching cookie and request header', () => {
  const token = 'a'.repeat(64)
  let nextCalled = false
  const validResponse = createResponse()

  verifyCsrf(
    { cookies: { ems_csrf: token }, get: () => token },
    validResponse,
    () => { nextCalled = true },
  )
  assert.equal(nextCalled, true)

  const invalidResponse = createResponse()
  verifyCsrf(
    { cookies: { ems_csrf: token }, get: () => 'b'.repeat(64) },
    invalidResponse,
    () => assert.fail('next must not be called'),
  )
  assert.equal(invalidResponse.statusCode, 403)
  assert.equal(invalidResponse.body.error.code, 'CSRF_INVALID')
})

test('serialized user profiles never include password or token version', () => {
  const user = new User({
    name: 'Test User',
    email: 'test@example.invalid',
    password: 'a-test-password-that-is-not-an-account-secret',
    role: 'Employee',
  })

  const serialized = user.toJSON()
  assert.equal(Object.hasOwn(serialized, 'password'), false)
  assert.equal(Object.hasOwn(serialized, 'tokenVersion'), false)
})
