const STATUS_STYLES = {
  Present: 'bg-emerald-50 text-emerald-700',
  Absent: 'bg-rose-50 text-rose-700',
  'Half Day': 'bg-amber-50 text-amber-800',
  'On Leave': 'bg-blue-50 text-blue-700',
  Holiday: 'bg-violet-50 text-violet-700',
}

export default function AttendanceStatusBadge({ status }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_STYLES[status] || 'bg-slate-100 text-slate-700'}`}>
      {status || 'Unknown'}
    </span>
  )
}
