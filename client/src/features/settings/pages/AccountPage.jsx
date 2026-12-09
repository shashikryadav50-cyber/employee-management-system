import { Link, useLocation } from 'react-router-dom'
import useAuth from '../../../shared/hooks/useAuth.js'

export default function AccountPage() {
  const { user } = useAuth()
  const location = useLocation()

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-6 py-16">
      <Link className="text-sm font-medium text-brand-700 hover:underline" to="/">
        Back to EMS
      </Link>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight text-slate-900">Account</h1>
      <p className="mt-2 text-sm text-slate-600">
        Review your authenticated account details and workspace role.
      </p>
      {location.state?.notice && (
        <p className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {location.state.notice}
        </p>
      )}
      <dl className="mt-8 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-5">
        {[
          ['Name', user.name],
          ['Email', user.email],
          ['Role', user.role],
          ['Account status', user.status],
        ].map(([label, value]) => (
          <div className="grid gap-1 py-4 sm:grid-cols-[12rem_1fr]" key={label}>
            <dt className="text-sm font-medium text-slate-500">{label}</dt>
            <dd className="text-sm font-medium text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
    </main>
  )
}
