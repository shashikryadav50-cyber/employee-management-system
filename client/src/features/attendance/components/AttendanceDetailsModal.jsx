import { useState } from 'react'
import AttendanceStatusBadge from './AttendanceStatusBadge.jsx'

function getLocalTime(value, timeZone) {
  if (!value) return ''
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value))
}

export default function AttendanceDetailsModal({
  attendance,
  editable = false,
  onClose,
  onSave,
}) {
  const [checkIn, setCheckIn] = useState(getLocalTime(attendance.checkIn, attendance.timeZone || 'UTC'))
  const [checkOut, setCheckOut] = useState(getLocalTime(attendance.checkOut, attendance.timeZone || 'UTC'))
  const [remarks, setRemarks] = useState(attendance.remarks || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)

  function handleSubmit(event) {
    event.preventDefault()
    setConfirming(true)
  }

  async function confirmSave() {
    setError('')
    setSaving(true)
    try {
      await onSave(attendance._id, {
        date: attendance.date,
        checkIn,
        checkOut: checkOut || null,
        remarks,
      })
    } catch (saveError) {
      setError(saveError.response?.data?.error?.message || 'Unable to save the attendance correction.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <section
        aria-labelledby="attendance-details-title"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-brand-700">Attendance record</p>
            <h2 className="mt-1 text-xl font-semibold text-slate-900" id="attendance-details-title">
              {attendance.employee?.name || 'Attendance details'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {attendance.employee?.employeeId || ''} · {attendance.date}
            </p>
          </div>
          <AttendanceStatusBadge status={attendance.status} />
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div><p className="text-xs text-slate-500">Department</p><p className="mt-1 font-medium text-slate-800">{attendance.employee?.department?.name || '—'}</p></div>
          <div><p className="text-xs text-slate-500">Source</p><p className="mt-1 font-medium text-slate-800">{attendance.source || 'System'}</p></div>
          <div><p className="text-xs text-slate-500">Working time</p><p className="mt-1 font-medium text-slate-800">{Math.floor((attendance.workDurationMinutes || 0) / 60)}h {(attendance.workDurationMinutes || 0) % 60}m</p></div>
          <div><p className="text-xs text-slate-500">Late arrival</p><p className="mt-1 font-medium text-slate-800">{attendance.lateMinutes ? `${attendance.lateMinutes} minutes` : 'No'}</p></div>
          {attendance.employee?.email && <div><p className="text-xs text-slate-500">Email</p><p className="mt-1 font-medium text-slate-800">{attendance.employee.email}</p></div>}
          {attendance.createdBy?.name && <div><p className="text-xs text-slate-500">Created by</p><p className="mt-1 font-medium text-slate-800">{attendance.createdBy.name} · {attendance.createdBy.role}</p></div>}
        </div>

        {editable && attendance._id ? (
          <form className="mt-6 space-y-4 border-t border-slate-100 pt-5" onSubmit={handleSubmit}>
            <h3 className="font-semibold text-slate-900">Correct attendance</h3>
            <div className="grid gap-4 sm:grid-cols-2">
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
              Correction remarks
              <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" maxLength={1000} onChange={(event) => setRemarks(event.target.value)} rows={3} value={remarks} />
            </label>
            {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
            {confirming ? (
              <div aria-labelledby="confirm-attendance-correction" aria-modal="true" className="rounded-xl border border-amber-200 bg-amber-50 p-4" role="alertdialog">
                <h4 className="font-semibold text-amber-900" id="confirm-attendance-correction">Confirm attendance correction?</h4>
                <p className="mt-1 text-sm text-amber-800">This change will recalculate duration and status and record you as the updater.</p>
                <div className="mt-3 flex justify-end gap-3">
                  <button className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900" disabled={saving} onClick={() => setConfirming(false)} type="button">Back</button>
                  <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={saving} onClick={confirmSave} type="button">{saving ? 'Saving…' : 'Confirm correction'}</button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-3">
                <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
                <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50" disabled={saving} type="submit">Review correction</button>
              </div>
            )}
          </form>
        ) : (
          <div className="mt-6 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
            <p>Check in: {attendance.checkIn ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: attendance.timeZone || 'UTC' }).format(new Date(attendance.checkIn)) : '—'}</p>
            <p className="mt-1">Check out: {attendance.checkOut ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: attendance.timeZone || 'UTC' }).format(new Date(attendance.checkOut)) : '—'}</p>
            {attendance.remarks && <p className="mt-3">Remarks: {attendance.remarks}</p>}
          </div>
        )}
        {!editable && (
          <div className="mt-5 flex justify-end">
            <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">Close</button>
          </div>
        )}
      </section>
    </div>
  )
}
