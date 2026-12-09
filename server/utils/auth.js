/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Provides JWT, cookie, CSRF, and public-user helpers.
 */
import { randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { normalizeEmail } from './validation.js'

export const AUTH_COOKIE = 'ems_access'
export const CSRF_COOKIE = 'ems_csrf'
export const JWT_ISSUER = 'ems-api'
export const JWT_AUDIENCE = 'ems-client'
export const TOKEN_TTL_SECONDS = 60 * 60

export function assertJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 bytes.')
  }
  return secret
}

export function signAccessToken(user) {
  return jwt.sign(
    { tokenVersion: user.tokenVersion },
    assertJwtSecret(),
    {
      algorithm: 'HS256',
      audience: JWT_AUDIENCE,
      expiresIn: TOKEN_TTL_SECONDS,
      issuer: JWT_ISSUER,
      subject: user.id,
    },
  )
}

export function verifyAccessToken(token) {
  return jwt.verify(token, assertJwtSecret(), {
    algorithms: ['HS256'],
    audience: JWT_AUDIENCE,
    issuer: JWT_ISSUER,
  })
}

function isProduction() {
  return process.env.NODE_ENV === 'production'
}

function getCookieSameSite() {
  return isProduction() ? 'none' : 'strict'
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: getCookieSameSite(),
    path: '/api',
    maxAge: TOKEN_TTL_SECONDS * 1000,
  }
}

export function clearAuthCookie(response) {
  const options = {
    httpOnly: true,
    secure: isProduction(),
    sameSite: getCookieSameSite(),
  }
  response.clearCookie(AUTH_COOKIE, { ...options, path: '/api' })
  response.clearCookie(AUTH_COOKIE, { ...options, path: '/api/auth' })
}

export function getCsrfCookieOptions() {
  return {
    httpOnly: true,
    secure: isProduction(),
    sameSite: getCookieSameSite(),
    path: '/api',
    maxAge: 24 * 60 * 60 * 1000,
  }
}

export function createCsrfToken() {
  return randomBytes(32).toString('hex')
}

export function toPublicUser(user) {
  return {
    id: user.id ?? user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    mustChangePassword: user.mustChangePassword ?? false,
    isDemo: isDemoUserEmail(user.email),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

export function isDemoUserEmail(email) {
  const demoEmail = normalizeEmail(process.env.DEMO_EMAIL) || 'demo@ems.example'
  return Boolean(demoEmail) && normalizeEmail(email) === demoEmail
}
