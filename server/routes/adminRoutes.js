import { Router } from 'express'
import { getDashboardStats } from '../controllers/adminDashboardController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
} from '../middleware/authMiddleware.js'

const router = Router()

router.get(
  '/dashboard/stats',
  authenticate,
  requirePasswordChangeComplete,
  authorizeRoles('Admin'),
  getDashboardStats,
)

export default router
