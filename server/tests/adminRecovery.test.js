import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import bcrypt from 'bcrypt'
import cookieParser from 'cookie-parser'
import express from 'express'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')
process.env.ADMIN_EMAIL = 'configured-admin@example.invalid'
process.env.ADMIN_RECOVERY_KEY = randomBytes(48).toString('base64url')

const [
  { login, recoverAdminPassword },
  { AUTH_COOKIE, signAccessToken },
  { authenticate },
  { default: authRoutes },
] = await Promise.all([
  import('../controllers/authController.js'),
  import('../utils/auth.js'),
  import('../middleware/authMiddleware.js'),
  import('../routes/authRoutes.js'),
])

const configuredEmail = process.env.ADMIN_EMAIL
const recoveryKey = process.env.ADMIN_RECOVERY_KEY
const previousPassword = 'previous-admin-password-42'
const nextPassword = 'new-admin-password-57'
const adminId = '507f1f77bcf86cd799439011'

function createUser(overrides = {}) {
  return {
    id: adminId,
    name: 'Configured Admin',
    email: configuredEmail,
    role: 'Admin',
    status: 'Active',
    tokenVersion: 4,
    mustChangePassword: false,
    save: async function saveUser() {
      this.password = await bcrypt.hash(this.password, 4)
    },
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

function validRecoveryBody(overrides = {}) {
  return {
    email: configuredEmail,
    recoveryKey,
    newPassword: nextPassword,
    confirmPassword: nextPassword,
    ...overrides,
  }
}

test('configured Admin recovery hashes the password, invalidates sessions, and permits new login', async (t) => {
  const user = createUser({ password: await bcrypt.hash(previousPassword, 4) })
  t.mock.method(User, 'findOne', () => findOneQuery(user))
  t.mock.method(User, 'findById', () => findOneQuery(user))
  let auditEvent
  t.mock.method(console, 'info', (event) => { auditEvent = event })
  const previousToken = signAccessToken(user)
  const response = createResponse()

  await recoverAdminPassword({ body: validRecoveryBody() }, response)

  assert.equal(response.statusCode, 200)
  assert.equal(response.body.success, true)
  assert.equal(response.body.data, null)
  assert.equal(user.tokenVersion, 5)
  assert.equal(user.mustChangePassword, false)
  assert.equal(await bcrypt.compare(previousPassword, user.password), false)
  assert.equal(await bcrypt.compare(nextPassword, user.password), true)
  assert.equal(JSON.stringify(response.body).includes(recoveryKey), false)
  assert.equal(JSON.stringify(response.body).includes(nextPassword), false)
  assert.deepEqual(response.clearedCookies.map(({ name }) => name), [AUTH_COOKIE, AUTH_COOKIE])

  const recordedAudit = JSON.parse(auditEvent)
  assert.equal(recordedAudit.event, 'admin_password_recovered')
  assert.equal(recordedAudit.adminUserId, adminId)
  assert.equal(JSON.stringify(recordedAudit).includes(recoveryKey), false)
  assert.equal(JSON.stringify(recordedAudit).includes(nextPassword), false)

  const oldSessionResponse = createResponse()
  await authenticate(
    { cookies: { [AUTH_COOKIE]: previousToken } },
    oldSessionResponse,
    () => assert.fail('The previous session must be invalidated.'),
  )
  assert.equal(oldSessionResponse.statusCode, 401)

  const loginResponse = createResponse()
  await login({ body: { email: configuredEmail, password: nextPassword } }, loginResponse)
  assert.equal(loginResponse.statusCode, 200)
  assert.equal(loginResponse.body.data.user.role, 'Admin')
})

test('wrong email, recovery key, or account role returns one generic failure', async (t) => {
  const admin = createUser({ password: 'unchanged-hash' })
  const nonAdmin = createUser({ role: 'Employee', password: 'unchanged-hash' })
  let databaseUser = admin
  const queries = []
  t.mock.method(User, 'findOne', (query) => {
    queries.push(query)
    return findOneQuery(databaseUser)
  })

  const cases = [
    { body: validRecoveryBody({ recoveryKey: 'incorrect-recovery-key'.repeat(2) }), user: admin },
    { body: validRecoveryBody({ email: 'other@example.invalid' }), user: admin },
    { body: validRecoveryBody(), user: nonAdmin },
  ]
  let genericFailure
  for (const recoveryCase of cases) {
    databaseUser = recoveryCase.user
    const response = createResponse()
    await recoverAdminPassword({ body: recoveryCase.body }, response)
    assert.equal(response.statusCode, 401)
    assert.equal(recoveryCase.user.tokenVersion, 4)
    if (!genericFailure) genericFailure = response.body.error
    assert.deepEqual(response.body.error, genericFailure)
  }

  assert.ok(queries.every((query) => (
    query.email === configuredEmail && query.role === 'Admin'
  )))
})

test('recovery validates required fields, password strength, and confirmation', async (t) => {
  t.mock.method(User, 'findOne', () => assert.fail('Invalid input must not query an account.'))
  const requests = [
    { body: { email: configuredEmail }, code: 'INVALID_RECOVERY_REQUEST' },
    {
      body: validRecoveryBody({ newPassword: 'weak', confirmPassword: 'weak' }),
      code: 'INVALID_NEW_PASSWORD',
    },
    {
      body: validRecoveryBody({ confirmPassword: 'a-different-password-88' }),
      code: 'PASSWORD_CONFIRMATION_MISMATCH',
    },
  ]

  for (const request of requests) {
    const response = createResponse()
    await recoverAdminPassword({ body: request.body }, response)
    assert.equal(response.statusCode, 400)
    assert.equal(response.body.error.code, request.code)
  }
})

test('recovery is unavailable when its key is missing, weak, a placeholder, or reused from JWT configuration', async (t) => {
  const configuredKey = process.env.ADMIN_RECOVERY_KEY
  t.after(() => { process.env.ADMIN_RECOVERY_KEY = configuredKey })
  t.mock.method(User, 'findOne', () => assert.fail('Unconfigured recovery must not query an account.'))

  for (const invalidKey of [
    undefined,
    'too-short',
    'replace_with_a_long_random_recovery_key',
    process.env.JWT_SECRET,
  ]) {
    if (invalidKey === undefined) delete process.env.ADMIN_RECOVERY_KEY
    else process.env.ADMIN_RECOVERY_KEY = invalidKey
    const response = createResponse()

    await recoverAdminPassword({ body: validRecoveryBody() }, response)

    assert.equal(response.statusCode, 503)
    assert.equal(response.body.error.code, 'ADMIN_RECOVERY_UNAVAILABLE')
  }
})

test('Admin recovery endpoint rate-limits attempts and requires CSRF', async (t) => {
  t.mock.method(User, 'findOne', () => findOneQuery(null))
  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/auth', authRoutes)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`
  const csrfResponse = await fetch(`${baseUrl}/csrf`)
  const { data: { csrfToken } } = await csrfResponse.json()
  const csrfCookie = csrfResponse.headers.get('set-cookie').split(';', 1)[0]
  const headers = {
    Cookie: csrfCookie,
    'Content-Type': 'application/json',
    'X-CSRF-Token': csrfToken,
  }
  const payload = validRecoveryBody({ recoveryKey: 'wrong-recovery-key'.repeat(3) })

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await fetch(`${baseUrl}/admin/forgot-password`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    })
    assert.equal(response.status, 401)
  }

  const rateLimited = await fetch(`${baseUrl}/admin/forgot-password`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })
  assert.equal(rateLimited.status, 429)
  assert.equal((await rateLimited.json()).error.code, 'ADMIN_RECOVERY_RATE_LIMITED')
})
