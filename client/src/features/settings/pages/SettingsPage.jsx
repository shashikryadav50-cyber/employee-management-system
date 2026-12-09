import {
  Bell,
  Building2,
  CalendarDays,
  ClipboardCheck,
  KeyRound,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  Link,
  Navigate,
  NavLink,
  useParams,
} from 'react-router-dom'
import LoadingState from '../../../shared/components/LoadingState.jsx'
import LeavePolicySettings from '../components/LeavePolicySettings.jsx'
import NotificationsSettings from '../components/NotificationsSettings.jsx'
import OrganizationSettings from '../components/OrganizationSettings.jsx'
import PreferencesSettings from '../components/PreferencesSettings.jsx'
import ProfileSettings from '../components/ProfileSettings.jsx'
import SecuritySettings from '../components/SecuritySettings.jsx'
import { SettingsFeedback } from '../components/SettingsFeedback.jsx'
import useAuth from '../../../shared/hooks/useAuth.js'
import { getPersonalPreferences } from '../services/settingsApi.js'

const AttendanceSettingsPage = lazy(() => import('../../attendance/pages/AttendanceSettingsPage.jsx'))

const SETTINGS_SECTIONS = [
  { id: 'profile', label: 'My Profile', icon: UserRound, roles: ['Admin', 'HR', 'Employee'] },
  { id: 'security', label: 'Security', icon: KeyRound, roles: ['Admin', 'HR', 'Employee'] },
  { id: 'preferences', label: 'Personal Preferences', icon: SlidersHorizontal, roles: ['Admin', 'HR', 'Employee'] },
  { id: 'notifications', label: 'Notifications', icon: Bell, roles: ['Admin', 'HR', 'Employee'] },
  { id: 'organization', label: 'Organization Settings', icon: Building2, roles: ['Admin', 'HR', 'Employee'] },
  { id: 'attendance', label: 'Attendance Policy', icon: CalendarDays, roles: ['Admin', 'HR'] },
  { id: 'leave', label: 'Leave Policy', icon: ClipboardCheck, roles: ['Admin', 'HR'] },
]

export default function SettingsPage() {
  const { section } = useParams()
  const { user } = useAuth()
  const [preferences, setPreferences] = useState({
    dateFormat: 'MMM d, yyyy',
    timeFormat: '12-hour',
    compactMode: false,
  })
  const [preferencesError, setPreferencesError] = useState('')
  const availableSections = useMemo(
    () => SETTINGS_SECTIONS.filter((item) => item.roles.includes(user?.role)),
    [user?.role],
  )
  const activeSection = availableSections.find((item) => item.id === section)

  useEffect(() => {
    let active = true
    getPersonalPreferences()
      .then((response) => {
        if (active) setPreferences(response.data.data)
      })
      .catch((requestError) => {
        if (active) {
          setPreferencesError(
            requestError.response?.data?.error?.message
              || 'Unable to load saved display preferences.',
          )
        }
      })
    return () => { active = false }
  }, [])

  if (!section || !activeSection) return <Navigate to="/settings/profile" replace />

  return (
    <div>
      <header className="mb-7">
        <p className="text-sm font-semibold text-brand-700">Workspace</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Settings</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Manage your profile, account security, preferences, and organization policies.
        </p>
      </header>

      <div className="mb-6 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2">
        <nav aria-label="Settings sections" className="flex min-w-max gap-1">
          {availableSections.map(({ id, label, icon: Icon }) => (
            <NavLink
              aria-current={section === id ? 'page' : undefined}
              className={({ isActive }) => `inline-flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
              key={id}
              to={`/settings/${id}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{activeSection.label}</h2>
        </div>
        {user?.role === 'Employee' && (
          <Link className="text-sm font-medium text-brand-700 hover:underline" to="/employee/dashboard">
            Back to dashboard
          </Link>
        )}
      </div>

      {preferencesError && <SettingsFeedback error={preferencesError} />}
      <div data-settings-compact={preferences.compactMode ? 'true' : 'false'}>
        {section === 'profile' && (
          <ProfileSettings compact={preferences.compactMode} dateFormat={preferences.dateFormat} />
        )}
        {section === 'security' && <SecuritySettings compact={preferences.compactMode} />}
        {section === 'preferences' && (
          <PreferencesSettings
            compact={preferences.compactMode}
            onSaved={setPreferences}
          />
        )}
        {section === 'notifications' && <NotificationsSettings compact={preferences.compactMode} />}
        {section === 'organization' && <OrganizationSettings compact={preferences.compactMode} />}
        {section === 'attendance' && (
          <Suspense fallback={<LoadingState />}>
            <AttendanceSettingsPage />
          </Suspense>
        )}
        {section === 'leave' && <LeavePolicySettings compact={preferences.compactMode} />}
      </div>
    </div>
  )
}
