import api from '../../../shared/services/api.js'

export function getMyAttendanceToday() {
  return api.get('/attendance/my/today')
}

export function getMyAttendance(params) {
  return api.get('/attendance/my', { params })
}

export function getMyAttendanceSummary(params) {
  return api.get('/attendance/my/summary', { params })
}

export function checkIn() {
  return api.post('/attendance/check-in')
}

export function checkOut() {
  return api.patch('/attendance/check-out')
}

export function getAttendance(params) {
  return api.get('/attendance', { params })
}

export function getAttendanceStats(params) {
  return api.get('/attendance/stats', { params })
}

export function getAttendanceDetails(id) {
  return api.get(`/attendance/${id}`)
}

export function getAttendanceEmployees(params) {
  return api.get('/attendance/employees', { params })
}

export function createManualAttendance(payload) {
  return api.post('/attendance/manual', payload)
}

export function updateAttendance(id, payload) {
  return api.patch(`/attendance/${id}`, payload)
}

export function getMonthlyAttendanceReport(params) {
  return api.get('/attendance/reports/monthly', { params })
}

export function getAttendancePolicy() {
  return api.get('/attendance/policy')
}

export function updateAttendancePolicy(payload) {
  return api.put('/attendance/policy', payload)
}
