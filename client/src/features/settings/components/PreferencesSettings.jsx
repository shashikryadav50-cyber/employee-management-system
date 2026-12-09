import { LoaderCircle, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  getPersonalPreferences,
  updatePersonalPreferences,
} from '../services/settingsApi.js'
import {
  SettingsCard,
  SettingsFeedback,
  SettingsLoading,
  settingsButtonClass,
  settingsInputClass,
} from './SettingsFeedback.jsx'

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to save personal preferences.'
}

export default function PreferencesSettings({ compact = false, onSaved }) {
  const [preferences, setPreferences] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    getPersonalPreferences()
      .then((response) => {
        if (active) setPreferences(response.data.data)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function updateField(field, value) {
    setPreferences((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await updatePersonalPreferences(preferences)
      setPreferences(response.data.data)
      onSaved(response.data.data)
      setSuccess('Personal preferences saved.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <SettingsLoading label="Loading personal preferences…" />
  if (!preferences) return <SettingsFeedback error={error || 'Personal preferences are unavailable.'} />

  const formattedCurrentTime = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: preferences.timeFormat === '12-hour',
  }).format(new Date())

  return (
    <div>
      <SettingsFeedback error={error} success={success} />
      <SettingsCard compact={compact}>
        <h2 className="font-semibold text-slate-900">Display preferences</h2>
        <p className="mt-1 text-sm text-slate-600">These preferences are saved to your account and used by the Settings workspace.</p>
        <form className="mt-5 space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700" htmlFor="settings-date-format">
              Date format
              <select
                className={settingsInputClass}
                id="settings-date-format"
                onChange={(event) => updateField('dateFormat', event.target.value)}
                value={preferences.dateFormat}
              >
                <option value="MMM d, yyyy">Mar 8, 2026</option>
                <option value="dd/MM/yyyy">08/03/2026</option>
                <option value="MM/dd/yyyy">03/08/2026</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700" htmlFor="settings-time-format">
              Time format
              <select
                className={settingsInputClass}
                id="settings-time-format"
                onChange={(event) => updateField('timeFormat', event.target.value)}
                value={preferences.timeFormat}
              >
                <option value="12-hour">12-hour</option>
                <option value="24-hour">24-hour</option>
              </select>
            </label>
          </div>
          <p className="text-xs text-slate-500" aria-live="polite">
            Current time preview: <span className="font-medium text-slate-700">{formattedCurrentTime}</span>
          </p>
          <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-4">
            <span>
              <span className="block text-sm font-medium text-slate-800">Compact Settings layout</span>
              <span className="mt-1 block text-xs text-slate-500">Use reduced spacing in Settings cards.</span>
            </span>
            <input
              checked={preferences.compactMode}
              className="h-4 w-4 accent-brand-600"
              onChange={(event) => updateField('compactMode', event.target.checked)}
              type="checkbox"
            />
          </label>
          <button className={settingsButtonClass} disabled={saving} type="submit">
            {saving
              ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <Save className="h-4 w-4" aria-hidden="true" />}
            {saving ? 'Saving…' : 'Save preferences'}
          </button>
        </form>
      </SettingsCard>
    </div>
  )
}
