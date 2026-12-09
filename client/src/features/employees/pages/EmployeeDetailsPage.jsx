import { AlertCircle, ArrowLeft, LoaderCircle, Pencil, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import EmployeeForm from '../components/EmployeeForm.jsx'
import { getEmployee } from '../services/employeeApi.js'
import { loadDepartments } from '../../departments/services/departmentApi.js'

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Employee profile could not be loaded.'
}

function displayDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date(value)) : 'Not provided'
}

function ProfileField({ label, value }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 py-4 last:border-b-0 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm font-medium text-slate-500">{label}</dt>
      <dd className="whitespace-pre-wrap text-sm font-medium text-slate-900">{value || 'Not provided'}</dd>
    </div>
  )
}

export default function EmployeeDetailsPage() {
  const { id } = useParams()
  const [employee, setEmployee] = useState(null)
  const [departments, setDepartments] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [formOpen, setFormOpen] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      getEmployee(id),
      loadDepartments(),
    ])
      .then(([employeeResponse, departmentResponse]) => {
        if (!active) return
        setEmployee(employeeResponse.data.data.employee)
        setDepartments(departmentResponse)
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
  }, [id, reloadKey])

  function handleSaved(message) {
    setSuccessMessage(message)
    setFormOpen(false)
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  return (
    <div>
      <Link className="inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline" to="/employees">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to employees
      </Link>

      {loading ? (
        <div className="mt-6 flex min-h-64 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600" role="status" aria-live="polite">
          <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
          Loading employee profile…
        </div>
      ) : error ? (
        <div className="mt-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-white p-6" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <div>
            <p className="text-sm text-red-800">{error}</p>
            <button
              className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-red-800"
              onClick={() => {
                setError('')
                setLoading(true)
                setReloadKey((key) => key + 1)
              }}
              type="button"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
          </div>
        </div>
      ) : employee && (
        <>
          {successMessage && (
            <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
              {successMessage}
            </p>
          )}
          <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-7">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wide text-brand-700">{employee.employeeId}</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
                  {employee.user?.name || 'Unknown user'}
                </h1>
                <p className="mt-1 text-sm text-slate-600">{employee.designation}</p>
              </div>
              <button
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                onClick={() => setFormOpen(true)}
                type="button"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit employee
              </button>
            </div>
            <dl className="px-5 py-2 sm:px-7">
              <ProfileField label="Email" value={employee.user?.email} />
              <ProfileField label="Phone" value={employee.phone} />
              <ProfileField label="Department" value={employee.department?.name} />
              <ProfileField label="Designation" value={employee.designation} />
              <ProfileField label="Joining date" value={displayDate(employee.joiningDate)} />
              <ProfileField label="Employment status" value={employee.employmentStatus} />
              <ProfileField label="Date of birth" value={displayDate(employee.dateOfBirth)} />
              <ProfileField label="Gender" value={employee.gender} />
              <ProfileField label="Address" value={employee.address} />
              <ProfileField
                label="Emergency contact"
                value={employee.emergencyContact
                  ? [
                    employee.emergencyContact.name,
                    employee.emergencyContact.relationship,
                    employee.emergencyContact.phone,
                  ].filter(Boolean).join(' · ')
                  : ''}
              />
            </dl>
          </section>
          {formOpen && (
            <EmployeeForm
              departments={departments}
              employee={employee}
              onClose={() => setFormOpen(false)}
              onSaved={handleSaved}
            />
          )}
        </>
      )}
    </div>
  )
}
