import { AlertCircle, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  getAttendanceEmployees,
  getAttendancePolicy,
  getMonthlyAttendanceReport,
} from '../services/attendanceApi.js'

const PAGE_SIZE = 25
const CURRENT_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 7 }, (_, index) => CURRENT_YEAR + 1 - index)

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to load attendance report.'
}

function csvCell(value) {
  const text = String(value ?? '')
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}

function formatHours(hours) {
  return `${Number(hours || 0).toFixed(2)} h`
}

export default function AttendanceReportsPage() {
  const [report, setReport] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [departments, setDepartments] = useState([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getAttendancePolicy()
      .then((response) => {
        if (!active) return
        const timeZone = response.data.data.organizationTimeZone
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone,
          year: 'numeric',
          month: '2-digit',
        }).formatToParts(new Date())
        const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
        setMonth(String(Number(values.month)))
        setYear(values.year)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
    async function loadDepartments() {
      try {
        const employees = []
        let currentPage = 1
        let totalPages = 1
        while (currentPage <= totalPages) {
          const response = await getAttendanceEmployees({ page: currentPage, limit: 100 })
          employees.push(...response.data.data.employees)
          totalPages = response.data.data.pagination.totalPages
          currentPage += 1
        }
        if (active) {
          setDepartments([...new Map(employees.map((employee) => [
            employee.department?._id,
            employee.department,
          ]).filter(([id]) => id)).values()])
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError))
      }
    }
    loadDepartments()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!month || !year) return undefined
    let active = true
    getMonthlyAttendanceReport({
      month: Number(month),
      year: Number(year),
      page,
      limit: PAGE_SIZE,
      search: search || undefined,
      department: department || undefined,
    })
      .then((response) => {
        if (!active) return
        setReport(response.data.data.employees)
        setPagination(response.data.data.pagination)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [month, year, page, search, department])

  function exportCsv() {
    const headings = [
      'Employee ID',
      'Employee Name',
      'Email',
      'Department',
      'Present Days',
      'Half Days',
      'Absent Days',
      'Approved Leave Days',
      'Working Hours',
      'Late Arrivals',
    ]
    const rows = report.map((row) => [
      row.employee?.employeeId,
      row.employee?.name,
      row.employee?.email,
      row.employee?.department?.name,
      row.presentDays,
      row.halfDays,
      row.absentDays,
      row.approvedLeaveDays,
      row.totalWorkingHours,
      row.lateArrivals,
    ])
    const blob = new Blob(
      [[headings, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')],
      { type: 'text/csv;charset=utf-8' },
    )
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `attendance-report-${year}-${String(month).padStart(2, '0')}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-700">Attendance</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Monthly Reports</h1>
          <p className="mt-2 text-sm text-slate-600">Review working days, approved leave, and attendance hours by employee.</p>
        </div>
        <button className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={exportCsv} type="button"><Download className="h-4 w-4" />Export current page</button>
      </header>

      {error && <p className="mb-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert"><AlertCircle className="h-4 w-4" />{error}</p>}

      <div className="mb-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-xs font-medium text-slate-600">Month
          <select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" onChange={(event) => { setLoading(true); setMonth(event.target.value); setPage(1) }} value={month}>
            {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{new Intl.DateTimeFormat(undefined, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, index, 1)))}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">Year
          <select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" onChange={(event) => { setLoading(true); setYear(event.target.value); setPage(1) }} value={year}>
            {YEARS.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">Search employee
          <span className="relative mt-1 block"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm" onChange={(event) => { setLoading(true); setSearch(event.target.value); setPage(1) }} placeholder="Name, email or ID" value={search} /></span>
        </label>
        <label className="text-xs font-medium text-slate-600">Department
          <select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" onChange={(event) => { setLoading(true); setDepartment(event.target.value); setPage(1) }} value={department}>
            <option value="">All departments</option>
            {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
          </select>
        </label>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500" role="status">Loading monthly report…</div>
      ) : report.length ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Employee</th><th className="px-4 py-3">Department</th><th className="px-4 py-3">Present</th><th className="px-4 py-3">Half day</th><th className="px-4 py-3">Absent</th><th className="px-4 py-3">Leave</th><th className="px-4 py-3">Hours</th><th className="px-4 py-3">Late</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.map((row) => (
                <tr key={row.employee._id}>
                  <td className="px-4 py-3"><p className="font-medium text-slate-900">{row.employee.name}</p><p className="text-xs text-slate-500">{row.employee.employeeId} · {row.employee.email}</p></td>
                  <td className="px-4 py-3 text-slate-600">{row.employee.department?.name || '—'}</td>
                  <td className="px-4 py-3">{row.presentDays}</td><td className="px-4 py-3">{row.halfDays}</td>
                  <td className="px-4 py-3">{row.absentDays}</td><td className="px-4 py-3">{row.approvedLeaveDays}</td>
                  <td className="px-4 py-3">{formatHours(row.totalWorkingHours)}</td><td className="px-4 py-3">{row.lateArrivals}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><h2 className="font-semibold text-slate-900">No employees found</h2><p className="mt-2 text-sm text-slate-500">Adjust your search or filters to view the report.</p></div>
      )}
      {pagination.totalPages > 1 && <div className="mt-4 flex items-center justify-between text-sm text-slate-600"><span>{pagination.total} employees · Page {pagination.page} of {pagination.totalPages}</span><div className="flex gap-2"><button aria-label="Previous page" className="rounded-lg border border-slate-300 p-2 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} type="button"><ChevronLeft className="h-4 w-4" /></button><button aria-label="Next page" className="rounded-lg border border-slate-300 p-2 disabled:opacity-40" disabled={page >= pagination.totalPages} onClick={() => setPage((value) => value + 1)} type="button"><ChevronRight className="h-4 w-4" /></button></div></div>}
    </div>
  )
}
