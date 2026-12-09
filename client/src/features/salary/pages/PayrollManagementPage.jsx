import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  LoaderCircle,
  RefreshCw,
  Search,
  Users,
  Wallet,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import PayrollDetailsModal from '../components/PayrollDetailsModal.jsx'
import PayrollTable from '../components/PayrollTable.jsx'
import {
  generatePayroll as generatePayrollRequest,
  getPayroll,
  getPayrollStats,
  updatePayrollStatus as updatePayrollStatusRequest,
} from '../services/salaryApi.js'
import { loadDepartments } from '../../departments/services/departmentApi.js'

const PAGE_SIZE = 10
const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: index + 1,
  label: new Intl.DateTimeFormat(undefined, { month: 'long', timeZone: 'UTC' })
    .format(new Date(Date.UTC(2020, index, 1))),
}))

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to load payroll information. Check your connection and try again.'
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(value || 0)
}

export default function PayrollManagementPage() {
  const now = new Date()
  const [payroll, setPayroll] = useState([])
  const [departments, setDepartments] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [month, setMonth] = useState(String(now.getUTCMonth() + 1))
  const [year, setYear] = useState(String(now.getUTCFullYear()))
  const [status, setStatus] = useState('')
  const [department, setDepartment] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statsError, setStatsError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [selectedPayroll, setSelectedPayroll] = useState(null)
  const [generationConfirmation, setGenerationConfirmation] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [generationError, setGenerationError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true
    getPayroll({
      page,
      limit: PAGE_SIZE,
      month: Number(month),
      year: Number(year),
      status: status || undefined,
      department: department || undefined,
      search: search || undefined,
    })
      .then((response) => {
        if (!active) return
        setPayroll(response.data.data.payroll)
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
  }, [page, month, year, status, department, search, reloadKey])

  useEffect(() => {
    let active = true
    getPayrollStats({ month: Number(month), year: Number(year) })
      .then((response) => {
        if (active) {
          setStats(response.data.data)
          setStatsError('')
        }
      })
      .catch((requestError) => {
        if (active) setStatsError(getErrorMessage(requestError))
      })
    return () => {
      active = false
    }
  }, [month, year, reloadKey])

  useEffect(() => {
    let active = true
    loadDepartments()
      .then((results) => {
        if (active) setDepartments(results)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
    return () => {
      active = false
    }
  }, [])

  async function generatePayroll() {
    setGenerationError('')
    setGenerating(true)
    try {
      const response = await generatePayrollRequest({
        month: Number(month),
        year: Number(year),
      })
      const data = response.data.data
      const notes = []
      if (data.alreadyGenerated?.length) {
        notes.push(`${data.alreadyGenerated.length} already generated`)
      }
      if (data.employeesWithoutStructure?.length) {
        notes.push(`${data.employeesWithoutStructure.length} skipped without an active salary structure`)
      }
      setSuccessMessage(`${response.data.message}${notes.length ? ` ${notes.join('; ')}.` : ''}`)
      setGenerationConfirmation(false)
      setPage(1)
      setLoading(true)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      const details = requestError.response?.data?.error?.details
      const missingCount = details?.employeesWithoutStructure?.length
      const message = getErrorMessage(requestError)
      setGenerationError(missingCount ? `${message} ${missingCount} eligible employee(s) have no active salary structure.` : message)
    } finally {
      setGenerating(false)
    }
  }

  async function updatePayrollStatus(payrollId, nextStatus) {
    const response = await updatePayrollStatusRequest(payrollId, { status: nextStatus })
    setSuccessMessage(response.data.message)
    setReloadKey((key) => key + 1)
    return response.data.data.payroll
  }

  function retry() {
    setError('')
    setStatsError('')
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const totalPages = Math.max(1, pagination.totalPages)
  const yearOptions = Array.from({ length: 7 }, (_, index) => now.getUTCFullYear() - 5 + index)

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-700">Compensation</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Payroll Management</h1>
          <p className="mt-2 text-sm text-slate-600">Generate and review monthly payroll records. No money transfers are initiated here.</p>
        </div>
        <button className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700" onClick={() => { setGenerationError(''); setGenerationConfirmation(true) }} type="button">
          <FileText className="h-4 w-4" aria-hidden="true" />Generate payroll
        </button>
      </div>

      {successMessage && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {successMessage}
          <button aria-label="Dismiss message" className="ml-3 font-semibold text-emerald-900" onClick={() => setSuccessMessage('')} type="button">×</button>
        </div>
      )}

      {stats ? (
        <section aria-label="Payroll statistics" className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardStatCard description="Employees with an active salary structure" icon={Users} label="Employees with salary" tone="blue" value={stats.employeesWithSalaryStructures} />
          <DashboardStatCard description={`Records for ${MONTHS.find((item) => item.value === stats.period.month)?.label} ${stats.period.year}`} icon={FileText} label="Payroll records" tone="green" value={stats.totalPayrollRecords} />
          <DashboardStatCard description="Net payroll total for this period" icon={Wallet} label="Monthly net payroll" tone="amber" value={formatCurrency(stats.monthlyPayrollAmount)} />
          <DashboardStatCard description="Payroll records awaiting status review" icon={Clock3} label="Draft payroll" tone="blue" value={stats.draftPayrollCount} />
        </section>
      ) : statsError ? (
        <p className="mb-7 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">Payroll statistics unavailable: {statsError}</p>
      ) : (
        <div className="mb-7 flex min-h-32 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600" role="status" aria-live="polite">
          <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />Loading payroll statistics…
        </div>
      )}

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <div className="flex-1"><p className="text-sm text-red-800">{error}</p><button className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-red-800" onClick={retry} type="button"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Try again</button></div>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between sm:px-5">
          <div className="relative w-full xl:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input aria-label="Search payroll by employee name, email or ID" className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100" onChange={(event) => { setLoading(true); setSearch(event.target.value); setPage(1) }} placeholder="Search employee…" type="search" value={search} />
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-600"><span>Month</span><select aria-label="Filter by month" className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" onChange={(event) => { setLoading(true); setMonth(event.target.value); setPage(1) }} value={month}>{MONTHS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
            <label className="flex items-center gap-2 text-sm text-slate-600"><span>Year</span><select aria-label="Filter by year" className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" onChange={(event) => { setLoading(true); setYear(event.target.value); setPage(1) }} value={year}>{yearOptions.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
            <label className="flex items-center gap-2 text-sm text-slate-600"><span>Department</span><select aria-label="Filter by department" className="max-w-48 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" onChange={(event) => { setLoading(true); setDepartment(event.target.value); setPage(1) }} value={department}><option value="">All departments</option>{departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}</select></label>
            <label className="flex items-center gap-2 text-sm text-slate-600"><span>Status</span><select aria-label="Filter by payroll status" className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" onChange={(event) => { setLoading(true); setStatus(event.target.value); setPage(1) }} value={status}><option value="">All statuses</option><option value="Draft">Draft</option><option value="Paid">Paid</option><option value="On Hold">On Hold</option></select></label>
          </div>
        </div>

        {!error && loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-600" role="status" aria-live="polite"><LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />Loading payroll records…</div>
        ) : !error && payroll.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500"><FileText className="h-5 w-5" aria-hidden="true" /></span>
            <h2 className="mt-4 text-sm font-semibold text-slate-900">No payroll records found</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">Choose another period or generate payroll for eligible employees.</p>
          </div>
        ) : !error && (
          <>
            <PayrollTable payroll={payroll} onView={setSelectedPayroll} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
              <p className="text-sm text-slate-500">Showing {Math.min((page - 1) * PAGE_SIZE + 1, pagination.total)}–{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}</p>
              <div className="flex items-center gap-2">
                <button aria-label="Previous page" className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40" disabled={page <= 1} onClick={() => { setLoading(true); setPage((current) => current - 1) }} type="button"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
                <span className="px-2 text-sm text-slate-600">Page {page} of {totalPages}</span>
                <button aria-label="Next page" className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((current) => current + 1) }} type="button"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </div>
          </>
        )}
      </section>

      {generationConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section aria-labelledby="generate-payroll-title" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" role="alertdialog">
            <h2 className="text-lg font-semibold text-slate-900" id="generate-payroll-title">Generate payroll?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Create payroll records for {MONTHS.find((item) => item.value === Number(month))?.label} {year} using each eligible employee’s active salary structure. Existing employee/month records will not be duplicated.</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">Inactive and terminated employees are excluded. Employees without an active salary structure are reported. This action does not transfer money.</p>
            {generationError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{generationError}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700" disabled={generating} onClick={() => setGenerationConfirmation(false)} type="button">Cancel</button>
              <button className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60" disabled={generating} onClick={generatePayroll} type="button">{generating && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}{generating ? 'Generating…' : 'Confirm generation'}</button>
            </div>
          </section>
        </div>
      )}
      {selectedPayroll && <PayrollDetailsModal canManage onClose={() => setSelectedPayroll(null)} onUpdateStatus={updatePayrollStatus} payroll={selectedPayroll} />}
    </div>
  )
}
