/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Registers authentication, session, and password endpoints.
 */
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import {
  changePassword,
  getCurrentUser,
  issueCsrfToken,
  login,
  logout,
  recoverAdminPassword,
} from '../controllers/authController.js'
import {
  authenticate,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler(_request, response) {
    return response.status(429).json({
      success: false,
      error: {
        code: 'LOGIN_RATE_LIMITED',
        message: 'Too many login attempts. Try again later.',
      },
    })
  },
})

const adminRecoveryRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler(_request, response) {
    return response.status(429).json({
      success: false,
      error: {
        code: 'ADMIN_RECOVERY_RATE_LIMITED',
        message: 'Too many recovery attempts. Try again later.',
      },
    })
  },
})

router.get('/csrf', issueCsrfToken)
router.post('/login', loginRateLimit, verifyCsrf, login)
router.post('/admin/forgot-password', adminRecoveryRateLimit, verifyCsrf, recoverAdminPassword)
router.get('/me', authenticate, getCurrentUser)
router.post('/logout', authenticate, verifyCsrf, logout)
router.post('/change-password', authenticate, verifyCsrf, changePassword)

export default router
