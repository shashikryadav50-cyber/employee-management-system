/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Creates consistent API error responses.
 */
export function sendApiError(response, status, code, message, details) {
  return response.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  })
}
