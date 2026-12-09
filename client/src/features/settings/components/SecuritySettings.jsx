import { KeyRound, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useAuth from '../../../shared/hooks/useAuth.js'
import {
  SettingsCard,
  SettingsFeedback,
  settingsButtonClass,
  settingsInputClass,
} from './SettingsFeedback.jsx'

export default function SecuritySettings({ compact = false }) {
  const { changePassword } = useAuth()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (new TextEncoder().encode(newPassword).length < 12) {
      setError('New password must be at least 12 characters.')
      return
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setError('New password must not exceed 72 UTF-8 bytes.')
      return
    }
    if (newPassword !== confirmation) {
      setError('The new passwords do not match.')
      return
    }

    setSaving(true)
    try {
      await changePassword({ currentPassword, newPassword })
      navigate('/login', {
        replace: true,
        state: { notice: 'Password changed. Sign in with your new password.' },
      })
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to change your password.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <SettingsFeedback error={error} />
      <SettingsCard compact={compact}>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-semibold text-slate-900">Change password</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Your current password is required. After a successful change, you will sign in again using the new password.
            </p>
          </div>
        </div>
        <form className="mt-6 max-w-xl space-y-4" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-slate-700" htmlFor="settings-current-password">
            Current password
            <input
              autoComplete="current-password"
              className={settingsInputClass}
              id="settings-current-password"
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
              type="password"
              value={currentPassword}
            />
          </label>
          <label className="block text-sm font-medium text-slate-700" htmlFor="settings-new-password">
            New password
            <input
              autoComplete="new-password"
              className={settingsInputClass}
              id="settings-new-password"
              minLength={12}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              type="password"
              value={newPassword}
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">At least 12 characters; maximum 72 UTF-8 bytes.</span>
          </label>
          <label className="block text-sm font-medium text-slate-700" htmlFor="settings-confirm-password">
            Confirm new password
            <input
              autoComplete="new-password"
              className={settingsInputClass}
              id="settings-confirm-password"
              minLength={12}
              onChange={(event) => setConfirmation(event.target.value)}
              required
              type="password"
              value={confirmation}
            />
          </label>
          <button className={settingsButtonClass} disabled={saving} type="submit">
            {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? 'Updating password…' : 'Update password'}
          </button>
        </form>
      </SettingsCard>
    </div>
  )
}
