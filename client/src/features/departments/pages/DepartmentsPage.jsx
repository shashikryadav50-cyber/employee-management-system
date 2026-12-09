import {
  AlertCircle,
  Building2,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import DepartmentForm from '../components/DepartmentForm.jsx'
import {
  deleteDepartment,
  getDepartmentStats,
  listDepartments,
} from '../services/departmentApi.js'

const PAGE_SIZE = 10

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to complete the department request. Check your connection and try again.'
}

function DepartmentStatus({ status }) {
  const active = status === 'Active'
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
      active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
    }`}>
      {status}
    </span>
  )
}

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState([])
  const [stats, setStats] = useState({ total: 0, active: 0, inactive: 0 })
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 })
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statsError, setStatsError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [formDepartment, setFormDepartment] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [departmentToDelete, setDepartmentToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true
    listDepartments({
      page,
      limit: PAGE_SIZE,
      search: search || undefined,
      status: status || undefined,
    })
      .then((response) => {
        if (!active) return
        setDepartments(response.data.data.departments)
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
  }, [page, search, status, reloadKey])

  useEffect(() => {
    let active = true
    getDepartmentStats()
      .then((response) => {
        if (active) {
          setStats(response.data.data.departments)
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

  function handleSaved(message) {
    setFormOpen(false)
    setFormDepartment(null)
    setSuccessMessage(message)
    setPage(1)
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  async function handleDelete() {
    if (!departmentToDelete) return
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteDepartment(departmentToDelete._id)
      setSuccessMessage('Department deleted.')
      setDepartmentToDelete(null)
      setPage(1)
      setLoading(true)
      setReloadKey((key) => key + 1)
    } catch (requestError) {
      setDeleteError(getErrorMessage(requestError))
    } finally {
      setDeleting(false)
    }
  }

  function retry() {
    setError('')
    setStatsError('')
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const totalPages = Math.max(1, pagination.totalPages)

  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-brand-700">Organization</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Department Management
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Create and manage your organization’s departments.
          </p>
        </div>
        <button
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          onClick={() => {
            setFormDepartment(null)
            setFormOpen(true)
          }}
          type="button"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add department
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

      <section aria-label="Department statistics" className="mb-7 grid gap-4 sm:grid-cols-3">
        <DashboardStatCard
          description="All departments in the organization"
          icon={Building2}
          label="Total Departments"
          tone="blue"
          value={stats.total}
        />
        <DashboardStatCard
          description="Departments available for use"
          icon={Building2}
          label="Active"
          tone="green"
          value={stats.active}
        />
        <DashboardStatCard
          description="Departments currently inactive"
          icon={Building2}
          label="Inactive"
          tone="amber"
          value={stats.inactive}
        />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              aria-label="Search departments by name"
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              onChange={(event) => {
                setLoading(true)
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search departments…"
              type="search"
              value={search}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>Status</span>
            <select
              aria-label="Filter by status"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              onChange={(event) => {
                setLoading(true)
                setStatus(event.target.value)
                setPage(1)
              }}
              value={status}
            >
              <option value="">All statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </label>
        </div>

        {(error || statsError) && (
          <div className="m-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <div className="flex-1">
                <p className="text-sm text-red-800">{error || statsError}</p>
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

        {!(error || statsError) && loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-600" role="status" aria-live="polite">
            <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
            Loading departments…
          </div>
        ) : !(error || statsError) && departments.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-sm font-semibold text-slate-900">
              {search || status ? 'No departments found' : 'No departments yet'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {search || status
                ? 'Try changing your search or status filter.'
                : 'Add your first department to start organizing your workspace.'}
            </p>
          </div>
        ) : !(error || statsError) && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Department</th>
                    <th className="px-5 py-3.5">Department head</th>
                    <th className="px-5 py-3.5">Employees</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departments.map((department) => (
                    <tr className="hover:bg-slate-50/70" key={department._id}>
                      <td className="max-w-sm px-5 py-4">
                        <p className="font-semibold text-slate-900">{department.name}</p>
                        <p className="mt-1 truncate text-xs text-slate-500">
                          {department.description || 'No description'}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        {department.departmentHead ? (
                          <>
                            <p className="font-medium text-slate-800">{department.departmentHead.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{department.departmentHead.role}</p>
                          </>
                        ) : <span className="text-slate-400">Not assigned</span>}
                      </td>
                      <td className="px-5 py-4 text-slate-700">{department.employeeCount}</td>
                      <td className="px-5 py-4"><DepartmentStatus status={department.status} /></td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <button
                            aria-label={`Edit ${department.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                            onClick={() => {
                              setFormDepartment(department)
                              setFormOpen(true)
                            }}
                            type="button"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            aria-label={`Delete ${department.name}`}
                            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                            onClick={() => {
                              setDepartmentToDelete(department)
                              setDeleteError('')
                            }}
                            type="button"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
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

      {formOpen && (
        <DepartmentForm
          department={formDepartment}
          onClose={() => {
            setFormOpen(false)
            setFormDepartment(null)
          }}
          onSaved={handleSaved}
        />
      )}

      {departmentToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <section
            aria-labelledby="delete-department-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            role="alertdialog"
          >
            <h2 className="text-lg font-semibold text-slate-900" id="delete-department-title">Delete department?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This will permanently delete <strong>{departmentToDelete.name}</strong>. Departments with assigned employees cannot be deleted.
            </p>
            {deleteError && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
                {deleteError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => setDepartmentToDelete(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                disabled={deleting}
                onClick={handleDelete}
                type="button"
              >
                {deleting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {deleting ? 'Deleting…' : 'Delete department'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
