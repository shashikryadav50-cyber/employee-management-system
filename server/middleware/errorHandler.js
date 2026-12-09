/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Formats API not-found and error responses.
 */
export function notFound(request, response) {
  return response.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `No route found for ${request.method} ${request.path}.`,
    },
  })
}

export function errorHandler(error, request, response, next) {
  if (response.headersSent) {
    return next(error)
  }

  if (error.code === 11000) {
    if (error.keyPattern?.employeeId || error.keyValue?.employeeId !== undefined) {
      return response.status(409).json({
        success: false,
        error: {
          code: 'EMPLOYEE_ID_EXISTS',
          message: 'The generated employee ID already exists. Retry the request.',
        },
      })
    }

    if (error.keyPattern?.user || error.keyValue?.user !== undefined) {
      return response.status(409).json({
        success: false,
        error: {
          code: 'EMPLOYEE_PROFILE_EXISTS',
          message: 'This User account already has an employee profile.',
        },
      })
    }

    if (
      request.originalUrl?.startsWith('/api/employees')
      && (error.keyPattern?.email || error.keyValue?.email !== undefined)
    ) {
      return response.status(409).json({
        success: false,
        error: {
          code: 'EMPLOYEE_EMAIL_EXISTS',
          message: 'An account with that email already exists.',
        },
      })
    }

    if (error.keyPattern?.name || error.keyValue?.name !== undefined) {
      return response.status(409).json({
        success: false,
        error: {
          code: 'DEPARTMENT_NAME_EXISTS',
          message: 'A department with that name already exists.',
        },
      })
    }

    return response.status(409).json({
      success: false,
      error: {
        code: 'DUPLICATE_ACCOUNT',
        message: 'An account with that email already exists.',
      },
    })
  }

  if (error.name === 'ValidationError' || error.name === 'CastError' || error.status === 400) {
    return response.status(400).json({
      success: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'The request contains invalid data.',
      },
    })
  }

  if (error.status >= 400 && error.status < 500) {
    return response.status(error.status).json({
      success: false,
      error: {
        code: 'BAD_REQUEST',
        message: error.message || 'The request could not be processed.',
      },
    })
  }

  console.error(`API error on ${request.method} ${request.path}:`, error.message)
  return response.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.',
    },
  })
}
