/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Registers Admin-protected employee management endpoints.
 */
import { Router } from 'express'
import {
  createEmployee,
  getEmployee,
  getEmployeeStats,
  listEmployees,
  terminateEmployee,
  updateEmployee,
} from '../controllers/employeeController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()

router.use(authenticate, requirePasswordChangeComplete, authorizeRoles('Admin'))

router.get('/', listEmployees)
router.get('/stats', getEmployeeStats)
router.get('/:id', getEmployee)
router.post('/', verifyCsrf, createEmployee)
router.put('/:id', verifyCsrf, updateEmployee)
router.delete('/:id', verifyCsrf, terminateEmployee)

export default router
