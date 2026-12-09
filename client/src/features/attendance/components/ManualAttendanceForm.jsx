import { useEffect, useState } from 'react'
import { getAttendanceEmployees } from '../services/attendanceApi.js'

function getToday(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

async function loadEmployees() {
  const employees = []
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    const response = await getAttendanceEmployees({ page, limit: 100 })
    employees.push(...response.data.data.employees)
    totalPages = response.data.data.pagination.totalPages
    page += 1
  }
  return employees
}

export default function ManualAttendanceForm({ timeZone = 'UTC', onClose, onSave }) {
  const [employees, setEmployees] = useState([])
  const [employeeId, setEmployeeId] = useState('')
  const [date, setDate] = useState(getToday(timeZone))
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [remarks, setRemarks] = useState('')
  const [loadingEmployees, setLoadingEmployees] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    let active = true
    loadEmployees()
      .then((results) => {
        if (active) {
          setEmployees(results)
          setEmployeeId(results[0]?._id || '')
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.error?.message || 'Unable to load employees.')
      })
      .finally(() => {
        if (active) setLoadingEmployees(false)
      })
    return () => { active = false }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setConfirming(true)
  }

  async function confirmSave() {
    setError('')
    setSaving(true)
    try {
      await onSave({
        employeeId,
        date,
        checkIn,
        checkOut: checkOut || null,
        remarks,
      })
    } catch (saveError) {
      setError(saveError.response?.data?.error?.message || 'Unable to create the attendance record.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <section aria-labelledby="manual-attendance-title" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl" role="dialog">
        <h2 className="text-xl font-semibold text-slate-900" id="manual-attendance-title">Record attendance manually</h2>
        <p className="mt-1 text-sm text-slate-500">Times are interpreted in {timeZone}. Work duration and status are calculated by the server.</p>
        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-slate-700">
            Employee
            <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" disabled={loadingEmployees || !employees.length} onChange={(event) => setEmployeeId(event.target.value)} required value={employeeId}>
              {employees.map((employee) => (
                <option key={employee._id} value={employee._id}>{employee.name} · {employee.employeeId}</option>
              ))}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm font-medium text-slate-700">
              Date
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" onChange={(event) => setDate(event.target.value)} required type="date" value={date} />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Check-in
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" onChange={(event) => setCheckIn(event.target.value)} required type="time" value={checkIn} />
            </label>
            <label className="text-sm font-medium text-slate-700">
              Check-out
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" onChange={(event) => setCheckOut(event.target.value)} type="time" value={checkOut} />
            </label>
          </div>
          <label className="block text-sm font-medium text-slate-700">
            Remarks
            <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" maxLength={1000} onChange={(event) => setRemarks(event.target.value)} rows={3} value={remarks} />
          </label>
          {loadingEmployees && <p className="text-sm text-slate-500">Loading employees…</p>}
          {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
          {confirming ? (
            <div aria-labelledby="confirm-manual-attendance" aria-modal="true" className="rounded-xl border border-amber-200 bg-amber-50 p-4" role="alertdialog">
              <h3 className="font-semibold text-amber-900" id="confirm-manual-attendance">Confirm this attendance record?</h3>
              <p className="mt-1 text-sm text-amber-800">The server will calculate attendance status and duration from the supplied local times.</p>
              <div className="mt-3 flex justify-end gap-3">
                <button className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900" disabled={saving} onClick={() => setConfirming(false)} type="button">Back</button>
                <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saving} onClick={confirmSave} type="button">{saving ? 'Saving…' : 'Confirm attendance'}</button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end gap-3">
              <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
              <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50" disabled={saving || loadingEmployees || !employees.length} type="submit">Review record</button>
            </div>
          )}
        </form>
      </section>
    </div>
  )
}
