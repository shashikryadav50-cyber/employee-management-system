import { Router } from 'express'
import {
  createDepartment,
  deleteDepartment,
  getDepartment,
  getDepartmentStats,
  listDepartmentHeads,
  listDepartments,
  updateDepartment,
} from '../controllers/departmentController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()

router.use(authenticate)
router.use(requirePasswordChangeComplete)

router.get('/', listDepartments)
router.get('/stats', getDepartmentStats)
router.get('/department-heads', listDepartmentHeads)
router.get('/:id', getDepartment)
router.post('/', verifyCsrf, authorizeRoles('Admin'), createDepartment)
router.put('/:id', verifyCsrf, authorizeRoles('Admin'), updateDepartment)
router.delete('/:id', verifyCsrf, authorizeRoles('Admin'), deleteDepartment)

export default router
