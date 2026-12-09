import {
  AlertCircle,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Eye,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserMinus,
  Users,
  UserX,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import EmployeeForm from '../components/EmployeeForm.jsx'
import {
  getEmployeeStats,
  listEmployees,
  terminateEmployee,
} from '../services/employeeApi.js'
import { loadDepartments } from '../../departments/services/departmentApi.js'

const PAGE_SIZE = 10
const EMPLOYMENT_STATUSES = ['Active', 'Inactive', 'On Leave', 'Terminated']

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to complete the employee request. Check your connection and try again.'
}

function formatDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—'
}

function statusStyle(status) {
  if (status === 'Active') return 'bg-emerald-50 text-emerald-700'
  if (status === 'On Leave') return 'bg-amber-50 text-amber-800'
  if (status === 'Terminated') return 'bg-red-50 text-red-700'
  return 'bg-slate-100 text-slate-600'
}

function EmployeeStatus({ status }) {
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(status)}`}>
      {status}
    </span>
  )
}

export default function EmployeeManagementPage() {
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [employmentStatus, setEmploymentStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statsError, setStatsError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [formEmployee, setFormEmployee] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [employeeToTerminate, setEmployeeToTerminate] = useState(null)
  const [terminating, setTerminating] = useState(false)
  const [terminateError, setTerminateError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true
    listEmployees({
      page,
      limit: PAGE_SIZE,
      search: search || undefined,
      department: department || undefined,
      employmentStatus: employmentStatus || undefined,
    })
      .then((response) => {
        if (!active) return
        setEmployees(response.data.data.employees)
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
  }, [page, search, department, employmentStatus, reloadKey])

  useEffect(() => {
    let active = true
    loadDepartments()
      .then((departmentResults) => {
        if (active) setDepartments(departmentResults)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
    getEmployeeStats()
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
  }, [reloadKey])

  function handleSaved(message, keepFormOpen) {
    setSuccessMessage(message)
    setLoading(true)
    setPage(1)
    setReloadKey((key) => key + 1)
    if (!keepFormOpen) {
      setFormOpen(false)
      setFormEmployee(null)
    }
  }

  async function handleTerminate() {
    if (!employeeToTerminate) return
    setTerminating(true)
    setTerminateError('')
    try {
      await terminateEmployee(employeeToTerminate._id)
      setSuccessMessage('Employee terminated and account deactivated.')
      setEmployeeToTerminate(null)
      setLoading(true)
      setPage(1)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setTerminateError(getErrorMessage(requestError))
    } finally {
      setTerminating(false)
    }
  }

  function retry() {
    setError('')
    setStatsError('')
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const totalPages = Math.max(1, pagination.totalPages)
  const employeeStats = stats?.employees

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-700">Organization</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Employee Management
          </h1>
          <p className="mt-2 text-sm text-slate-600">Manage employee profiles, departments, and employment status.</p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          onClick={() => {
            setFormEmployee(null)
            setFormOpen(true)
          }}
          type="button"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add employee
        </button>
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

      {employeeStats ? (
        <section aria-label="Employee statistics" className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <DashboardStatCard description="Employee profiles" icon={Users} label="Total" tone="blue" value={employeeStats.total} />
          <DashboardStatCard description="Active employment" icon={UserCheck} label="Active" tone="green" value={employeeStats.active} />
          <DashboardStatCard description="Inactive profiles" icon={UserX} label="Inactive" tone="amber" value={employeeStats.inactive} />
          <DashboardStatCard description="Currently on leave" icon={BriefcaseBusiness} label="On Leave" tone="amber" value={employeeStats.onLeave} />
          <DashboardStatCard description="Terminated profiles" icon={UserMinus} label="Terminated" tone="amber" value={employeeStats.terminated} />
        </section>
      ) : statsError ? (
        <div className="mb-7 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          Employee statistics unavailable: {statsError}
        </div>
      ) : (
        <div className="mb-7 flex min-h-32 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600" role="status" aria-live="polite">
          <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
          Loading employee statistics…
        </div>
      )}

      {error && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <div className="flex-1">
            <p className="text-sm text-red-800">{error}</p>
            <button
              className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-red-800 hover:text-red-950"
              onClick={retry}
              type="button"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      )}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 xl:flex-row xl:items-center xl:justify-between sm:px-5">
          <div className="relative w-full xl:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              aria-label="Search employees by name, email or employee ID"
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
              <select
                aria-label="Filter by department"
                className="max-w-52 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                onChange={(event) => {
                  setLoading(true)
                  setDepartment(event.target.value)
                  setPage(1)
                }}
                value={department}
              >
                <option value="">All departments</option>
                {departments.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <span>Status</span>
              <select
                aria-label="Filter by employment status"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                onChange={(event) => {
                  setLoading(true)
                  setEmploymentStatus(event.target.value)
                  setPage(1)
                }}
                value={employmentStatus}
              >
                <option value="">All statuses</option>
                {EMPLOYMENT_STATUSES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>
        </div>

        {!error && loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-600" role="status" aria-live="polite">
            <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
            Loading employees…
          </div>
        ) : !error && employees.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Users className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-slate-900">
              {search || department || employmentStatus ? 'No employees found' : 'No employees yet'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {search || department || employmentStatus
                ? 'Try changing your search or filters.'
                : 'Add an employee profile to get started.'}
            </p>
          </div>
        ) : !error && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1180px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3.5">Employee ID</th>
                    <th className="px-4 py-3.5">Employee name</th>
                    <th className="px-4 py-3.5">Email</th>
                    <th className="px-4 py-3.5">Department</th>
                    <th className="px-4 py-3.5">Designation</th>
                    <th className="px-4 py-3.5">Joining date</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((employee) => (
                    <tr className="hover:bg-slate-50/70" key={employee._id}>
                      <td className="whitespace-nowrap px-4 py-4 font-mono text-xs font-semibold text-slate-700">
                        {employee.employeeId}
                      </td>
                      <td className="px-4 py-4">
                        <p className="font-semibold text-slate-900">{employee.user?.name || 'Unknown user'}</p>
                      </td>
                      <td className="px-4 py-4 text-slate-600">{employee.user?.email || '—'}</td>
                      <td className="px-4 py-4 text-slate-700">{employee.department?.name || '—'}</td>
                      <td className="px-4 py-4 text-slate-700">{employee.designation}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">{formatDate(employee.joiningDate)}</td>
                      <td className="px-4 py-4"><EmployeeStatus status={employee.employmentStatus} /></td>
                      <td className="px-4 py-4">
                        <div className="flex justify-end gap-1">
                          <Link
                            aria-label={`View ${employee.user?.name || employee.employeeId}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                            to={`/employees/${employee._id}`}
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </Link>
                          <button
                            aria-label={`Edit ${employee.user?.name || employee.employeeId}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                            onClick={() => {
                              setFormEmployee(employee)
                              setFormOpen(true)
                            }}
                            type="button"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          {employee.employmentStatus !== 'Terminated' && (
                            <button
                              aria-label={`Terminate ${employee.user?.name || employee.employeeId}`}
                              className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                              onClick={() => {
                                setEmployeeToTerminate(employee)
                                setTerminateError('')
                              }}
                              type="button"
                            >
                              <UserMinus className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
              <p className="text-sm text-slate-500">
                Showing {Math.min((page - 1) * PAGE_SIZE + 1, pagination.total)}–{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}
              </p>
              <div className="flex items-center gap-2">
                <button
                  aria-label="Previous page"
                  className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={page <= 1}
                  onClick={() => {
                    setLoading(true)
                    setPage((current) => current - 1)
                  }}
                  type="button"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="px-2 text-sm text-slate-600">Page {page} of {totalPages}</span>
                <button
                  aria-label="Next page"
                  className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setLoading(true)
                    setPage((current) => current + 1)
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

      {stats?.departments?.length > 0 && (
        <section className="mt-7 rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold text-slate-900">Employees by department</h2>
            <p className="mt-1 text-sm text-slate-500">Counts from Employee records, including inactive and terminated profiles.</p>
          </div>
          <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {stats.departments.map((item) => (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3" key={item.departmentId}>
                <span className="text-sm font-medium text-slate-700">{item.name}</span>
                <span className="text-sm font-semibold text-slate-900">{item.count}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {formOpen && (
        <EmployeeForm
          departments={departments}
          employee={formEmployee}
          onClose={() => {
            setFormOpen(false)
            setFormEmployee(null)
          }}
          onSaved={handleSaved}
        />
      )}

      {employeeToTerminate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section
            aria-labelledby="terminate-employee-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            role="alertdialog"
          >
            <h2 className="text-lg font-semibold text-slate-900" id="terminate-employee-title">Terminate employee?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This preserves the employee history, marks the profile Terminated, and deactivates the linked User account.
            </p>
            {terminateError && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
                {terminateError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => setEmployeeToTerminate(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                disabled={terminating}
                onClick={handleTerminate}
                type="button"
              >
                {terminating ? 'Terminating…' : 'Terminate employee'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
