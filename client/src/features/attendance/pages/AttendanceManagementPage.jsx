import {
  AlertCircle,
  CalendarCheck2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import AttendanceDetailsModal from '../components/AttendanceDetailsModal.jsx'
import AttendanceTable from '../components/AttendanceTable.jsx'
import ManualAttendanceForm from '../components/ManualAttendanceForm.jsx'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import useAuth from '../../../shared/hooks/useAuth.js'
import {
  createManualAttendance,
  getAttendance,
  getAttendanceDetails,
  getAttendanceEmployees,
  getAttendancePolicy,
  getAttendanceStats,
  updateAttendance,
} from '../services/attendanceApi.js'

const PAGE_SIZE = 10
const STATUSES = ['', 'Present', 'Half Day', 'Absent', 'On Leave', 'Holiday']

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to load attendance. Check your connection and try again.'
}

function localDate(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

async function loadAllAttendanceEmployees() {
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

function toCsvCell(value) {
  const text = value === null || value === undefined ? '' : String(value)
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}

export default function AttendanceManagementPage() {
  const { user } = useAuth()
  const [attendance, setAttendance] = useState([])
  const [stats, setStats] = useState(null)
  const [policy, setPolicy] = useState(null)
  const [departments, setDepartments] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [date, setDate] = useState('')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedAttendance, setSelectedAttendance] = useState(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [statsDate, setStatsDate] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getAttendancePolicy(), loadAllAttendanceEmployees()])
      .then(([policyResponse, employees]) => {
        if (!active) return
        const result = policyResponse.data.data
        setPolicy(result)
        const today = localDate(result.organizationTimeZone)
        setDate((current) => current || today)
        setStatsDate((current) => current || today)
        setDepartments([...new Map(employees.map((employee) => [
          employee.department?._id,
          employee.department,
        ]).filter(([id]) => id)).values()])
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
    return () => { active = false }
  }, [reloadKey])

  useEffect(() => {
    if (!date || !statsDate) return undefined
    let active = true
    Promise.all([
      getAttendance({
        date,
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        department: department || undefined,
        status: status || undefined,
      }),
      getAttendanceStats({ date: statsDate }),
    ])
      .then(([attendanceResponse, statsResponse]) => {
        if (!active) return
        setAttendance(attendanceResponse.data.data.attendance)
        setPagination(attendanceResponse.data.data.pagination)
        setStats(statsResponse.data.data)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [date, statsDate, page, search, department, status, reloadKey])

  const statCards = useMemo(() => stats ? [
    { label: 'Present', value: stats.present, description: 'Full-day attendance for selected date', icon: UserCheck, tone: 'green' },
    { label: 'Absent', value: stats.absent, description: stats.workdayClosed ? 'No attendance on a completed workday' : 'Absence is not counted before workday end', icon: Users, tone: 'amber' },
    { label: 'On leave', value: stats.onLeave, description: 'Approved leave for selected date', icon: CalendarCheck2, tone: 'blue' },
    { label: 'Late arrivals', value: stats.lateArrivals, description: 'Beyond configured grace period', icon: Clock3, tone: 'amber' },
    { label: 'Active employees', value: stats.totalActiveEmployees, description: 'Eligible current employee profiles', icon: Users, tone: 'blue' },
  ] : [], [stats])

  async function handleCorrect(id, payload) {
    await updateAttendance(id, payload)
    setSelectedAttendance(null)
    setSuccess('Attendance correction saved.')
    setReloadKey((key) => key + 1)
  }

  async function handleManualSave(payload) {
    await createManualAttendance(payload)
    setManualOpen(false)
    setSuccess('Attendance recorded successfully.')
    setReloadKey((key) => key + 1)
  }

  async function showDetails(record) {
    if (!record._id) {
      setSelectedAttendance(record)
      return
    }
    try {
      const response = await getAttendanceDetails(record._id)
      setSelectedAttendance(response.data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  async function correctRecord(record) {
    try {
      const response = await getAttendanceDetails(record._id)
      setSelectedAttendance(response.data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  function exportRows() {
    const headings = ['Date', 'Employee ID', 'Employee Name', 'Department', 'Check In', 'Check Out', 'Working Minutes', 'Late Minutes', 'Status', 'Source', 'Remarks']
    const rows = attendance.map((record) => [
      record.date,
      record.employee?.employeeId,
      record.employee?.name,
      record.employee?.department?.name,
      record.checkIn,
      record.checkOut,
      record.workDurationMinutes,
      record.lateMinutes,
      record.status,
      record.source,
      record.remarks,
    ])
    const csv = [headings, ...rows].map((row) => row.map(toCsvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `attendance-${date}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-700">{user?.role} workspace</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Attendance Management</h1>
          <p className="mt-2 text-sm text-slate-600">Monitor daily attendance, approved leave, and attendance corrections.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={exportRows} type="button"><Download className="h-4 w-4" />Export current page</button>
          <button className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700" onClick={() => setManualOpen(true)} type="button"><Plus className="h-4 w-4" />Record attendance</button>
        </div>
      </header>

      {error && <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert"><AlertCircle className="h-4 w-4" />{error}<button className="ml-auto font-semibold" onClick={() => setReloadKey((key) => key + 1)} type="button"><RefreshCw className="h-4 w-4" /></button></div>}
      {success && <p className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{success}</p>}

      {statCards.length > 0 && <section aria-label="Attendance statistics" className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{statCards.map((card) => <DashboardStatCard key={card.label} {...card} />)}</section>}

      <section>
        <div className="mb-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-2 xl:grid-cols-5">
          <label className="text-xs font-medium text-slate-600">Attendance date<input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" onChange={(event) => { setLoading(true); setDate(event.target.value); setStatsDate(event.target.value); setPage(1) }} type="date" value={date} /></label>
          <label className="text-xs font-medium text-slate-600">Search employee<div className="relative mt-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm" onChange={(event) => { setLoading(true); setSearch(event.target.value); setPage(1) }} placeholder="Name, email or ID" value={search} /></div></label>
          <label className="text-xs font-medium text-slate-600">Department<select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" onChange={(event) => { setLoading(true); setDepartment(event.target.value); setPage(1) }} value={department}><option value="">All departments</option>{departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
          <label className="text-xs font-medium text-slate-600">Status<select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" onChange={(event) => { setLoading(true); setStatus(event.target.value); setPage(1) }} value={status}>{STATUSES.map((value) => <option key={value || 'all'} value={value}>{value || 'All statuses'}</option>)}</select></label>
          <div className="flex items-end"><button className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => { setLoading(true); setReloadKey((key) => key + 1) }} type="button"><RefreshCw className="h-4 w-4" />Refresh</button></div>
        </div>
        {loading && !attendance.length ? <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500" role="status">Loading attendance records…</div> : (
          <AttendanceTable attendance={attendance} onEdit={correctRecord} onSelect={showDetails} showEmployee timeZone={policy?.organizationTimeZone || 'UTC'} />
        )}
        <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
          <span>{pagination.total} records · Page {pagination.page} of {Math.max(1, pagination.totalPages)}</span>
          <div className="flex gap-2">
            <button aria-label="Previous page" className="rounded-lg border border-slate-300 p-2 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button"><ChevronLeft className="h-4 w-4" /></button>
            <button aria-label="Next page" className="rounded-lg border border-slate-300 p-2 disabled:opacity-40" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)} type="button"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </section>

      {selectedAttendance && (
        <AttendanceDetailsModal
          attendance={selectedAttendance}
          editable={Boolean(selectedAttendance._id)}
          onClose={() => setSelectedAttendance(null)}
          onSave={handleCorrect}
        />
      )}
      {manualOpen && (
        <ManualAttendanceForm
          onClose={() => setManualOpen(false)}
          onSave={handleManualSave}
          timeZone={policy?.organizationTimeZone || 'UTC'}
        />
      )}
    </div>
  )
}
