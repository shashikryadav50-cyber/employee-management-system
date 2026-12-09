/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Configures the Axios client and CSRF request handling.
 */
import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
  withCredentials: true,
})

let csrfToken = ''

export async function initializeCsrfToken() {
  const response = await api.get('/auth/csrf')
  csrfToken = response.data.data.csrfToken
  return csrfToken
}

export function hasCsrfToken() {
  return Boolean(csrfToken)
}

api.interceptors.request.use((config) => {
  const method = config.method?.toLowerCase()
  const isMutation = ['post', 'put', 'patch', 'delete'].includes(method)

  if (isMutation && (
    config.url?.startsWith('/auth/')
    || config.url?.startsWith('/departments')
    || config.url?.startsWith('/employees')
    || config.url?.startsWith('/leaves')
    || config.url?.startsWith('/leave-policies')
    || config.url?.startsWith('/salaries')
    || config.url?.startsWith('/attendance')
    || config.url?.startsWith('/settings')
  )) {
    if (!csrfToken) {
      return Promise.reject(new Error('CSRF token is not initialized.'))
    }
    config.headers['X-CSRF-Token'] = csrfToken
  }

  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error.config?.url || ''
    const isExpectedUnauthorized = /\/auth\/(login|change-password|csrf|admin\/forgot-password)(?:$|[?])/.test(url)

    if (error.response?.status === 401 && !isExpectedUnauthorized) {
      window.dispatchEvent(new Event('ems:auth-unauthorized'))
    }

    return Promise.reject(error)
  },
)

export default api
