/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Guards routes based on the authenticated user's role.
 */
import {
  Navigate,
  Outlet,
  useLocation,
  useOutletContext,
} from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'
import LoadingState from './LoadingState.jsx'

export default function RoleBasedRoute({ allowedRoles }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  const outletContext = useOutletContext()

  if (loading) {
    return <LoadingState />
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (!Array.isArray(allowedRoles) || !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  return <Outlet context={outletContext} />
}
