import { Building2, LoaderCircle, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import useAuth from '../../../shared/hooks/useAuth.js'
import {
  getOrganizationSettings,
  updateOrganizationSettings,
} from '../services/settingsApi.js'
import {
  SettingsCard,
  SettingsFeedback,
  SettingsLoading,
  settingsButtonClass,
  settingsInputClass,
} from './SettingsFeedback.jsx'

const EMPTY_SETTINGS = {
  organizationName: '',
  contactEmail: '',
  phone: '',
  address: '',
}

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to save organization settings.'
}

export default function OrganizationSettings({ compact = false }) {
  const { user } = useAuth()
  const editable = user?.role === 'Admin'
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    getOrganizationSettings()
      .then((response) => {
        if (active) setSettings(response.data.data || EMPTY_SETTINGS)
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
    setSettings((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await updateOrganizationSettings({
        organizationName: settings.organizationName.trim(),
        contactEmail: settings.contactEmail.trim(),
        phone: settings.phone.trim(),
        address: settings.address.trim(),
      })
      setSettings(response.data.data)
      window.dispatchEvent(new CustomEvent('ems:organization-settings-updated', {
        detail: response.data.data,
      }))
      setSuccess('Organization settings saved.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <SettingsLoading label="Loading organization settings…" />
  if (!settings) return <SettingsFeedback error={error || 'Organization settings are unavailable.'} />

  return (
    <div>
      <SettingsFeedback error={error} success={success} />
      {!editable && (
        <p className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          Only Admin can update organization contact details.
        </p>
      )}
      <SettingsCard compact={compact}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold text-slate-900">Organization profile</h2>
            <p className="mt-1 text-sm text-slate-600">The organization name is shown in the workspace navigation.</p>
          </div>
        </div>
        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-slate-700" htmlFor="organization-name">
            Organization name
            <input
              className={settingsInputClass}
              disabled={!editable}
              id="organization-name"
              maxLength={120}
              minLength={2}
              onChange={(event) => updateField('organizationName', event.target.value)}
              required
              value={settings.organizationName}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700" htmlFor="organization-email">
              Contact email
              <input
                autoComplete="email"
                className={settingsInputClass}
                disabled={!editable}
                id="organization-email"
                maxLength={254}
                onChange={(event) => updateField('contactEmail', event.target.value)}
                type="email"
                value={settings.contactEmail}
              />
            </label>
            <label className="text-sm font-medium text-slate-700" htmlFor="organization-phone">
              Contact phone
              <input
                autoComplete="tel"
                className={settingsInputClass}
                disabled={!editable}
                id="organization-phone"
                maxLength={30}
                onChange={(event) => updateField('phone', event.target.value)}
                type="tel"
                value={settings.phone}
              />
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700" htmlFor="organization-address">
            Address
            <textarea
              className={`${settingsInputClass} min-h-24 resize-y`}
              disabled={!editable}
              id="organization-address"
              maxLength={500}
              onChange={(event) => updateField('address', event.target.value)}
              rows={3}
              value={settings.address}
            />
          </label>
          {editable && (
            <button className={settingsButtonClass} disabled={saving} type="submit">
              {saving
                ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                : <Save className="h-4 w-4" aria-hidden="true" />}
              {saving ? 'Saving…' : 'Save organization settings'}
            </button>
          )}
        </form>
      </SettingsCard>
    </div>
  )
}
