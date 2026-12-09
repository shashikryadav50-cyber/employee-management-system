import api from '../../../shared/services/api.js'

export function getMyLeaves(params) {
  return api.get('/leaves/my', { params })
}

export function getMyLeaveBalance() {
  return api.get('/leaves/my/balance')
}

export function createLeaveApplication(payload) {
  return api.post('/leaves', payload)
}

export function getLeaveDetails(id) {
  return api.get(`/leaves/${id}`)
}

export function cancelLeaveApplication(id) {
  return api.patch(`/leaves/${id}/cancel`)
}

export function getLeaveApplications(params) {
  return api.get('/leaves', { params })
}

export function getLeaveStatistics() {
  return api.get('/leaves/stats')
}

export function reviewLeaveApplication(id, payload) {
  return api.patch(`/leaves/${id}/review`, payload)
}

export function getLeavePolicy() {
  return api.get('/leave-policies')
}

export function updateLeavePolicy(payload) {
  return api.put('/leave-policies', payload)
}
