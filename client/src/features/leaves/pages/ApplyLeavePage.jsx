import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import LeaveApplicationForm from '../components/LeaveApplicationForm.jsx'
import { createLeaveApplication } from '../services/leaveApi.js'

export default function ApplyLeavePage() {
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)

  async function submitApplication(payload) {
    setSaving(true)
    try {
      const response = await createLeaveApplication(payload)
      navigate('/my-leaves', {
        replace: true,
        state: { notice: response.data.message || 'Leave request submitted for review.' },
      })
    } catch (error) {
      throw new Error(
        error.response?.data?.error?.message
          || 'Unable to submit your leave request. Check your connection and try again.',
        { cause: error },
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-7">
        <p className="text-sm font-semibold text-brand-700">Employee workspace</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Apply for leave</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Requests are counted in calendar days, including weekends, and remain Pending until reviewed.
        </p>
      </div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <LeaveApplicationForm onSubmit={submitApplication} saving={saving} />
      </section>
      <Link className="mt-5 inline-flex text-sm font-medium text-brand-700 hover:underline" to="/my-leaves">
        Back to My Leaves
      </Link>
    </div>
  )
}
