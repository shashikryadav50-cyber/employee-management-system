import {
  ArrowLeft,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import useAuth from '../../../shared/hooks/useAuth.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function AdminPasswordRecoveryPage() {
  const { recoverAdminPassword } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    const normalizedEmail = email.trim()
    if (!EMAIL_PATTERN.test(normalizedEmail) || normalizedEmail.length > 254) {
      setError('Enter a valid Admin email address.')
      return
    }
    if (!recoveryKey) {
      setError('Enter the Admin recovery key.')
      return
    }
    if (newPassword.length < 12) {
      setError('Your new password must be at least 12 characters.')
      return
    }
    if (new TextEncoder().encode(newPassword).length > 72) {
      setError('Your new password must not exceed 72 UTF-8 bytes.')
      return
    }
    if (newPassword !== confirmation) {
      setError('The new passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      await recoverAdminPassword({
        email: normalizedEmail,
        recoveryKey,
        newPassword,
        confirmPassword: confirmation,
      })
      setRecoveryKey('')
      setNewPassword('')
      setConfirmation('')
      navigate('/login', {
        replace: true,
        state: { notice: 'Admin password reset. Sign in with your new password.' },
      })
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.message
          || 'Unable to reset the Admin password. Check the recovery details and try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-slate-950 px-12 py-14 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500 font-bold">
            E
          </div>
          <span className="text-sm font-semibold tracking-wide">EMS WORKSPACE</span>
        </div>
        <div className="relative max-w-lg pb-10">
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.18em] text-blue-300">
            Account security
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            Recover your administrator account.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-slate-300">
            Use the recovery key configured for this installation. It is never sent back by the service.
          </p>
        </div>
        <p className="relative text-xs text-slate-500">Recovery is limited to the configured Admin account.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden">
            <p className="text-sm font-bold tracking-wide text-brand-700">EMS WORKSPACE</p>
          </div>
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-6 text-sm font-semibold text-brand-700">Admin account recovery</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            Reset Admin password
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Enter the configured Admin email and recovery key, then choose a new password.
          </p>

          {error && (
            <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {error}
            </div>
          )}

          <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="admin-recovery-email">
                Admin email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  autoComplete="email"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-50"
                  id="admin-recovery-email"
                  maxLength={254}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="admin@company.com"
                  required
                  type="email"
                  value={email}
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="admin-recovery-key">
                Recovery key
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  autoComplete="off"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-50"
                  id="admin-recovery-key"
                  maxLength={512}
                  onChange={(event) => setRecoveryKey(event.target.value)}
                  required
                  spellCheck="false"
                  type="password"
                  value={recoveryKey}
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="admin-new-password">
                New password
              </label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-50"
                  id="admin-new-password"
                  minLength={12}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  type="password"
                  value={newPassword}
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="admin-confirm-password">
                Confirm new password
              </label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-50"
                  id="admin-confirm-password"
                  minLength={12}
                  onChange={(event) => setConfirmation(event.target.value)}
                  required
                  type="password"
                  value={confirmation}
                />
              </div>
            </div>

            <button
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-50 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting
                ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                : <LockKeyhole className="h-4 w-4" aria-hidden="true" />}
              {submitting ? 'Resetting password…' : 'Reset Admin password'}
            </button>
          </form>

          <Link
            className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline"
            to="/login"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to sign in
          </Link>
        </div>
      </section>
    </main>
  )
}
