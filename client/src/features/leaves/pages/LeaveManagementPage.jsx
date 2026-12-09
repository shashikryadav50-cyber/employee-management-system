import {
  AlertCircle,
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  LoaderCircle,
  Search,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import LeaveDetailsModal from '../components/LeaveDetailsModal.jsx'
import LeaveStatusBadge from '../components/LeaveStatusBadge.jsx'
import { loadDepartments } from '../../departments/services/departmentApi.js'
import {
  getLeaveApplications,
  getLeaveDetails,
  getLeavePolicy,
  getLeaveStatistics,
  reviewLeaveApplication,
  updateLeavePolicy,
} from '../services/leaveApi.js'
import useAuth from '../../../shared/hooks/useAuth.js'

const PAGE_SIZE = 10
const LEAVE_TYPES = ['Annual', 'Sick', 'Casual', 'Unpaid']

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to complete the leave request. Check your connection and try again.'
}

function formatDate(value) {
  return value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))
    : '—'
}

export default function LeaveManagementPage() {
  const { user } = useAuth()
  const location = useLocation()
  const [leaves, setLeaves] = useState([])
  const [statistics, setStatistics] = useState(null)
  const [departments, setDepartments] = useState([])
  const [policy, setPolicy] = useState(null)
  const [allocations, setAllocations] = useState({ annual: '0', sick: '0', casual: '0' })
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [leaveType, setLeaveType] = useState('')
  const [department, setDepartment] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statisticsError, setStatisticsError] = useState('')
  const [policyError, setPolicyError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedLeave, setSelectedLeave] = useState(null)
  const [reviewTarget, setReviewTarget] = useState(null)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [savingPolicy, setSavingPolicy] = useState(false)
  const [successMessage, setSuccessMessage] = useState(location.state?.notice || '')

  useEffect(() => {
    let active = true
    getLeaveApplications({
      page,
      limit: PAGE_SIZE,
      search: search || undefined,
      status: status || undefined,
      leaveType: leaveType || undefined,
      department: department || undefined,
      from: from || undefined,
      to: to || undefined,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    })
      .then((response) => {
        if (!active) return
        setLeaves(response.data.data.leaves)
        setPagination(response.data.data.pagination)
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
  }, [page, search, status, leaveType, department, from, to, reloadKey])

  useEffect(() => {
    let active = true
    getLeaveStatistics()
      .then((response) => {
        if (!active) return
        setStatistics(response.data.data)
        setStatisticsError('')
      })
      .catch((requestError) => {
        if (active) setStatisticsError(getErrorMessage(requestError))
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  useEffect(() => {
    let active = true
    Promise.all([getLeavePolicy(), loadDepartments()])
      .then(([policyResponse, departmentResults]) => {
        if (!active) return
        setPolicy(policyResponse.data.data.policy)
        setAllocations({
          annual: String(policyResponse.data.data.policy.allocations.annual),
          sick: String(policyResponse.data.data.policy.allocations.sick),
          casual: String(policyResponse.data.data.policy.allocations.casual),
        })
        setDepartments(departmentResults)
        setPolicyError('')
      })
      .catch((requestError) => {
        if (active) setPolicyError(getErrorMessage(requestError))
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  function reload() {
    setReloadKey((key) => key + 1)
    setLoading(true)
  }

  async function handleView(leave) {
    setReviewError('')
    try {
      const response = await getLeaveDetails(leave._id)
      setSelectedLeave(response.data.data.leave)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  function openReview(leave, decision) {
    setReviewTarget({ leave, decision })
    setReviewComment('')
    setReviewError('')
  }

  async function confirmReview(event) {
    event.preventDefault()
    if (!reviewTarget) return
    setReviewing(true)
    setReviewError('')
    try {
      await reviewLeaveApplication(reviewTarget.leave._id, {
        status: reviewTarget.decision,
        reviewComment,
      })
      setReviewTarget(null)
      setSelectedLeave(null)
      setSuccessMessage(`Leave application ${reviewTarget.decision.toLowerCase()}.`)
      reload()
    } catch (requestError) {
      setReviewError(getErrorMessage(requestError))
      reload()
    } finally {
      setReviewing(false)
    }
  }

  async function savePolicy(event) {
    event.preventDefault()
    setPolicyError('')
    const values = Object.fromEntries(
      Object.entries(allocations).map(([field, value]) => [field, Number(value)]),
    )
    if (Object.values(values).some((value) => !Number.isInteger(value) || value < 0 || value > 366)) {
      setPolicyError('Each allocation must be a whole number from 0 to 366.')
      return
    }
    setSavingPolicy(true)
    try {
      const response = await updateLeavePolicy({ allocations: values })
      setPolicy(response.data.data.policy)
      setSuccessMessage('Leave policy updated.')
      setPolicyError('')
      reload()
    } catch (requestError) {
      setPolicyError(getErrorMessage(requestError))
    } finally {
      setSavingPolicy(false)
    }
  }

  function setFilter(setter, value) {
    setLoading(true)
    setter(value)
    setPage(1)
  }

  const totalPages = Math.max(1, pagination.totalPages)
  const isAdmin = user?.role === 'Admin'

  return (
    <div>
      <div className="mb-7">
        <p className="text-sm font-semibold text-brand-700">People operations</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Leave Management</h1>
        <p className="mt-2 text-sm text-slate-600">Review employee leave applications and view current leave policy.</p>
      </div>

      {successMessage && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {successMessage}
          <button
            aria-label="Dismiss message"
            className="ml-3 font-semibold text-emerald-900"
            onClick={() => setSuccessMessage('')}
            type="button"
          >
            ×
          </button>
        </div>
      )}

      {statistics ? (
        <section aria-label="Leave statistics" className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <DashboardStatCard description="All applications" icon={CalendarDays} label="Total" tone="blue" value={statistics.total} />
          <DashboardStatCard description="Waiting for review" icon={CalendarDays} label="Pending" tone="amber" value={statistics.pending} />
          <DashboardStatCard description="Approved applications" icon={CheckCircle2} label="Approved" tone="green" value={statistics.approved} />
          <DashboardStatCard description="Rejected applications" icon={XCircle} label="Rejected" tone="amber" value={statistics.rejected} />
          <DashboardStatCard description="Cancelled by employees" icon={Ban} label="Cancelled" tone="amber" value={statistics.cancelled} />
          <DashboardStatCard description="Submitted this month" icon={CalendarDays} label="Current month" tone="blue" value={statistics.currentMonth} />
        </section>
      ) : statisticsError ? (
        <p className="mb-7 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          Leave statistics unavailable: {statisticsError}
        </p>
      ) : (
        <div className="mb-7 flex min-h-32 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600" role="status">
          <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
          Loading leave statistics…
        </div>
      )}

      <section className="mb-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold text-slate-900">Leave policy</h2>
            <p className="mt-1 text-sm text-slate-500">
              Calendar-year allocations. Pending and rejected requests do not use leave balance.
            </p>
          </div>
          {policy?.yearCycle && (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              Calendar year · Jan–Dec
            </span>
          )}
        </div>
        {policyError && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {policyError}
          </p>
        )}
        {policy && (
          isAdmin ? (
            <form className="mt-5 grid gap-4 sm:grid-cols-4 sm:items-end" onSubmit={savePolicy}>
              {[
                ['annual', 'Annual leave'],
                ['sick', 'Sick leave'],
                ['casual', 'Casual leave'],
              ].map(([field, label]) => (
                <label className="block text-sm font-medium text-slate-700" htmlFor={`policy-${field}`} key={field}>
                  {label} (days/year)
                  <input
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                    id={`policy-${field}`}
                    max={366}
                    min={0}
                    onChange={(event) => setAllocations((current) => ({ ...current, [field]: event.target.value }))}
                    required
                    type="number"
                    value={allocations[field]}
                  />
                </label>
              ))}
              <button
                className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                disabled={savingPolicy}
                type="submit"
              >
                {savingPolicy ? 'Saving…' : 'Save policy'}
              </button>
            </form>
          ) : (
            <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-slate-500">Annual</dt><dd className="mt-1 font-semibold text-slate-900">{policy.allocations.annual} days</dd></div>
              <div><dt className="text-slate-500">Sick</dt><dd className="mt-1 font-semibold text-slate-900">{policy.allocations.sick} days</dd></div>
              <div><dt className="text-slate-500">Casual</dt><dd className="mt-1 font-semibold text-slate-900">{policy.allocations.casual} days</dd></div>
            </dl>
          )
        )}
        <p className="mt-4 text-xs leading-5 text-slate-500">
          Initial allocations are zero until Admin configures company policy. Unpaid leave is not deducted from these balances.
        </p>
      </section>

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:px-5">
          <label className="relative block">
            <span className="sr-only">Search employees</span>
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              onChange={(event) => setFilter(setSearch, event.target.value)}
              placeholder="Search employee or ID…"
              type="search"
              value={search}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>Status</span>
            <select className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" onChange={(event) => setFilter(setStatus, event.target.value)} value={status}>
              <option value="">All statuses</option>
              {['Pending', 'Approved', 'Rejected', 'Cancelled'].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>Type</span>
            <select className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" onChange={(event) => setFilter(setLeaveType, event.target.value)} value={leaveType}>
              <option value="">All types</option>
              {LEAVE_TYPES.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>Department</span>
            <select className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" onChange={(event) => setFilter(setDepartment, event.target.value)} value={department}>
              <option value="">All departments</option>
              {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>From</span>
            <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm" onChange={(event) => setFilter(setFrom, event.target.value)} type="date" value={from} />
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>To</span>
            <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm" onChange={(event) => setFilter(setTo, event.target.value)} type="date" value={to} />
          </label>
        </div>

        {loading ? (
          <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-600" role="status">
            <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
            Loading leave applications…
          </div>
        ) : leaves.length === 0 ? (
          <div className="flex min-h-48 flex-col items-center justify-center px-6 text-center">
            <CalendarDays className="h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-3 font-medium text-slate-800">No leave applications found</p>
            <p className="mt-1 text-sm text-slate-500">Try changing or clearing the filters.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[1080px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Employee</th>
                    <th className="px-5 py-3 font-semibold">Department</th>
                    <th className="px-5 py-3 font-semibold">Type</th>
                    <th className="px-5 py-3 font-semibold">Leave dates</th>
                    <th className="px-5 py-3 font-semibold">Days</th>
                    <th className="px-5 py-3 font-semibold">Applied</th>
                    <th className="px-5 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaves.map((leave) => (
                    <tr
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                      key={leave._id}
                      onClick={() => handleView(leave)}
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-900">{leave.employee?.user?.name || 'Unknown employee'}</p>
                        <p className="mt-1 text-xs text-slate-500">{leave.employee?.employeeId || '—'}</p>
                      </td>
                      <td className="px-5 py-4 text-slate-600">{leave.employee?.department?.name || '—'}</td>
                      <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-800">{leave.leaveType}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatDate(leave.startDate)} – {formatDate(leave.endDate)}</td>
                      <td className="px-5 py-4 text-slate-600">{leave.totalDays}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatDate(leave.createdAt)}</td>
                      <td className="px-5 py-4"><LeaveStatusBadge status={leave.status} /></td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <button aria-label={`View ${leave.employee?.user?.name || 'employee'} leave details`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-brand-700" onClick={(event) => { event.stopPropagation(); handleView(leave) }} type="button">
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </button>
                          {leave.status === 'Pending' && (
                            <>
                              <button aria-label="Approve leave" className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50" onClick={(event) => { event.stopPropagation(); openReview(leave, 'Approved') }} type="button">
                                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button aria-label="Reject leave" className="rounded-lg p-2 text-red-700 hover:bg-red-50" onClick={(event) => { event.stopPropagation(); openReview(leave, 'Rejected') }} type="button">
                                <XCircle className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
              <p className="text-sm text-slate-500">{pagination.total} applications · Page {page} of {totalPages}</p>
              <div className="flex gap-2">
                <button aria-label="Previous page" className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40" disabled={page <= 1} onClick={() => { setLoading(true); setPage((current) => Math.max(1, current - 1)) }} type="button">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button aria-label="Next page" className="rounded-lg border border-slate-200 p-2 text-slate-600 disabled:opacity-40" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((current) => Math.min(totalPages, current + 1)) }} type="button">
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {reviewTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
          <form aria-labelledby="review-leave-title" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl" onSubmit={confirmReview} role="dialog">
            <h2 className="text-lg font-semibold text-slate-900" id="review-leave-title">
              {reviewTarget.decision} leave application?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {reviewTarget.leave.employee?.user?.name} · {reviewTarget.leave.leaveType} · {reviewTarget.leave.totalDays} days
            </p>
            {reviewError && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{reviewError}</p>}
            <label className="mt-5 block text-sm font-medium text-slate-700" htmlFor="leave-review-comment">
              Review comment <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <textarea
              className="mt-2 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              id="leave-review-comment"
              maxLength={1000}
              onChange={(event) => setReviewComment(event.target.value)}
              value={reviewComment}
            />
            <div className="mt-6 flex justify-end gap-3">
              <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" disabled={reviewing} onClick={() => setReviewTarget(null)} type="button">
                Cancel
              </button>
              <button className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 ${reviewTarget.decision === 'Approved' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'}`} disabled={reviewing} type="submit">
                {reviewing ? 'Saving…' : `Confirm ${reviewTarget.decision.toLowerCase()}`}
              </button>
            </div>
          </form>
        </div>
      )}
      <LeaveDetailsModal
        leave={selectedLeave}
        onClose={() => setSelectedLeave(null)}
        onReview={openReview}
      />
    </div>
  )
}
