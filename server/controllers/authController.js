/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Implements authentication, session, and password use cases.
 */
import bcrypt from 'bcrypt'
import { createHash, timingSafeEqual } from 'node:crypto'
import User from '../models/User.js'
import {
  AUTH_COOKIE,
  CSRF_COOKIE,
  clearAuthCookie,
  createCsrfToken,
  getAuthCookieOptions,
  getCsrfCookieOptions,
  signAccessToken,
  toPublicUser,
} from '../utils/auth.js'
import {
  getPasswordValidationError,
  isValidEmail,
  normalizeEmail,
} from '../utils/validation.js'
import { sendApiError } from '../utils/http.js'

export function issueCsrfToken(request, response) {
  const existingToken = request.cookies?.[CSRF_COOKIE]
  const csrfToken = typeof existingToken === 'string' && /^[a-f0-9]{64}$/.test(existingToken)
    ? existingToken
    : createCsrfToken()

  response.cookie(CSRF_COOKIE, csrfToken, getCsrfCookieOptions())
  return response.status(200).json({
    success: true,
    data: { csrfToken },
    message: 'CSRF token issued.',
  })
}

export async function login(request, response) {
  const email = normalizeEmail(request.body?.email)
  const password = request.body?.password

  if (!isValidEmail(email)) {
    return sendApiError(response, 400, 'INVALID_EMAIL', 'Enter a valid email address.')
  }

  const passwordError = getPasswordValidationError(password, 1)
  if (passwordError) {
    return sendApiError(response, 400, 'INVALID_PASSWORD', passwordError)
  }

  const user = await User.findOne({ email }).select('+password +tokenVersion')
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return sendApiError(response, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
  }

  if (user.status !== 'Active') {
    return sendApiError(response, 403, 'ACCOUNT_INACTIVE', 'This account is inactive.')
  }

  const token = signAccessToken(user)
  clearAuthCookie(response)
  response.cookie(AUTH_COOKIE, token, getAuthCookieOptions())
  return response.status(200).json({
    success: true,
    data: { user: toPublicUser(user) },
    message: 'Login successful.',
  })
}

export function getCurrentUser(request, response) {
  return response.status(200).json({
    success: true,
    data: { user: request.user },
    message: 'Authenticated user loaded.',
  })
}

export async function logout(request, response) {
  const result = await User.updateOne(
    { _id: request.auth.userId, tokenVersion: request.auth.tokenVersion },
    { $inc: { tokenVersion: 1 } },
  )
  clearAuthCookie(response)

  if (result.matchedCount !== 1) {
    return sendApiError(response, 401, 'SESSION_INVALID', 'The session is no longer valid.')
  }

  return response.status(200).json({
    success: true,
    data: null,
    message: 'Logout successful.',
  })
}

export async function changePassword(request, response) {
  const { currentPassword, newPassword } = request.body ?? {}
  const passwordError = getPasswordValidationError(newPassword)

  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    return sendApiError(response, 400, 'INVALID_CURRENT_PASSWORD', 'Enter your current password.')
  }
  if (getPasswordValidationError(currentPassword, 1)) {
    return sendApiError(response, 400, 'INVALID_CURRENT_PASSWORD', 'Current password is invalid.')
  }

  if (passwordError) {
    return sendApiError(response, 400, 'INVALID_NEW_PASSWORD', passwordError)
  }

  const user = await User.findById(request.auth.userId).select('+password +tokenVersion')
  if (!user || user.status !== 'Active') {
    clearAuthCookie(response)
    return sendApiError(response, 401, 'SESSION_INVALID', 'The session is no longer valid.')
  }

  if (!(await bcrypt.compare(currentPassword, user.password))) {
    return sendApiError(response, 401, 'CURRENT_PASSWORD_INCORRECT', 'Current password is incorrect.')
  }

  if (currentPassword === newPassword) {
    return sendApiError(response, 400, 'PASSWORD_UNCHANGED', 'Choose a different new password.')
  }

  user.password = newPassword
  user.mustChangePassword = false
  user.tokenVersion += 1
  await user.save()
  clearAuthCookie(response)

  return response.status(200).json({
    success: true,
    data: { user: toPublicUser(user) },
    message: 'Password changed. Sign in again with your new password.',
  })
}

function recoveryKeyMatches(candidate, configuredKey) {
  const candidateDigest = createHash('sha256').update(candidate, 'utf8').digest()
  const configuredDigest = createHash('sha256').update(configuredKey, 'utf8').digest()
  return timingSafeEqual(candidateDigest, configuredDigest)
}

export async function recoverAdminPassword(request, response) {
  const body = request.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return sendApiError(response, 400, 'INVALID_RECOVERY_REQUEST', 'Complete all required fields.')
  }

  const email = normalizeEmail(body.email)
  const { recoveryKey, newPassword, confirmPassword } = body
  if (
    !isValidEmail(email)
    || typeof recoveryKey !== 'string'
    || !recoveryKey
    || Buffer.byteLength(recoveryKey, 'utf8') > 512
    || typeof newPassword !== 'string'
    || typeof confirmPassword !== 'string'
  ) {
    return sendApiError(response, 400, 'INVALID_RECOVERY_REQUEST', 'Complete all required fields with valid values.')
  }

  const passwordError = getPasswordValidationError(newPassword)
  if (passwordError) {
    return sendApiError(response, 400, 'INVALID_NEW_PASSWORD', passwordError)
  }
  if (newPassword !== confirmPassword) {
    return sendApiError(response, 400, 'PASSWORD_CONFIRMATION_MISMATCH', 'The new passwords do not match.')
  }

  const configuredEmail = normalizeEmail(process.env.ADMIN_EMAIL)
  const configuredKey = process.env.ADMIN_RECOVERY_KEY
  if (
    !isValidEmail(configuredEmail)
    || typeof configuredKey !== 'string'
    || Buffer.byteLength(configuredKey, 'utf8') < 32
    || configuredKey === process.env.JWT_SECRET
    || configuredKey === 'replace_with_a_long_random_recovery_key'
  ) {
    return sendApiError(response, 503, 'ADMIN_RECOVERY_UNAVAILABLE', 'Admin password recovery is unavailable.')
  }

  const keyMatches = recoveryKeyMatches(recoveryKey, configuredKey)
  const user = await User.findOne({
    email: configuredEmail,
    role: 'Admin',
  }).select('+tokenVersion')

  if (email !== configuredEmail || !keyMatches || !user || user.role !== 'Admin') {
    return sendApiError(response, 401, 'ADMIN_RECOVERY_FAILED', 'The recovery details are invalid.')
  }

  user.password = newPassword
  user.mustChangePassword = false
  user.tokenVersion += 1
  await user.save()

  console.info(JSON.stringify({
    event: 'admin_password_recovered',
    adminUserId: user.id,
    timestamp: new Date().toISOString(),
  }))
  clearAuthCookie(response)

  return response.status(200).json({
    success: true,
    data: null,
    message: 'Admin password reset. Sign in with your new password.',
  })
}
