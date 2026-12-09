import { Activity, AlertCircle, LoaderCircle, RefreshCw, UserCheck, Users, UserX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import useAuth from '../../../shared/hooks/useAuth.js'
import { getAdminDashboardStats } from '../services/dashboardApi.js'

function getDashboardError(error) {
  return error.response?.data?.error?.message
    || 'Dashboard statistics could not be loaded. Check your connection and try again.'
}

export default function AdminDashboardPage() {
  const { user } = useAuth()
  const { profilePhotoUrl = '' } = useOutletContext() || {}
  const [dashboard, setDashboard] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    getAdminDashboardStats()
      .then((response) => {
        if (active) setDashboard(response.data.data)
      })
      .catch((requestError) => {
        if (active) setError(getDashboardError(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadKey])

  function retryDashboardRequest() {
    setLoading(true)
    setError('')
    setReloadKey((key) => key + 1)
  }

  const employeeStats = dashboard?.employees

  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-semibold text-brand-700">Overview</p>
        <div className="mt-2 flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-lg font-semibold text-blue-800">
            {profilePhotoUrl
              ? <img alt="" className="h-full w-full object-cover" src={profilePhotoUrl} />
              : user?.name?.slice(0, 1).toUpperCase() || 'A'}
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Welcome back, {user?.name}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Here is the current employee profile summary for your organization.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex min-h-56 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600" role="status" aria-live="polite">
          <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
          Loading dashboard statistics…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-white p-6" role="alert">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            <div className="flex-1">
              <h2 className="font-semibold text-slate-900">Unable to load dashboard</h2>
              <p className="mt-1 text-sm text-slate-600">{error}</p>
              <button
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
                onClick={retryDashboardRequest}
                type="button"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Employee account statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <DashboardStatCard
              description="Employee profiles in the organization"
              icon={Users}
              label="Total Employees"
              tone="blue"
              value={employeeStats.total}
            />
            <DashboardStatCard
              description="Profiles with active employment status"
              icon={UserCheck}
              label="Active Employees"
              tone="green"
              value={employeeStats.active}
            />
            <DashboardStatCard
              description="Profiles not currently active"
              icon={UserX}
              label="Inactive Employees"
              tone="amber"
              value={employeeStats.inactive}
            />
          </section>

          {employeeStats.total === 0 && (
            <div className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/70 px-5 py-4">
              <p className="text-sm font-semibold text-slate-900">No employee accounts yet</p>
              <p className="mt-1 text-sm text-slate-600">
                Employee management is now available. Employee profile statistics will appear here as records are added.
              </p>
            </div>
          )}

          <section aria-labelledby="recent-activity-heading" className="mt-8 rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h2 className="font-semibold text-slate-900" id="recent-activity-heading">Recent activity</h2>
              <p className="mt-1 text-sm text-slate-500">Updates from your employee workspace</p>
            </div>
            <div className="flex min-h-48 flex-col items-center justify-center px-6 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                <Activity className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="mt-4 text-sm font-semibold text-slate-800">No activity records available</p>
              <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">
                Activity history will appear here when an audit or activity log is added to the system.
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
