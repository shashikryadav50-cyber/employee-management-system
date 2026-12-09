/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Declares public and role-protected application routes.
 */
import { LogIn, LogOut } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import ProtectedRoute from '../../shared/components/ProtectedRoute.jsx'
import RoleBasedRoute from '../../shared/components/RoleBasedRoute.jsx'
import LoadingState from '../../shared/components/LoadingState.jsx'
import AdminPasswordRecoveryPage from '../../features/auth/pages/AdminPasswordRecoveryPage.jsx'
import AdminDashboardPage from '../../features/dashboard/pages/AdminDashboardPage.jsx'
import ChangePasswordPage from '../../features/auth/pages/ChangePasswordPage.jsx'
import DepartmentsPage from '../../features/departments/pages/DepartmentsPage.jsx'
import EmployeeDetailsPage from '../../features/employees/pages/EmployeeDetailsPage.jsx'
import EmployeeManagementPage from '../../features/employees/pages/EmployeeManagementPage.jsx'
import ApplyLeavePage from '../../features/leaves/pages/ApplyLeavePage.jsx'
import EmployeeDashboardPage from '../../features/dashboard/pages/EmployeeDashboardPage.jsx'
import MyLeavesPage from '../../features/leaves/pages/MyLeavesPage.jsx'
import LeaveManagementPage from '../../features/leaves/pages/LeaveManagementPage.jsx'
import HRDashboardPage from '../../features/dashboard/pages/HRDashboardPage.jsx'
import AdminDashboardLayout from '../../shared/layouts/AdminDashboardLayout.jsx'
import LoginPage from '../../features/auth/pages/LoginPage.jsx'
import UnauthorizedPage from '../../features/auth/pages/UnauthorizedPage.jsx'
import useAuth from '../../shared/hooks/useAuth.js'

const SalaryManagementPage = lazy(() => import('../../features/salary/pages/SalaryManagementPage.jsx'))
const PayrollManagementPage = lazy(() => import('../../features/salary/pages/PayrollManagementPage.jsx'))
const MySalaryPage = lazy(() => import('../../features/salary/pages/MySalaryPage.jsx'))
const AttendanceManagementPage = lazy(() => import('../../features/attendance/pages/AttendanceManagementPage.jsx'))
const AttendanceReportsPage = lazy(() => import('../../features/attendance/pages/AttendanceReportsPage.jsx'))
const SettingsPage = lazy(() => import('../../features/settings/pages/SettingsPage.jsx'))
const MyAttendancePage = lazy(() => import('../../features/attendance/pages/MyAttendancePage.jsx'))

function SetupPage() {
  const { user, loading, logout, initializationError } = useAuth()
  const location = useLocation()
  const [logoutError, setLogoutError] = useState('')
  const [logoutSuccess, setLogoutSuccess] = useState('')
  const [signingOut, setSigningOut] = useState(false)

  async function handleLogout() {
    setLogoutError('')
    setLogoutSuccess('')
    setSigningOut(true)
    try {
      await logout()
      setLogoutSuccess('You signed out successfully.')
    } catch (error) {
      setLogoutError(error.response?.data?.error?.message || 'Unable to sign out. Try again.')
    } finally {
      setSigningOut(false)
    }
  }

  if (loading) {
    return <LoadingState />
  }

  if (user?.mustChangePassword) {
    return <Navigate to="/change-password" replace />
  }

  if (user?.role === 'Admin') {
    return <Navigate to="/dashboard" replace />
  }
  if (user?.role === 'HR') {
    return <Navigate to="/hr/dashboard" replace />
  }
  if (user?.role === 'Employee') {
    return <Navigate to="/employee/dashboard" replace />
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl items-center px-6 py-16">
      <section className="max-w-2xl">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.16em] text-brand-700">
          Employee Management System
        </p>
        <h1 className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
          Welcome to your EMS workspace
        </h1>
        <p className="mt-5 text-lg leading-8 text-slate-600">
          Manage employees, departments, leave, attendance, payroll, and organization settings from one secure workspace.
        </p>

        {location.state?.notice && (
          <p className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            {location.state.notice}
          </p>
        )}
        {initializationError && (
          <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
            {initializationError}
          </p>
        )}
        {logoutError && (
          <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {logoutError}
          </p>
        )}
        {logoutSuccess && (
          <p className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            {logoutSuccess}
          </p>
        )}

        {user ? (
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-700">
              Signed in as <strong>{user.name}</strong> · {user.role}
            </span>
            <Link
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              to="/account"
            >
              View account
            </Link>
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-60"
              disabled={signingOut}
              onClick={handleLogout}
              type="button"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        ) : (
          <Link
            className="mt-8 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700"
            to="/login"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Sign in
          </Link>
        )}
      </section>
    </main>
  )
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<SetupPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/admin/forgot-password" element={<AdminPasswordRecoveryPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route element={<RoleBasedRoute allowedRoles={['Admin']} />}>
          <Route element={<AdminDashboardLayout />}>
            <Route path="/dashboard" element={<AdminDashboardPage />} />
            <Route path="/employees" element={<EmployeeManagementPage />} />
            <Route path="/employees/:id" element={<EmployeeDetailsPage />} />
            <Route path="/departments" element={<DepartmentsPage />} />
          </Route>
        </Route>
        <Route element={<RoleBasedRoute allowedRoles={['Admin', 'HR', 'Employee']} />}>
          <Route element={<AdminDashboardLayout />}>
            <Route element={<RoleBasedRoute allowedRoles={['Admin', 'HR']} />}>
              <Route path="/leaves/manage" element={<LeaveManagementPage />} />
            </Route>
            <Route element={<RoleBasedRoute allowedRoles={['HR']} />}>
              <Route path="/hr/dashboard" element={<HRDashboardPage />} />
            </Route>
            <Route element={<RoleBasedRoute allowedRoles={['Admin', 'HR']} />}>
              <Route path="/salaries" element={<Suspense fallback={<LoadingState />}><SalaryManagementPage /></Suspense>} />
              <Route path="/payroll" element={<Suspense fallback={<LoadingState />}><PayrollManagementPage /></Suspense>} />
              <Route path="/attendance" element={<Suspense fallback={<LoadingState />}><AttendanceManagementPage /></Suspense>} />
              <Route path="/attendance/reports" element={<Suspense fallback={<LoadingState />}><AttendanceReportsPage /></Suspense>} />
              <Route path="/attendance/settings" element={<Navigate to="/settings/attendance" replace />} />
            </Route>
            <Route path="/settings/:section?" element={<Suspense fallback={<LoadingState />}><SettingsPage /></Suspense>} />
            <Route element={<RoleBasedRoute allowedRoles={['Employee']} />}>
              <Route path="/employee/dashboard" element={<EmployeeDashboardPage />} />
              <Route path="/my-attendance" element={<Suspense fallback={<LoadingState />}><MyAttendancePage /></Suspense>} />
              <Route path="/my-leaves" element={<MyLeavesPage />} />
              <Route path="/leaves/apply" element={<ApplyLeavePage />} />
              <Route path="/my-salary" element={<Suspense fallback={<LoadingState />}><MySalaryPage /></Suspense>} />
            </Route>
          </Route>
        </Route>
        <Route element={<RoleBasedRoute allowedRoles={['Admin', 'HR', 'Employee']} />}>
          <Route path="/account" element={<Navigate to="/settings/profile" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
