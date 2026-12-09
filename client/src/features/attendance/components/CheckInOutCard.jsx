import { CheckCircle2, Clock3, LogIn, LogOut } from 'lucide-react'
import AttendanceStatusBadge from './AttendanceStatusBadge.jsx'

function formatTime(value, timeZone) {
  return value
    ? new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(value))
    : '—'
}

function formatDuration(minutes = 0) {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

export default function CheckInOutCard({ today, busy, onCheckIn, onCheckOut, error, success }) {
  const attendance = today?.attendance
  const checkedIn = Boolean(attendance?.checkIn)
  const checkedOut = Boolean(attendance?.checkOut)
  const onLeave = today?.approvedLeave
  const disabled = busy || onLeave
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">Today's attendance</p>
          <h2 className="mt-1 text-xl font-semibold text-slate-900">{today?.date || 'Loading…'}</h2>
          <p className="mt-1 text-xs text-slate-500">Organization timezone: {today?.timeZone || 'UTC'}</p>
        </div>
        {(attendance || onLeave) && <AttendanceStatusBadge status={onLeave ? 'On Leave' : attendance.status} />}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Check in</p>
          <p className="mt-2 text-lg font-semibold text-slate-900">{formatTime(attendance?.checkIn, attendance?.timeZone || today?.timeZone || 'UTC')}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Check out</p>
          <p className="mt-2 text-lg font-semibold text-slate-900">{formatTime(attendance?.checkOut, attendance?.timeZone || today?.timeZone || 'UTC')}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Working time</p>
          <p className="mt-2 text-lg font-semibold text-slate-900">{formatDuration(attendance?.workDurationMinutes)}</p>
        </div>
      </div>

      {attendance?.lateMinutes > 0 && (
        <p className="mt-4 text-sm text-amber-700">Late arrival: {attendance.lateMinutes} minutes</p>
      )}
      {error && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">{error}</p>}
      {success && <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">{success}</p>}
      {onLeave && <p className="mt-4 text-sm text-blue-700">Approved leave is recorded for today. Check-in is disabled.</p>}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled || checkedIn}
          onClick={onCheckIn}
          type="button"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          {busy && !checkedIn ? 'Saving…' : 'Check in'}
        </button>
        <button
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy || !checkedIn || checkedOut}
          onClick={onCheckOut}
          type="button"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Check out
        </button>
      </div>
      {checkedOut && <p className="mt-4 inline-flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Attendance is complete for today.</p>}
      {!checkedIn && !onLeave && <p className="mt-4 inline-flex items-center gap-2 text-xs text-slate-500"><Clock3 className="h-4 w-4" /> Check-in and check-out times are recorded by the server.</p>}
    </section>
  )
}
