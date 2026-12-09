import { AlertCircle, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import AttendanceSummaryCards from '../components/AttendanceSummaryCards.jsx'
import AttendanceTable from '../components/AttendanceTable.jsx'
import CheckInOutCard from '../components/CheckInOutCard.jsx'
import {
  checkIn,
  checkOut,
  getMyAttendance,
  getMyAttendanceSummary,
  getMyAttendanceToday,
} from '../services/attendanceApi.js'

const PAGE_SIZE = 10
const CURRENT_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 7 }, (_, index) => CURRENT_YEAR - index)

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to load attendance. Check your connection and try again.'
}

export default function MyAttendancePage() {
  const [today, setToday] = useState(null)
  const [summary, setSummary] = useState(null)
  const [attendance, setAttendance] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [actionBusy, setActionBusy] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    getMyAttendanceToday()
      .then((response) => {
        if (!active) return
        const result = response.data.data
        setToday(result)
        setMonth((current) => current || result.date.slice(5, 7))
        setYear((current) => current || result.date.slice(0, 4))
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [reloadKey])

  useEffect(() => {
    if (!month || !year) return undefined
    let active = true
    Promise.all([
      getMyAttendanceSummary({ month: Number(month), year: Number(year) }),
      getMyAttendance({ month: Number(month), year: Number(year), page, limit: PAGE_SIZE }),
    ])
      .then(([summaryResponse, historyResponse]) => {
        if (!active) return
        setSummary(summaryResponse.data.data)
        setAttendance(historyResponse.data.data.attendance)
        setPagination(historyResponse.data.data.pagination)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [month, year, page, reloadKey])

  async function handleAction(action) {
    setActionBusy(true)
    setActionError('')
    setSuccess('')
    try {
      if (action === 'check-in') await checkIn()
      else await checkOut()
      setSuccess(action === 'check-in' ? 'Checked in successfully.' : 'Checked out successfully.')
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setActionError(getErrorMessage(requestError))
    } finally {
      setActionBusy(false)
    }
  }

  function changeMonth(value) {
    setMonth(value)
    setPage(1)
  }

  function changeYear(value) {
    setYear(value)
    setPage(1)
  }

  return (
    <div>
      <header className="mb-7">
        <p className="text-sm font-semibold text-brand-700">Employee workspace</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">My Attendance</h1>
        <p className="mt-2 text-sm text-slate-600">Check in and review your attendance history and working hours.</p>
      </header>

      {error && (
        <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
          <span className="inline-flex items-center gap-2"><AlertCircle className="h-4 w-4" />{error}</span>
          <button className="inline-flex items-center gap-1 font-semibold" onClick={() => setReloadKey((key) => key + 1)} type="button"><RefreshCw className="h-4 w-4" />Retry</button>
        </div>
      )}

      <div className="mb-7">
        <CheckInOutCard
          busy={actionBusy || !today}
          error={actionError}
          onCheckIn={() => handleAction('check-in')}
          onCheckOut={() => handleAction('check-out')}
          success={success}
          today={today}
        />
      </div>

      {summary && <div className="mb-8"><AttendanceSummaryCards summary={summary} /></div>}

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Attendance history</h2>
            <p className="mt-1 text-sm text-slate-500">Monthly view uses your organization's calendar and timezone.</p>
          </div>
          <div className="flex gap-2">
            <label className="text-xs font-medium text-slate-600">
              Month
              <select className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" onChange={(event) => changeMonth(event.target.value)} value={month}>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index + 1} value={String(index + 1).padStart(2, '0')}>
                    {new Intl.DateTimeFormat(undefined, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, index, 1)))}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">
              Year
              <select className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" onChange={(event) => changeYear(event.target.value)} value={year}>
                {YEARS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </div>
        </div>
        {loading && !attendance.length ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500" role="status">Loading attendance…</div>
        ) : (
          <AttendanceTable attendance={attendance} timeZone={today?.timeZone || 'UTC'} />
        )}
        {pagination.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
            <span>{pagination.total} records · Page {pagination.page} of {pagination.totalPages}</span>
            <div className="flex gap-2">
              <button className="rounded-lg border border-slate-300 p-2 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button" aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
              <button className="rounded-lg border border-slate-300 p-2 disabled:opacity-40" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)} type="button" aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
