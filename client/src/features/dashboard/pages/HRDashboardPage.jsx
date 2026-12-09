import { ArrowRight, CalendarDays, CheckCircle2, Clock3 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import { getLeaveStatistics } from '../../leaves/services/leaveApi.js'

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to load leave statistics. Check your connection and try again.'
}

export default function HRDashboardPage() {
  const [statistics, setStatistics] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getLeaveStatistics()
      .then((response) => {
        if (active) setStatistics(response.data.data)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div>
      <div className="mb-7">
        <p className="text-sm font-semibold text-brand-700">HR workspace</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Dashboard</h1>
        <p className="mt-2 text-sm text-slate-600">Monitor leave requests and review items waiting for HR action.</p>
      </div>

      {error && (
        <p className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}

      {statistics && (
        <section aria-label="Leave statistics" className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <DashboardStatCard description="Waiting for review" icon={Clock3} label="Pending requests" tone="amber" value={statistics.pending} />
          <DashboardStatCard description="Approved applications" icon={CheckCircle2} label="Approved" tone="green" value={statistics.approved} />
          <DashboardStatCard description="All applications" icon={CalendarDays} label="Total requests" tone="blue" value={statistics.total} />
        </section>
      )}

      <Link
        className="group inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        to="/leaves/manage"
      >
        Review leave applications
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </div>
  )
}
