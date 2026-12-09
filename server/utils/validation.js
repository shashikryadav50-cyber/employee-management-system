/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines shared roles and request validation helpers.
 */
export const USER_ROLES = Object.freeze(['Admin', 'HR', 'Employee'])
export const ACCOUNT_STATUSES = Object.freeze(['Active', 'Inactive'])

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

export function isValidEmail(email) {
  return typeof email === 'string'
    && email.length <= 254
    && EMAIL_PATTERN.test(email)
}

export function getPasswordValidationError(password, minimumLength = 12) {
  if (typeof password !== 'string' || password.length < minimumLength) {
    const unit = minimumLength === 1 ? 'character' : 'characters'
    return `Password must be at least ${minimumLength} ${unit} long.`
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
    return 'Password must not exceed 72 UTF-8 bytes.'
  }

  return null
}
