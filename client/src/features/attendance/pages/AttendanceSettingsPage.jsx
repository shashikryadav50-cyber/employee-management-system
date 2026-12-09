import { AlertCircle, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import useAuth from '../../../shared/hooks/useAuth.js'
import { getAttendancePolicy, updateAttendancePolicy } from '../services/attendanceApi.js'

const WEEKDAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
]

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to save attendance policy.'
}

export default function AttendanceSettingsPage() {
  const { user } = useAuth()
  const [policy, setPolicy] = useState(null)
  const [holidayDate, setHolidayDate] = useState('')
  const [holidayName, setHolidayName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const editable = user?.role === 'Admin'

  useEffect(() => {
    let active = true
    getAttendancePolicy()
      .then((response) => {
        if (active) setPolicy(response.data.data)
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
    setPolicy((current) => ({ ...current, [field]: value }))
  }

  function toggleWeekday(day) {
    const selected = new Set(policy.weeklyOffDays)
    if (selected.has(day)) selected.delete(day)
    else selected.add(day)
    updateField('weeklyOffDays', [...selected].sort((left, right) => left - right))
  }

  function addHoliday() {
    if (!holidayDate) return
    if (policy.holidays.some((holiday) => holiday.date === holidayDate)) {
      setError('That holiday date is already configured.')
      return
    }
    updateField('holidays', [...policy.holidays, { date: holidayDate, name: holidayName.trim() }].sort((a, b) => a.date.localeCompare(b.date)))
    setHolidayDate('')
    setHolidayName('')
    setError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await updateAttendancePolicy(policy)
      setPolicy(response.data.data)
      setSuccess('Attendance policy saved.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500" role="status">Loading attendance policy…</div>
  if (!policy) return <p className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">{error || 'Attendance policy is unavailable.'}</p>

  return (
    <div>
      <header className="mb-7">
        <p className="text-sm font-semibold text-brand-700">Attendance</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Attendance Policy</h1>
        <p className="mt-2 text-sm text-slate-600">Configure organization-local attendance rules. No office hours are assumed until you set them.</p>
      </header>
      {!editable && <p className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">HR can view the policy. Only Admin can change these settings.</p>}
      {error && <p className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert"><AlertCircle className="h-4 w-4" />{error}</p>}
      {success && <p className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p>}

      <form className="space-y-6" onSubmit={handleSubmit}>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Organization schedule</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-medium text-slate-700">IANA timezone
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" disabled={!editable} maxLength={100} onChange={(event) => updateField('organizationTimeZone', event.target.value)} placeholder="e.g. Asia/Kolkata" required value={policy.organizationTimeZone} />
              <span className="mt-1 block text-xs font-normal text-slate-500">Use an IANA timezone; the current default is UTC.</span>
            </label>
            <label className="text-sm font-medium text-slate-700">Office start
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" disabled={!editable} onChange={(event) => updateField('officeStartTime', event.target.value)} type="time" value={policy.officeStartTime || ''} />
              <span className="mt-1 block text-xs font-normal text-slate-500">Leave blank until your organization sets its start time.</span>
            </label>
            <label className="text-sm font-medium text-slate-700">Office end
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" disabled={!editable} onChange={(event) => updateField('officeEndTime', event.target.value)} type="time" value={policy.officeEndTime || ''} />
              <span className="mt-1 block text-xs font-normal text-slate-500">Absence is not counted today until this time passes.</span>
            </label>
            <label className="text-sm font-medium text-slate-700">Grace period (minutes)
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" disabled={!editable} max="1440" min="0" onChange={(event) => updateField('gracePeriodMinutes', Number(event.target.value))} type="number" value={policy.gracePeriodMinutes} />
            </label>
            <label className="text-sm font-medium text-slate-700">Half-day threshold (minutes)
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" disabled={!editable} max="1440" min="1" onChange={(event) => updateField('halfDayThresholdMinutes', Number(event.target.value))} type="number" value={policy.halfDayThresholdMinutes} />
            </label>
            <label className="text-sm font-medium text-slate-700">Full-day threshold (minutes)
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" disabled={!editable} max="1440" min="1" onChange={(event) => updateField('fullDayThresholdMinutes', Number(event.target.value))} type="number" value={policy.fullDayThresholdMinutes} />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Tracking options</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><input checked={policy.lateArrivalEnabled} disabled={!editable} onChange={(event) => updateField('lateArrivalEnabled', event.target.checked)} type="checkbox" />Track late arrival</label>
            <label className="flex items-center gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"><input checked={policy.overtimeEnabled} disabled={!editable} onChange={(event) => updateField('overtimeEnabled', event.target.checked)} type="checkbox" />Track overtime after office end</label>
          </div>
          <h3 className="mt-5 text-sm font-semibold text-slate-800">Weekly off days</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {WEEKDAYS.map((day) => <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700" key={day.value}><input checked={policy.weeklyOffDays.includes(day.value)} disabled={!editable} onChange={() => toggleWeekday(day.value)} type="checkbox" />{day.label}</label>)}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Configured holidays</h2>
          <p className="mt-1 text-sm text-slate-500">Dates use the organization's local calendar.</p>
          {editable && <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
            <input aria-label="Holiday date" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" onChange={(event) => setHolidayDate(event.target.value)} type="date" value={holidayDate} />
            <input aria-label="Holiday name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" maxLength={100} onChange={(event) => setHolidayName(event.target.value)} placeholder="Holiday name (optional)" value={holidayName} />
            <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={addHoliday} type="button">Add holiday</button>
          </div>}
          <ul className="mt-4 divide-y divide-slate-100">
            {policy.holidays.map((holiday) => <li className="flex items-center justify-between py-2 text-sm" key={holiday.date}><span className="font-medium text-slate-800">{holiday.date} {holiday.name && `· ${holiday.name}`}</span>{editable && <button className="text-rose-700 hover:underline" onClick={() => updateField('holidays', policy.holidays.filter((item) => item.date !== holiday.date))} type="button">Remove</button>}</li>)}
            {!policy.holidays.length && <li className="py-2 text-sm text-slate-500">No holidays configured.</li>}
          </ul>
        </section>

        {editable && <div className="flex justify-end"><button className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50" disabled={saving} type="submit"><Save className="h-4 w-4" />{saving ? 'Saving…' : 'Save policy'}</button></div>}
      </form>
    </div>
  )
}
