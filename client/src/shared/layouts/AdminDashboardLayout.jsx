/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Shared authenticated workspace layout for all user roles.
 */
import {
  Building2,
  CalendarDays,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import useAuth from '../hooks/useAuth.js'
import { getOrganizationSettings, getProfilePhoto } from '../../features/settings/services/settingsApi.js'
import ApplicationFooter from '../components/ApplicationFooter.jsx'

function getNavigationItems(role) {
  if (role === 'Employee') {
    return [
      { label: 'Dashboard', icon: LayoutDashboard, to: '/employee/dashboard', enabled: true },
      { label: 'My Attendance', icon: CalendarDays, to: '/my-attendance', enabled: true },
      { label: 'My Leaves', icon: ClipboardCheck, to: '/my-leaves', enabled: true },
      { label: 'Apply for Leave', icon: CalendarDays, to: '/leaves/apply', enabled: true },
      { label: 'My Salary', icon: Wallet, to: '/my-salary', enabled: true },
      { label: 'Settings', icon: Settings, to: '/settings/profile', enabled: true },
    ]
  }

  if (role === 'HR') {
    return [
      { label: 'Dashboard', icon: LayoutDashboard, to: '/hr/dashboard', enabled: true },
      { label: 'Employees', icon: Users, enabled: false, title: 'Employee management requires Admin access' },
      { label: 'Departments', icon: Building2, enabled: false, title: 'Department management requires Admin access' },
      { label: 'Leave Management', icon: ClipboardCheck, to: '/leaves/manage', enabled: true },
      { label: 'Attendance', icon: CalendarDays, to: '/attendance', enabled: true },
      { label: 'Attendance Reports', icon: CalendarDays, to: '/attendance/reports', enabled: true },
      { label: 'Attendance Policy', icon: Settings, to: '/attendance/settings', enabled: true },
      { label: 'Salary Management', icon: Wallet, to: '/salaries', enabled: true },
      { label: 'Payroll Management', icon: Wallet, to: '/payroll', enabled: true },
      { label: 'Settings', icon: Settings, to: '/settings/profile', enabled: true },
    ]
  }

  return [
    { label: 'Dashboard', icon: LayoutDashboard, to: '/dashboard', enabled: true },
    { label: 'Employees', icon: Users, to: '/employees', enabled: true },
    { label: 'Departments', icon: Building2, to: '/departments', enabled: true },
    { label: 'Leave Management', icon: ClipboardCheck, to: '/leaves/manage', enabled: true },
    { label: 'Attendance', icon: CalendarDays, to: '/attendance', enabled: true },
    { label: 'Attendance Reports', icon: CalendarDays, to: '/attendance/reports', enabled: true },
    { label: 'Attendance Policy', icon: Settings, to: '/attendance/settings', enabled: true },
    { label: 'Salary Management', icon: Wallet, to: '/salaries', enabled: true },
    { label: 'Payroll Management', icon: Wallet, to: '/payroll', enabled: true },
    { label: 'Settings', icon: Settings, to: '/settings/profile', enabled: true },
  ]
}

function getLogoutError(error) {
  return error.response?.data?.error?.message || 'Unable to sign out. Please try again.'
}

export default function AdminDashboardLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [organizationName, setOrganizationName] = useState('')
  const [organizationError, setOrganizationError] = useState('')
  const [profilePhotoUrl, setProfilePhotoUrl] = useState('')
  const [profilePhotoError, setProfilePhotoError] = useState('')
  const navigationItems = getNavigationItems(user?.role)
  const homePath = user?.role === 'Employee'
    ? '/employee/dashboard'
    : user?.role === 'HR'
      ? '/hr/dashboard'
      : '/dashboard'

  useEffect(() => {
    let active = true
    const handleOrganizationUpdate = (event) => {
      setOrganizationName(event.detail?.organizationName || '')
      setOrganizationError('')
    }
    window.addEventListener('ems:organization-settings-updated', handleOrganizationUpdate)
    getOrganizationSettings()
      .then((response) => {
        if (active) setOrganizationName(response.data.data?.organizationName || '')
      })
      .catch((error) => {
        if (active) {
          setOrganizationError(
            error.response?.data?.error?.message || 'Organization branding could not be loaded.',
          )
        }
      })
    return () => {
      active = false
      window.removeEventListener('ems:organization-settings-updated', handleOrganizationUpdate)
    }
  }, [])

  useEffect(() => {
    let active = true
    let currentObjectUrl = ''

    async function loadProfilePhoto() {
      try {
        const response = await getProfilePhoto()
        const nextObjectUrl = URL.createObjectURL(response.data)
        if (!active) {
          URL.revokeObjectURL(nextObjectUrl)
          return
        }
        if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl)
        currentObjectUrl = nextObjectUrl
        setProfilePhotoUrl(nextObjectUrl)
        setProfilePhotoError('')
      } catch (error) {
        if (!active) return
        if (error.response?.status === 404) {
          if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl)
          currentObjectUrl = ''
          setProfilePhotoUrl('')
          setProfilePhotoError('')
          return
        }
        setProfilePhotoError(
          error.response?.data?.error?.message || 'Profile photo could not be loaded.',
        )
      }
    }

    const handleProfilePhotoUpdate = () => { void loadProfilePhoto() }
    window.addEventListener('ems:profile-photo-updated', handleProfilePhotoUpdate)
    if (user?.id) void loadProfilePhoto()

    return () => {
      active = false
      window.removeEventListener('ems:profile-photo-updated', handleProfilePhotoUpdate)
      if (currentObjectUrl) URL.revokeObjectURL(currentObjectUrl)
    }
  }, [user?.id])

  async function handleLogout() {
    setLogoutError('')
    setSigningOut(true)
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(getLogoutError(error))
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {mobileNavigationOpen && (
        <button
          aria-label="Close navigation menu"
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileNavigationOpen(false)}
          type="button"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileNavigationOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-100 px-6">
          <Link className="flex items-center gap-3" to={homePath} onClick={() => setMobileNavigationOpen(false)}>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold text-white">
              E
            </span>
            <span>
              <span className="block text-sm font-bold tracking-wide text-slate-900">{organizationName || 'EMS WORKSPACE'}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{user?.role || 'Administration'} workspace</span>
            </span>
          </Link>
          <button
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"
            onClick={() => setMobileNavigationOpen(false)}
            type="button"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-6">
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          {navigationItems.map(({ label, icon: Icon, to, enabled, title }) => (
            enabled ? (
              <NavLink
                className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
                key={label}
                onClick={() => setMobileNavigationOpen(false)}
                to={to}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </NavLink>
            ) : (
              <button
                className="flex w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-400"
                disabled
                key={label}
                title={title || `${label} module is not available yet`}
                type="button"
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="flex-1">{label}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide">Soon</span>
              </button>
            )
          ))}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-sm font-semibold text-blue-800">
              {profilePhotoUrl
                ? <img alt="" className="h-full w-full object-cover" src={profilePhotoUrl} />
                : user?.name?.slice(0, 1).toUpperCase() || 'A'}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{user?.name}</p>
              <p className="text-xs text-slate-500">{user?.role}</p>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              aria-expanded={mobileNavigationOpen}
              aria-label={mobileNavigationOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setMobileNavigationOpen((open) => !open)}
              type="button"
            >
              {mobileNavigationOpen
                ? <X className="h-5 w-5" aria-hidden="true" />
                : <Menu className="h-5 w-5" aria-hidden="true" />}
            </button>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {user?.role === 'Admin' ? 'Admin dashboard' : `${user?.role || 'Employee'} workspace`}
              </p>
              <p className="hidden text-xs text-slate-500 sm:block">Employee Management System</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              to="/settings/profile"
            >
              <UserRound className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </Link>
            <button
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-wait disabled:opacity-60"
              disabled={signingOut}
              onClick={handleLogout}
              type="button"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          {user?.isDemo && (
            <p className="mb-6 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900" role="status">
              Demo mode: you can explore EMS, but changes and deletions are disabled.
            </p>
          )}
          {profilePhotoError && (
            <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
              {profilePhotoError}
            </p>
          )}
          {organizationError && (
            <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
              {organizationError}
            </p>
          )}
          {logoutError && (
            <p className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {logoutError}
            </p>
          )}
          <Outlet context={{ profilePhotoUrl }} />
        </main>
        <ApplicationFooter />
      </div>
    </div>
  )
}
