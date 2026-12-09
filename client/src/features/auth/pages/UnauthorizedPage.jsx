import { Link } from 'react-router-dom'
import ApplicationFooter from '../../../shared/components/ApplicationFooter.jsx'

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <main className="flex flex-1 items-center justify-center px-6 py-12">
        <section className="max-w-md text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-700">403</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
            Access not allowed
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Your account does not have permission to view this page.
          </p>
          <Link
            className="mt-7 inline-flex rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            to="/"
          >
            Return to EMS
          </Link>
        </section>
      </main>
      <ApplicationFooter />
    </div>
  )
}
