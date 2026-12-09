import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Eye,
  FileText,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Users,
  Wallet,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import SalaryStructureDetails from '../components/SalaryStructureDetails.jsx'
import SalaryStructureForm from '../components/SalaryStructureForm.jsx'
import {
  getPayrollStats,
  getSalaryEmployees,
  getSalaryStructures,
} from '../services/salaryApi.js'
import { loadDepartments } from '../../departments/services/departmentApi.js'

const PAGE_SIZE = 10

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to load salary information. Check your connection and try again.'
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(value || 0)
}

function formatDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—'
}

function StructureStatus({ status }) {
  const active = status === 'Active'
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
      active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
    }`}>
      {status}
    </span>
  )
}

async function loadSalaryEmployees() {
  const employees = []
  let page = 1
  let totalPages = 1
  while (page <= totalPages) {
    const response = await getSalaryEmployees({ page, limit: 100 })
    employees.push(...response.data.data.employees)
    totalPages = response.data.data.pagination.totalPages
    page += 1
  }
  return employees
}

export default function SalaryManagementPage() {
  const [structures, setStructures] = useState([])
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [employeesLoading, setEmployeesLoading] = useState(true)
  const [error, setError] = useState('')
  const [employeesError, setEmployeesError] = useState('')
  const [statsError, setStatsError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [formStructure, setFormStructure] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [selectedStructure, setSelectedStructure] = useState(null)
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true
    getSalaryStructures({
      page,
      limit: PAGE_SIZE,
      search: search || undefined,
      department: department || undefined,
      status: status || undefined,
    })
      .then((response) => {
        if (!active) return
        setStructures(response.data.data.salaryStructures)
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
  }, [page, search, department, status, reloadKey])

  useEffect(() => {
    let active = true
    const currentDate = new Date()
    Promise.all([
      getPayrollStats({
        month: currentDate.getUTCMonth() + 1,
        year: currentDate.getUTCFullYear(),
      }),
      loadDepartments(),
      loadSalaryEmployees(),
    ])
      .then(([statsResponse, departmentResults, employeeResults]) => {
        if (!active) return
        setStats(statsResponse.data.data)
        setDepartments(departmentResults)
        setEmployees(employeeResults)
        setStatsError('')
        setEmployeesError('')
      })
      .catch((requestError) => {
        if (active) {
          setStatsError(getErrorMessage(requestError))
          setEmployeesError(getErrorMessage(requestError))
        }
      })
      .finally(() => {
        if (active) {
          setEmployeesLoading(false)
        }
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  function handleSaved(message) {
    setFormOpen(false)
    setFormStructure(null)
    setSuccessMessage(message)
    setPage(1)
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  function retry() {
    setError('')
    setStatsError('')
    setLoading(true)
    setEmployeesLoading(true)
    setReloadKey((key) => key + 1)
  }

  const totalPages = Math.max(1, pagination.totalPages)

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-700">Compensation</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Salary Management</h1>
          <p className="mt-2 text-sm text-slate-600">Manage salary structures and review calculated monthly compensation.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" to="/payroll">
            <FileText className="h-4 w-4" aria-hidden="true" />
            Payroll management
          </Link>
          <button
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            onClick={() => {
              setFormStructure(null)
              setFormOpen(true)
            }}
            type="button"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add salary structure
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {successMessage}
          <button aria-label="Dismiss message" className="ml-3 font-semibold text-emerald-900" onClick={() => setSuccessMessage('')} type="button">×</button>
        </div>
      )}

      {stats ? (
        <section aria-label="Salary statistics" className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardStatCard description="Employees with an active salary structure" icon={Users} label="Employees with salary" tone="blue" value={stats.employeesWithSalaryStructures} />
          <DashboardStatCard description={`Payroll records for ${new Intl.DateTimeFormat(undefined, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(stats.period.year, stats.period.month - 1, 1)))}`} icon={FileText} label="Monthly payroll records" tone="green" value={stats.totalPayrollRecords} />
          <DashboardStatCard description="Net payroll total for the selected month" icon={Wallet} label="Monthly net payroll" tone="amber" value={formatCurrency(stats.monthlyPayrollAmount)} />
          <DashboardStatCard description="Payroll records awaiting status review" icon={Clock3} label="Draft payroll" tone="blue" value={stats.draftPayrollCount} />
        </section>
      ) : statsError ? (
        <p className="mb-7 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">Salary statistics unavailable: {statsError}</p>
      ) : (
        <div className="mb-7 flex min-h-32 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600" role="status" aria-live="polite">
          <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
          Loading salary statistics…
        </div>
      )}

      {(error || employeesError) && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-sm text-red-800">{error || employeesError}</p>
            <button className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-red-800 hover:text-red-950" onClick={retry} type="button">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Try again
            </button>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between sm:px-5">
          <div className="relative w-full xl:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              aria-label="Search salary structures by employee"
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              onChange={(event) => {
                setLoading(true)
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search name, email or employee ID…"
              type="search"
              value={search}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span>Department</span>
              <select aria-label="Filter salary by department" className="max-w-52 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100" onChange={(event) => { setLoading(true); setDepartment(event.target.value); setPage(1) }} value={department}>
                <option value="">All departments</option>
                {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span>Status</span>
              <select aria-label="Filter by salary structure status" className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100" onChange={(event) => { setLoading(true); setStatus(event.target.value); setPage(1) }} value={status}>
                <option value="">All structures</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </label>
          </div>
        </div>

        {!error && loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-600" role="status" aria-live="polite">
            <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />Loading salary structures…
          </div>
        ) : !error && structures.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Wallet className="h-5 w-5" aria-hidden="true" /></span>
            <h2 className="mt-4 text-sm font-semibold text-slate-900">{search || department || status ? 'No salary structures found' : 'No salary structures yet'}</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">{search || department || status ? 'Try changing your search or filters.' : 'Add a salary structure to start managing compensation.'}</p>
          </div>
        ) : !error && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Employee</th>
                    <th className="px-4 py-3.5">Department</th>
                    <th className="px-4 py-3.5">Effective from</th>
                    <th className="px-4 py-3.5 text-right">Gross salary</th>
                    <th className="px-4 py-3.5 text-right">Net salary</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {structures.map((structure) => (
                    <tr className="hover:bg-slate-50/70" key={structure._id}>
                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-900">{structure.employee?.user?.name || 'Unknown employee'}</p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">{structure.employee?.employeeId || '—'}</p>
                      </td>
                      <td className="px-4 py-4 text-slate-700">{structure.employee?.department?.name || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">{formatDate(structure.effectiveFrom)}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">{formatCurrency(structure.calculations.grossSalary)}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-slate-900">{formatCurrency(structure.calculations.netSalary)}</td>
                      <td className="px-4 py-4"><StructureStatus status={structure.status} /></td>
                      <td className="px-4 py-4">
                        <div className="flex justify-end gap-1">
                          <button aria-label={`View salary details for ${structure.employee?.user?.name || structure.employee?.employeeId}`} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" onClick={() => setSelectedStructure(structure)} type="button"><Eye className="h-4 w-4" aria-hidden="true" /></button>
                          <button aria-label={`Edit salary structure for ${structure.employee?.user?.name || structure.employee?.employeeId}`} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700" onClick={() => { setFormStructure(structure); setFormOpen(true) }} type="button"><Pencil className="h-4 w-4" aria-hidden="true" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
              <p className="text-sm text-slate-500">Showing {Math.min((page - 1) * PAGE_SIZE + 1, pagination.total)}–{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}</p>
              <div className="flex items-center gap-2">
                <button aria-label="Previous page" className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page <= 1} onClick={() => { setLoading(true); setPage((current) => current - 1) }} type="button"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
                <span className="px-2 text-sm text-slate-600">Page {page} of {totalPages}</span>
                <button aria-label="Next page" className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((current) => current + 1) }} type="button"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </div>
          </>
        )}
      </section>

      {formOpen && (
        <SalaryStructureForm
          employees={employees}
          employeesLoading={employeesLoading}
          onClose={() => { setFormOpen(false); setFormStructure(null) }}
          onSaved={handleSaved}
          structure={formStructure}
        />
      )}
      {selectedStructure && <SalaryStructureDetails structure={selectedStructure} onClose={() => setSelectedStructure(null)} />}
    </div>
  )
}
