import { Router } from 'express'
import {
  getLeavePolicy,
  updateLeavePolicy,
} from '../controllers/leaveController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()

router.use(authenticate, requirePasswordChangeComplete)
router.get('/', authorizeRoles('Admin', 'HR'), getLeavePolicy)
router.put('/', verifyCsrf, authorizeRoles('Admin'), updateLeavePolicy)

export default router
