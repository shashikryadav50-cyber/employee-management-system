import { useState } from 'react'

const LEAVE_TYPES = ['Annual', 'Sick', 'Casual', 'Unpaid']

function getCalendarDays(start, end) {
  if (!start || !end) return 0
  const [startYear, startMonth, startDay] = start.split('-').map(Number)
  const [endYear, endMonth, endDay] = end.split('-').map(Number)
  const startTime = Date.UTC(startYear, startMonth - 1, startDay)
  const endTime = Date.UTC(endYear, endMonth - 1, endDay)
  return endTime < startTime ? 0 : Math.floor((endTime - startTime) / 86_400_000) + 1
}

export default function LeaveApplicationForm({ onSubmit, saving }) {
  const [leaveType, setLeaveType] = useState('Annual')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!leaveType || !startDate || !endDate || !reason.trim()) {
      setError('Complete all required fields.')
      return
    }
    if (startDate > endDate) {
      setError('Start date must be on or before end date.')
      return
    }
    if (reason.trim().length > 1000) {
      setError('Reason must be no more than 1,000 characters.')
      return
    }

    try {
      await onSubmit({
        leaveType,
        startDate,
        endDate,
        reason: reason.trim(),
      })
    } catch (requestError) {
      setError(requestError.message || 'Unable to submit your leave request.')
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit} noValidate>
      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
          {error}
        </p>
      )}
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="leave-type">
          Leave type
        </label>
        <select
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          id="leave-type"
          onChange={(event) => setLeaveType(event.target.value)}
          required
          value={leaveType}
        >
          {LEAVE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="leave-start-date">
            Start date
          </label>
          <input
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            id="leave-start-date"
            onChange={(event) => setStartDate(event.target.value)}
            required
            type="date"
            value={startDate}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="leave-end-date">
            End date
          </label>
          <input
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            id="leave-end-date"
            min={startDate || undefined}
            onChange={(event) => setEndDate(event.target.value)}
            required
            type="date"
            value={endDate}
          />
        </div>
      </div>
      <p className="text-sm text-slate-500">
        Calendar days requested: <strong className="text-slate-700">{getCalendarDays(startDate, endDate)}</strong>
        {' '} (weekends included)
      </p>

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="leave-reason">
          Reason
        </label>
        <textarea
          className="min-h-32 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          id="leave-reason"
          maxLength={1000}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Provide a brief reason for your request."
          required
          value={reason}
        />
        <p className="mt-1 text-right text-xs text-slate-500">{reason.length}/1000</p>
      </div>

      <button
        className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-wait disabled:opacity-60"
        disabled={saving}
        type="submit"
      >
        {saving ? 'Submitting…' : 'Submit leave request'}
      </button>
    </form>
  )
}
