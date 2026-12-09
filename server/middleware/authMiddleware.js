/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Enforces authentication, role access, and CSRF protection.
 */
import { timingSafeEqual } from 'node:crypto'
import User from '../models/User.js'
import {
  AUTH_COOKIE,
  CSRF_COOKIE,
  isDemoUserEmail,
  toPublicUser,
  verifyAccessToken,
} from '../utils/auth.js'
import { USER_ROLES } from '../utils/validation.js'
import { sendApiError } from '../utils/http.js'

function sendUnauthorized(response) {
  return sendApiError(
    response,
    401,
    'UNAUTHENTICATED',
    'Authentication is required or the session is no longer valid.',
  )
}

export async function authenticate(request, response, next) {
  const token = request.cookies?.[AUTH_COOKIE]
  if (!token) {
    return sendUnauthorized(response)
  }

  let payload
  try {
    payload = verifyAccessToken(token)
  } catch {
    return sendUnauthorized(response)
  }

  if (
    typeof payload !== 'object'
    || typeof payload.sub !== 'string'
    || !Number.isSafeInteger(payload.tokenVersion)
  ) {
    return sendUnauthorized(response)
  }

  const user = await User.findById(payload.sub).select('+tokenVersion')
  if (
    !user
    || user.status !== 'Active'
    || user.tokenVersion !== payload.tokenVersion
  ) {
    return sendUnauthorized(response)
  }

  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)
  const isLogout = request.originalUrl?.startsWith('/api/auth/logout')
  if (isMutation && !isLogout && isDemoUserEmail(user.email)) {
    return sendApiError(
      response,
      403,
      'DEMO_READ_ONLY',
      'This demo account can explore EMS but cannot change or delete data.',
    )
  }

  request.auth = {
    userId: user.id,
    tokenVersion: user.tokenVersion,
  }
  request.user = toPublicUser(user)
  return next()
}

export function authorizeRoles(...allowedRoles) {
  if (
    allowedRoles.length === 0
    || allowedRoles.some((role) => !USER_ROLES.includes(role))
  ) {
    throw new TypeError('authorizeRoles requires one or more valid user roles.')
  }

  const roles = new Set(allowedRoles)
  return function authorizeRole(request, response, next) {
    if (!request.user) {
      return sendUnauthorized(response)
    }

    if (!roles.has(request.user.role)) {
      return sendApiError(
        response,
        403,
        'FORBIDDEN',
        'You do not have permission to access this resource.',
      )
    }

    return next()
  }
}

export function requirePasswordChangeComplete(request, response, next) {
  if (request.user?.mustChangePassword) {
    return sendApiError(
      response,
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'Change your temporary password before using this resource.',
    )
  }
  return next()
}

export function verifyCsrf(request, response, next) {
  const cookieToken = request.cookies?.[CSRF_COOKIE]
  const headerToken = request.get('X-CSRF-Token')

  if (typeof cookieToken !== 'string' || typeof headerToken !== 'string') {
    return sendApiError(
      response,
      403,
      'CSRF_INVALID',
      'A valid CSRF token is required.',
    )
  }

  const cookieBuffer = Buffer.from(cookieToken)
  const headerBuffer = Buffer.from(headerToken)
  if (
    cookieBuffer.length !== headerBuffer.length
    || !timingSafeEqual(cookieBuffer, headerBuffer)
  ) {
    return sendApiError(
      response,
      403,
      'CSRF_INVALID',
      'A valid CSRF token is required.',
    )
  }

  return next()
}
