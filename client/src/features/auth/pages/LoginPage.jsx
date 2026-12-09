/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Login form and client-side credential validation.
 */
import { useState } from 'react'
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import useAuth from '../../../shared/hooks/useAuth.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DEMO_EMAIL = import.meta.env.VITE_DEMO_EMAIL || 'demo@ems.example'
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || 'Demo@EMS2026'

function getDefaultDestination(user) {
  if (user.mustChangePassword) return '/change-password'
  if (user.role === 'Admin') return '/dashboard'
  if (user.role === 'HR') return '/hr/dashboard'
  if (user.role === 'Employee') return '/employee/dashboard'
  return '/'
}

function getLoginError(error) {
  return error.response?.data?.error?.message
    || 'Unable to sign in right now. Check your connection and try again.'
}

export default function LoginPage() {
  const { user, loading, login, initializationError } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-600">
        Checking your session…
      </div>
    )
  }

  if (user) {
    return <Navigate to={getDefaultDestination(user)} replace />
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    const normalizedEmail = email.trim()
    if (!EMAIL_PATTERN.test(normalizedEmail) || normalizedEmail.length > 254) {
      setFormError('Enter a valid email address.')
      return
    }
    if (!password || new TextEncoder().encode(password).length > 72) {
      setFormError(password ? 'Password is too long.' : 'Enter your password.')
      return
    }

    setSubmitting(true)
    try {
      const signedInUser = await login({ email: normalizedEmail, password })
      const defaultDestination = getDefaultDestination(signedInUser)
      const destination = location.state?.from?.pathname || defaultDestination
      navigate(destination, {
        replace: true,
        state: { notice: 'You signed in successfully.' },
      })
    } catch (error) {
      setFormError(getLoginError(error))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDemoLogin() {
    setEmail(DEMO_EMAIL)
    setPassword(DEMO_PASSWORD)
    setFormError('')
    setSubmitting(true)
    try {
      const signedInUser = await login({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
      })
      navigate(getDefaultDestination(signedInUser), {
        replace: true,
        state: { notice: 'Demo mode: exploration is available, but changes are read-only.' },
      })
    } catch (error) {
      setFormError(getLoginError(error))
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
            Employee Management System
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
            A secure place to manage your work.
          </h1>
          <p className="mt-6 max-w-md text-base leading-7 text-slate-300">
            Sign in with your organization account to continue.
          </p>
        </div>
        <p className="relative text-xs text-slate-500">Secure access for authorized team members.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-10 lg:hidden">
            <p className="text-sm font-bold tracking-wide text-brand-700">EMS WORKSPACE</p>
          </div>
          <p className="text-sm font-semibold text-brand-700">Welcome back</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
            Sign in to your account
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Use the email address and password provided by your administrator.
          </p>

          {location.state?.notice && (
            <p className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
              {location.state.notice}
            </p>
          )}

          {(formError || initializationError) && (
            <div
              className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              role="alert"
            >
              {formError || initializationError}
            </div>
          )}

          <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-blue-950">Demo account</p>
                <p className="mt-1 text-xs leading-5 text-blue-800">
                  Explore EMS with read-only access. Changes and deletions are disabled.
                </p>
                <p className="mt-2 text-xs text-blue-900">
                  <span className="font-medium">Email:</span> {DEMO_EMAIL}
                  <span className="mx-2 text-blue-400">|</span>
                  <span className="font-medium">Password:</span> {DEMO_PASSWORD}
                </p>
              </div>
              <button
                className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={submitting}
                onClick={handleDemoLogin}
                type="button"
              >
                Enter demo
              </button>
            </div>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleSubmit} noValidate>
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="email">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  autoComplete="email"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-50"
                  id="email"
                  maxLength={254}
                  name="email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@company.com"
                  required
                  type="email"
                  value={email}
                />
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-800" htmlFor="password">
                  Password
                </label>
              </div>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-50"
                  id="password"
                  name="password"
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  required
                  type={passwordVisible ? 'text' : 'password'}
                  value={password}
                />
                <button
                  aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-600"
                  onClick={() => setPasswordVisible((visible) => !visible)}
                  type="button"
                >
                  {passwordVisible
                    ? <EyeOff className="h-4 w-4" aria-hidden="true" />
                    : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-50 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting
                ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-4 text-center">
            <Link
              className="text-sm font-medium text-brand-700 hover:underline"
              to="/admin/forgot-password"
            >
              Forgot Admin Password?
            </Link>
          </div>

          <p className="mt-8 text-center text-xs leading-5 text-slate-500">
            Access is managed by your organization.{' '}
            <Link className="font-medium text-brand-700 hover:underline" to="/">
              Return to EMS
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}
