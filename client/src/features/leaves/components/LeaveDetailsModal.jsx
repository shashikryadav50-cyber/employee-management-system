import { X } from 'lucide-react'
import LeaveStatusBadge from './LeaveStatusBadge.jsx'

function ReviewActions({ onReview, leave }) {
  if (!onReview || leave.status !== 'Pending') return null

  return (
    <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
      <button
        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
        onClick={() => onReview(leave, 'Rejected')}
        type="button"
      >
        Reject
      </button>
      <button
        className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        onClick={() => onReview(leave, 'Approved')}
        type="button"
      >
        Approve
      </button>
    </div>
  )
}

function formatDate(value) {
  return value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))
    : '—'
}

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-sm text-slate-800">{children || '—'}</dd>
    </div>
  )
}

export default function LeaveDetailsModal({ leave, onClose, onReview }) {
  if (!leave) return null
  const employee = leave.employee

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section
        aria-labelledby="leave-details-title"
        aria-modal="true"
        className="my-auto w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900" id="leave-details-title">Leave application</h2>
            <p className="mt-1 text-sm text-slate-500">{leave.leaveType} leave · {leave.totalDays} calendar days</p>
          </div>
          <button
            aria-label="Close leave details"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            onClick={onClose}
            type="button"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <dl className="mt-6 grid gap-5 sm:grid-cols-2">
          {employee && (
            <>
              <Detail label="Employee">{employee.user?.name}</Detail>
              <Detail label="Employee ID">{employee.employeeId}</Detail>
              <Detail label="Department">{employee.department?.name}</Detail>
            </>
          )}
          <Detail label="Status"><LeaveStatusBadge status={leave.status} /></Detail>
          <Detail label="Start date">{formatDate(leave.startDate)}</Detail>
          <Detail label="End date">{formatDate(leave.endDate)}</Detail>
          <Detail label="Total days">{leave.totalDays}</Detail>
          <Detail label="Application date">{formatDate(leave.createdAt)}</Detail>
        </dl>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <h3 className="text-sm font-semibold text-slate-800">Reason</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{leave.reason}</p>
        </div>
        {leave.reviewComment && (
          <div className="mt-5 border-t border-slate-100 pt-5">
            <h3 className="text-sm font-semibold text-slate-800">Review comment</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{leave.reviewComment}</p>
            <p className="mt-2 text-xs text-slate-500">
              Reviewed by {leave.reviewedBy?.name || 'reviewer'} on {formatDate(leave.reviewedAt)}
            </p>
          </div>
        )}
        <ReviewActions leave={leave} onReview={onReview} />
      </section>
    </div>
  )
}
