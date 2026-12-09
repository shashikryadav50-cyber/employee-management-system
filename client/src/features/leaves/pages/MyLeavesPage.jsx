import {
  AlertCircle,
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  LoaderCircle,
  Plus,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import LeaveBalanceCards from '../components/LeaveBalanceCards.jsx'
import LeaveDetailsModal from '../components/LeaveDetailsModal.jsx'
import LeaveStatusBadge from '../components/LeaveStatusBadge.jsx'
import {
  cancelLeaveApplication,
  getLeaveDetails,
  getMyLeaveBalance,
  getMyLeaves,
} from '../services/leaveApi.js'

const PAGE_SIZE = 10

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to load your leave information. Check your connection and try again.'
}

function formatDate(value) {
  return value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))
    : '—'
}

export default function MyLeavesPage() {
  const location = useLocation()
  const [leaves, setLeaves] = useState([])
  const [summary, setSummary] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 })
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [balance, setBalance] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedLeave, setSelectedLeave] = useState(null)
  const [leaveToCancel, setLeaveToCancel] = useState(null)
  const [cancelError, setCancelError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [successMessage, setSuccessMessage] = useState(location.state?.notice || '')

  useEffect(() => {
    let active = true
    Promise.all([
      getMyLeaves({ page, limit: PAGE_SIZE }),
      getMyLeaveBalance(),
    ])
      .then(([leaveResponse, balanceResponse]) => {
        if (!active) return
        setLeaves(leaveResponse.data.data.leaves)
        setSummary(leaveResponse.data.data.summary)
        setPagination(leaveResponse.data.data.pagination)
        setBalance(balanceResponse.data.data.balance)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [page, reloadKey])

  async function handleView(leave) {
    setCancelError('')
    try {
      const response = await getLeaveDetails(leave._id)
      setSelectedLeave(response.data.data.leave)
    } catch (requestError) {
      setCancelError(getErrorMessage(requestError))
    }
  }

  async function handleCancel() {
    if (!leaveToCancel) return
    setCancelling(true)
    setCancelError('')
    try {
      await cancelLeaveApplication(leaveToCancel._id)
      setLeaveToCancel(null)
      setSuccessMessage('Leave request cancelled.')
      setLoading(true)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setCancelError(getErrorMessage(requestError))
    } finally {
      setCancelling(false)
    }
  }

  const totalPages = Math.max(1, pagination.totalPages)

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-700">Employee workspace</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">My Leaves</h1>
          <p className="mt-2 text-sm text-slate-600">View your leave balance, requests, and application history.</p>
        </div>
        <Link
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          to="/leaves/apply"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Apply for leave
        </Link>
      </div>

      {successMessage && (
        <p className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {successMessage}
        </p>
      )}
      {cancelError && (
        <p className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {cancelError}
        </p>
      )}

      {balance && <LeaveBalanceCards balance={balance} />}

      <section aria-label="Leave application summary" className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard description="All your applications" icon={CalendarDays} label="Total" tone="blue" value={summary.total} />
        <DashboardStatCard description="Waiting for review" icon={CalendarDays} label="Pending" tone="amber" value={summary.pending} />
        <DashboardStatCard description="Approved applications" icon={CheckCircle2} label="Approved" tone="green" value={summary.approved} />
        <DashboardStatCard description="Not approved" icon={XCircle} label="Rejected" tone="amber" value={summary.rejected} />
      </section>

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-red-900">Leave information unavailable</p>
            <p className="mt-1 text-sm text-red-800">{error}</p>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold text-slate-900">Leave history</h2>
          <p className="mt-1 text-sm text-slate-500">{pagination.total} total applications</p>
        </div>
        {loading ? (
          <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-600" role="status">
            <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
            Loading your leave applications…
          </div>
        ) : leaves.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center px-6 text-center">
            <CalendarDays className="h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-3 font-medium text-slate-800">No leave applications yet</p>
            <p className="mt-1 text-sm text-slate-500">Submit a request to see it here.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[760px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Applied</th>
                    <th className="px-5 py-3 font-semibold">Type</th>
                    <th className="px-5 py-3 font-semibold">Dates</th>
                    <th className="px-5 py-3 font-semibold">Days</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaves.map((leave) => (
                    <tr key={leave._id}>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatDate(leave.createdAt)}</td>
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-900">{leave.leaveType}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {formatDate(leave.startDate)} – {formatDate(leave.endDate)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">{leave.totalDays}</td>
                      <td className="px-5 py-4"><LeaveStatusBadge status={leave.status} /></td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            aria-label={`View ${leave.leaveType} leave details`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-brand-700"
                            onClick={() => handleView(leave)}
                            type="button"
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </button>
                          {leave.status === 'Pending' && (
                            <button
                              aria-label={`Cancel ${leave.leaveType} leave request`}
                              className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              onClick={() => {
                                setLeaveToCancel(leave)
                                setCancelError('')
                              }}
                              type="button"
                            >
                              <Ban className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
              <p className="text-sm text-slate-500">Page {page} of {totalPages}</p>
              <div className="flex gap-2">
                <button
                  aria-label="Previous page"
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true)
                    setPage((current) => Math.max(1, current - 1))
                  }}
                  type="button"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  aria-label="Next page"
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setLoading(true)
                    setPage((current) => Math.min(totalPages, current + 1))
                  }}
                  type="button"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {leaveToCancel && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4">
          <section aria-labelledby="cancel-leave-title" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" role="dialog">
            <h2 className="text-lg font-semibold text-slate-900" id="cancel-leave-title">Cancel leave request?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This cancels your Pending {leaveToCancel.leaveType.toLowerCase()} leave application. This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                disabled={cancelling}
                onClick={() => setLeaveToCancel(null)}
                type="button"
              >
                Keep request
              </button>
              <button
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                disabled={cancelling}
                onClick={handleCancel}
                type="button"
              >
                {cancelling ? 'Cancelling…' : 'Cancel request'}
              </button>
            </div>
          </section>
        </div>
      )}
      <LeaveDetailsModal leave={selectedLeave} onClose={() => setSelectedLeave(null)} />
    </div>
  )
}
