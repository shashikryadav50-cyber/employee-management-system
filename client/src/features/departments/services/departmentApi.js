import api from '../../../shared/services/api.js'

export function listDepartments(params) {
  return api.get('/departments', { params })
}

export function getDepartmentStats() {
  return api.get('/departments/stats')
}

export function loadDepartmentHeads() {
  return api.get('/departments/department-heads')
}

export function createDepartment(payload) {
  return api.post('/departments', payload)
}

export function updateDepartment(id, payload) {
  return api.put(`/departments/${id}`, payload)
}

export function deleteDepartment(id) {
  return api.delete(`/departments/${id}`)
}

export async function loadDepartments() {
  const departments = []
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    const response = await api.get('/departments', { params: { page, limit: 100 } })
    departments.push(...response.data.data.departments)
    totalPages = response.data.data.pagination.totalPages
    page += 1
  }
  return departments
}
