import api from '../../../shared/services/api.js'

export function listEmployees(params) {
  return api.get('/employees', { params })
}

export function getEmployee(id) {
  return api.get(`/employees/${id}`)
}

export function getEmployeeStats() {
  return api.get('/employees/stats')
}

export function createEmployee(payload) {
  return api.post('/employees', payload)
}

export function updateEmployee(id, payload) {
  return api.put(`/employees/${id}`, payload)
}

export function terminateEmployee(id) {
  return api.delete(`/employees/${id}`)
}
