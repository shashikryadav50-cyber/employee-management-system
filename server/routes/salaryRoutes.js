import { Router } from 'express'
import {
  createSalaryStructure,
  downloadSalarySlip,
  generatePayroll,
  getMyPayroll,
  getMySalary,
  getPayroll,
  getPayrollStats,
  getSalaryStructure,
  listEmployeeSalaryStructures,
  listPayroll,
  listSalaryEmployees,
  listSalaryStructures,
  updatePayrollStatus,
  updateSalaryStructure,
} from '../controllers/salaryController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()
const salaryManager = authorizeRoles('Admin', 'HR')

router.use(authenticate)
router.use(requirePasswordChangeComplete)

router.get('/employees', salaryManager, listSalaryEmployees)
router.get('/structures', salaryManager, listSalaryStructures)
router.get('/structures/employee/:employeeId', salaryManager, listEmployeeSalaryStructures)
router.get('/structures/:id', salaryManager, getSalaryStructure)
router.post('/structures', verifyCsrf, salaryManager, createSalaryStructure)
router.put('/structures/:id', verifyCsrf, salaryManager, updateSalaryStructure)

router.get('/payroll', salaryManager, listPayroll)
router.get('/payroll/stats', salaryManager, getPayrollStats)
router.get('/payroll/:id/slip', authorizeRoles('Admin', 'HR', 'Employee'), downloadSalarySlip)
router.get('/payroll/:id', salaryManager, getPayroll)
router.post('/payroll/generate', verifyCsrf, salaryManager, generatePayroll)
router.patch('/payroll/:id/status', verifyCsrf, salaryManager, updatePayrollStatus)

router.get('/my', authorizeRoles('Employee'), getMySalary)
router.get('/my/:id', authorizeRoles('Employee'), getMyPayroll)

export default router
