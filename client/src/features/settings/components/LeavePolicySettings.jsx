import { LoaderCircle, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import useAuth from '../../../shared/hooks/useAuth.js'
import { getLeavePolicy, updateLeavePolicy } from '../../leaves/services/leaveApi.js'
import {
  SettingsCard,
  SettingsFeedback,
  SettingsLoading,
  settingsButtonClass,
  settingsInputClass,
} from './SettingsFeedback.jsx'

const ALLOCATIONS = [
  ['annual', 'Annual leave'],
  ['sick', 'Sick leave'],
  ['casual', 'Casual leave'],
]

export default function LeavePolicySettings({ compact = false }) {
  const { user } = useAuth()
  const editable = user?.role === 'Admin'
  const [policy, setPolicy] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    getLeavePolicy()
      .then((response) => {
        if (active) setPolicy(response.data.data.policy)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.error?.message || 'Unable to load leave policy.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  function updateAllocation(field, value) {
    setPolicy((current) => ({
      ...current,
      allocations: { ...current.allocations, [field]: value === '' ? '' : Number(value) },
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (ALLOCATIONS.some(([field]) => (
      !Number.isInteger(policy.allocations[field])
      || policy.allocations[field] < 0
      || policy.allocations[field] > 366
    ))) {
      setError('Each leave allocation must be a whole number from 0 to 366.')
      return
    }
    setSaving(true)
    try {
      const response = await updateLeavePolicy({ allocations: policy.allocations })
      setPolicy(response.data.data.policy)
      setSuccess('Leave policy saved.')
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to save leave policy.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <SettingsLoading label="Loading leave policy…" />
  if (!policy) return <SettingsFeedback error={error || 'Leave policy is unavailable.'} />

  return (
    <div>
      <SettingsFeedback error={error} success={success} />
      {!editable && (
        <p className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          HR can view leave allocations. Only Admin can change the leave policy.
        </p>
      )}
      <SettingsCard compact={compact}>
        <h2 className="font-semibold text-slate-900">Annual leave allocations</h2>
        <p className="mt-1 text-sm text-slate-600">These calendar-year allocations are used by the existing leave balance calculations.</p>
        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          {ALLOCATIONS.map(([field, label]) => (
            <label className="block max-w-sm text-sm font-medium text-slate-700" htmlFor={`leave-allocation-${field}`} key={field}>
              {label} (days)
              <input
                className={settingsInputClass}
                disabled={!editable}
                id={`leave-allocation-${field}`}
                max="366"
                min="0"
                onChange={(event) => updateAllocation(field, event.target.value)}
                required
                type="number"
                value={policy.allocations[field]}
              />
            </label>
          ))}
          {editable && (
            <button className={settingsButtonClass} disabled={saving} type="submit">
              {saving
                ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                : <Save className="h-4 w-4" aria-hidden="true" />}
              {saving ? 'Saving…' : 'Save leave policy'}
            </button>
          )}
        </form>
      </SettingsCard>
    </div>
  )
}
