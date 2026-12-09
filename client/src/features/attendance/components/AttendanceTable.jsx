import { Eye } from 'lucide-react'
import AttendanceStatusBadge from './AttendanceStatusBadge.jsx'

function formatTime(value, timeZone) {
  return value
    ? new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(value))
    : '—'
}

function formatDuration(minutes = 0) {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

export default function AttendanceTable({
  attendance,
  timeZone = 'UTC',
  showEmployee = false,
  onSelect,
  onEdit,
}) {
  if (!attendance.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        <h2 className="font-semibold text-slate-900">No attendance records</h2>
        <p className="mt-2 text-sm text-slate-500">Try changing the filters or select another date.</p>
      </div>
    )
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Date</th>
            {showEmployee && <th className="px-4 py-3">Employee</th>}
            <th className="px-4 py-3">Check in</th>
            <th className="px-4 py-3">Check out</th>
            <th className="px-4 py-3">Working time</th>
            <th className="px-4 py-3">Late by</th>
            <th className="px-4 py-3">Status</th>
            {onSelect && <th className="px-4 py-3 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {attendance.map((record, index) => (
            <tr className="hover:bg-slate-50" key={record._id || `${record.employee?._id}-${record.date}-${index}`}>
              <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{record.date}</td>
              {showEmployee && (
                <td className="min-w-52 px-4 py-3">
                  <p className="font-medium text-slate-900">{record.employee?.name || '—'}</p>
                  <p className="text-xs text-slate-500">{record.employee?.employeeId || ''} · {record.employee?.department?.name || 'No department'}</p>
                </td>
              )}
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(record.checkIn, record.timeZone || timeZone)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatTime(record.checkOut, record.timeZone || timeZone)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDuration(record.workDurationMinutes)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{record.lateMinutes ? `${record.lateMinutes} min` : '—'}</td>
              <td className="whitespace-nowrap px-4 py-3"><AttendanceStatusBadge status={record.status} /></td>
              {onSelect && (
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <button
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-medium text-brand-700 hover:bg-brand-50"
                    onClick={() => (record._id && onEdit ? onEdit(record) : onSelect(record))}
                    type="button"
                  >
                    {record._id && onEdit ? 'Correct' : 'Details'}
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
