import api from '../../../shared/services/api.js'

export function getAdminDashboardStats() {
  return api.get('/admin/dashboard/stats')
}
