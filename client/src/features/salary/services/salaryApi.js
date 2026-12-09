import api from '../../../shared/services/api.js'

export function getSalaryEmployees(params) {
  return api.get('/salaries/employees', { params })
}

export function getSalaryStructures(params) {
  return api.get('/salaries/structures', { params })
}

export function createSalaryStructure(payload) {
  return api.post('/salaries/structures', payload)
}

export function updateSalaryStructure(id, payload) {
  return api.put(`/salaries/structures/${id}`, payload)
}

export function getPayroll(params) {
  return api.get('/salaries/payroll', { params })
}

export function getPayrollStats(params) {
  return api.get('/salaries/payroll/stats', { params })
}

export function generatePayroll(payload) {
  return api.post('/salaries/payroll/generate', payload)
}

export function updatePayrollStatus(id, payload) {
  return api.patch(`/salaries/payroll/${id}/status`, payload)
}

export function getMySalary(params) {
  return api.get('/salaries/my', { params })
}

export async function downloadSalarySlip(payrollId) {
  const response = await api.get(`/salaries/payroll/${payrollId}/slip`, {
    responseType: 'blob',
  })
  const objectUrl = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  const disposition = response.headers['content-disposition'] || ''
  const filename = disposition.match(/filename="([^"]+)"/i)?.[1]
    || `salary-slip-${payrollId}.pdf`
  link.href = objectUrl
  link.download = filename.replace(/[^a-zA-Z0-9._-]/g, '-')
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
}
