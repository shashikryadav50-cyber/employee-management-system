import { Router } from 'express'
import {
  cancelMyLeave,
  createLeave,
  getLeave,
  getLeaveStats,
  getMyLeaveBalance,
  listLeaves,
  listMyLeaves,
  reviewLeave,
} from '../controllers/leaveController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()

router.use(authenticate, requirePasswordChangeComplete)

router.get('/my/balance', authorizeRoles('Employee'), getMyLeaveBalance)
router.get('/my', authorizeRoles('Employee'), listMyLeaves)
router.post('/', authorizeRoles('Employee'), verifyCsrf, createLeave)
router.get('/stats', authorizeRoles('Admin', 'HR'), getLeaveStats)
router.get('/', authorizeRoles('Admin', 'HR'), listLeaves)
router.get('/:id', authorizeRoles('Admin', 'HR', 'Employee'), getLeave)
router.patch('/:id/cancel', authorizeRoles('Employee'), verifyCsrf, cancelMyLeave)
router.patch('/:id/review', authorizeRoles('Admin', 'HR'), verifyCsrf, reviewLeave)

export default router
