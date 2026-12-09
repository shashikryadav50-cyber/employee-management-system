import { X } from 'lucide-react'
import { useState } from 'react'
import SalarySlip from './SalarySlip.jsx'

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(value || 0)
}

function formatPeriod(month, year) {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)))
}

function formatDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—'
}

const COMPONENTS = [
  ['Basic salary', 'basicSalary'],
  ['House rent allowance', 'houseRentAllowance'],
  ['Medical allowance', 'medicalAllowance'],
  ['Travel allowance', 'travelAllowance'],
  ['Other allowances', 'otherAllowances'],
  ['Total allowances', 'totalAllowances'],
  ['Gross salary', 'grossSalary'],
  ['Provident fund deduction', 'providentFundDeduction'],
  ['Professional tax', 'professionalTax'],
  ['Other deductions', 'otherDeductions'],
  ['Total deductions', 'totalDeductions'],
  ['Net salary', 'netSalary'],
]

export default function PayrollDetailsModal({
  payroll: initialPayroll,
  onClose,
  onUpdateStatus,
  canManage = false,
}) {
  const [payroll, setPayroll] = useState(initialPayroll)
  const [pendingStatus, setPendingStatus] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function confirmStatusChange() {
    setError('')
    setSaving(true)
    try {
      const updated = await onUpdateStatus(payroll._id, pendingStatus)
      setPayroll(updated)
      setPendingStatus('')
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Unable to update payroll status.')
    } finally {
      setSaving(false)
    }
  }

  const employee = payroll.employee
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <section
        aria-labelledby="payroll-details-title"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900" id="payroll-details-title">Payroll details</h2>
            <p className="mt-1 text-sm text-slate-500">
              {employee?.user?.name || 'Employee'} · {employee?.employeeId || '—'} · {formatPeriod(payroll.month, payroll.year)}
            </p>
          </div>
          <button aria-label="Close payroll details" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={onClose} type="button">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-5 px-6 py-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-slate-500">Department</dt><dd className="mt-1 font-medium text-slate-900">{employee?.department?.name || '—'}</dd></div>
            <div><dt className="text-slate-500">Status</dt><dd className="mt-1 font-medium text-slate-900">{payroll.status}</dd></div>
            <div><dt className="text-slate-500">Payment date</dt><dd className="mt-1 font-medium text-slate-900">{formatDate(payroll.paymentDate)}</dd></div>
          </dl>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
            {COMPONENTS.map(([label, field]) => (
              <div className={`flex items-center justify-between gap-4 py-2.5 ${
                ['totalAllowances', 'grossSalary', 'totalDeductions', 'netSalary'].includes(field)
                  ? 'border-t border-slate-200 font-semibold text-slate-900'
                  : 'text-slate-600'
              }`} key={field}>
                <span>{label}</span>
                <span className="whitespace-nowrap">{formatCurrency(payroll[field])}</span>
              </div>
            ))}
          </div>
          {payroll.remarks && (
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <p className="font-medium text-slate-700">Payroll note</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-600">{payroll.remarks}</p>
            </div>
          )}
          {canManage && payroll.status !== 'Paid' && (
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-900">Update payroll record</p>
              {!pendingStatus ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {payroll.status !== 'On Hold' && (
                    <button className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50" onClick={() => setPendingStatus('On Hold')} type="button">Put on hold</button>
                  )}
                  {payroll.status === 'On Hold' && (
                    <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={() => setPendingStatus('Draft')} type="button">Return to draft</button>
                  )}
                  <button className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700" onClick={() => setPendingStatus('Paid')} type="button">Mark as paid</button>
                </div>
              ) : (
                <div className="mt-3 rounded-lg bg-slate-50 p-3">
                  <p className="text-sm text-slate-700">
                    Confirm changing this payroll record to <strong>{pendingStatus}</strong>?
                  </p>
                  <p className="mt-1 text-xs text-slate-500">This records payroll status only; it does not initiate a money transfer.</p>
                  <div className="mt-3 flex justify-end gap-2">
                    <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700" disabled={saving} onClick={() => setPendingStatus('')} type="button">Cancel</button>
                    <button className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={saving} onClick={confirmStatusChange} type="button">{saving ? 'Saving…' : 'Confirm'}</button>
                  </div>
                </div>
              )}
              {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
            </div>
          )}
          <SalarySlip payroll={payroll} />
          <p className="text-xs leading-5 text-slate-500">Payroll is a record of calculated salary. A generated record does not represent a money transfer.</p>
        </div>
        <div className="flex justify-end border-t border-slate-100 px-6 py-4">
          <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">Close</button>
        </div>
      </section>
    </div>
  )
}
