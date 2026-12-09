import { Bell, LoaderCircle, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../services/settingsApi.js'
import {
  SettingsCard,
  SettingsFeedback,
  SettingsLoading,
  settingsButtonClass,
} from './SettingsFeedback.jsx'

const OPTIONS = [
  ['leaveUpdates', 'Leave updates', 'Receive a preference for changes to leave applications.'],
  ['attendanceReminders', 'Attendance reminders', 'Receive a preference for attendance-related reminders.'],
  ['payrollUpdates', 'Payroll updates', 'Receive a preference for payroll-related announcements.'],
]

export default function NotificationsSettings({ compact = false }) {
  const [preferences, setPreferences] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    getNotificationPreferences()
      .then((response) => {
        if (active) setPreferences(response.data.data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.error?.message || 'Unable to load notification preferences.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await updateNotificationPreferences(preferences)
      setPreferences(response.data.data)
      setSuccess('Notification preferences saved.')
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to save notification preferences.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <SettingsLoading label="Loading notification preferences…" />
  if (!preferences) return <SettingsFeedback error={error || 'Notification preferences are unavailable.'} />

  return (
    <div>
      <SettingsFeedback error={error} success={success} />
      <SettingsCard compact={compact}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold text-slate-900">Notification preferences</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Your choices are saved to your account. Email and in-app notification delivery channels are not configured in this application yet.
            </p>
          </div>
        </div>
        <form className="mt-5 space-y-3" onSubmit={handleSubmit}>
          {OPTIONS.map(([field, title, description]) => (
            <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4" key={field}>
              <span>
                <span className="block text-sm font-medium text-slate-800">{title}</span>
                <span className="mt-1 block text-xs text-slate-500">{description}</span>
              </span>
              <input
                checked={preferences[field]}
                className="h-4 w-4 accent-brand-600"
                onChange={(event) => setPreferences((current) => ({
                  ...current,
                  [field]: event.target.checked,
                }))}
                type="checkbox"
              />
            </label>
          ))}
          <button className={`${settingsButtonClass} mt-2`} disabled={saving} type="submit">
            {saving
              ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <Save className="h-4 w-4" aria-hidden="true" />}
            {saving ? 'Saving…' : 'Save notification preferences'}
          </button>
        </form>
      </SettingsCard>
    </div>
  )
}
