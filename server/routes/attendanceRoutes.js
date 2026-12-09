import { Router } from 'express'
import {
  checkIn,
  checkOut,
  createManualAttendance,
  getAttendance,
  getAttendancePolicy,
  getAttendanceStats,
  listAttendanceEmployees,
  getMonthlyAttendanceReport,
  getMyAttendanceSummary,
  getMyToday,
  listAttendance,
  listMyAttendance,
  updateAttendance,
  updateAttendancePolicy,
} from '../controllers/attendanceController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()
const attendanceManager = authorizeRoles('Admin', 'HR')

router.use(authenticate, requirePasswordChangeComplete)

router.get('/my/today', authorizeRoles('Employee'), getMyToday)
router.get('/my/summary', authorizeRoles('Employee'), getMyAttendanceSummary)
router.get('/my', authorizeRoles('Employee'), listMyAttendance)

router.get('/policy', attendanceManager, getAttendancePolicy)
router.put('/policy', verifyCsrf, authorizeRoles('Admin'), updateAttendancePolicy)
router.get('/employees', attendanceManager, listAttendanceEmployees)

router.post('/check-in', verifyCsrf, authorizeRoles('Employee'), checkIn)
router.patch('/check-out', verifyCsrf, authorizeRoles('Employee'), checkOut)

router.get('/stats', attendanceManager, getAttendanceStats)
router.get('/reports/monthly', attendanceManager, getMonthlyAttendanceReport)
router.post('/manual', verifyCsrf, attendanceManager, createManualAttendance)
router.get('/', attendanceManager, listAttendance)
router.get('/:id', attendanceManager, getAttendance)
router.patch('/:id', verifyCsrf, attendanceManager, updateAttendance)

export default router
