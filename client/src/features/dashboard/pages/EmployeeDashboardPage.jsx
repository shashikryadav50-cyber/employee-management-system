import { ArrowRight, CalendarDays, ClipboardList, Clock3 } from 'lucide-react'
import { Link, useOutletContext } from 'react-router-dom'
import useAuth from '../../../shared/hooks/useAuth.js'

export default function EmployeeDashboardPage() {
  const { user } = useAuth()
  const { profilePhotoUrl = '' } = useOutletContext() || {}

  return (
    <div>
      <div className="mb-7">
        <p className="text-sm font-semibold text-brand-700">Employee workspace</p>
        <div className="mt-2 flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 text-lg font-semibold text-blue-800">
            {profilePhotoUrl
              ? <img alt="" className="h-full w-full object-cover" src={profilePhotoUrl} />
              : user?.name?.slice(0, 1).toUpperCase() || 'E'}
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Welcome, {user?.name}
            </h1>
            <p className="mt-2 text-sm text-slate-600">Manage your attendance, leave requests, and application history.</p>
          </div>
        </div>
      </div>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Link
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand-200 hover:shadow-md"
          to="/my-attendance"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Clock3 className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-semibold text-slate-900">My Attendance</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Check in, check out, and review your monthly attendance.</p>
          <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
            View attendance
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </Link>
        <Link
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand-200 hover:shadow-md"
          to="/my-leaves"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-semibold text-slate-900">My Leaves</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Review your balances, application status, and leave history.</p>
          <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
            View leave history
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </Link>
        <Link
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand-200 hover:shadow-md"
          to="/leaves/apply"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-semibold text-slate-900">Apply for Leave</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Submit an application for annual, sick, casual, or unpaid leave.</p>
          <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
            Create a request
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </span>
        </Link>
      </section>
    </div>
  )
}
