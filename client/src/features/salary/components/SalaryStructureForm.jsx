import { LoaderCircle, X } from 'lucide-react'
import { useState } from 'react'
import {
  createSalaryStructure,
  updateSalaryStructure,
} from '../services/salaryApi.js'

const AMOUNT_FIELDS = [
  ['Basic salary', 'basicSalary'],
  ['House rent allowance', 'houseRentAllowance'],
  ['Medical allowance', 'medicalAllowance'],
  ['Travel allowance', 'travelAllowance'],
  ['Other allowances', 'otherAllowances'],
  ['Provident fund deduction', 'providentFundDeduction'],
  ['Professional tax', 'professionalTax'],
  ['Other deductions', 'otherDeductions'],
]

function getDateValue(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10)
}

function getInitialAmounts(structure) {
  return Object.fromEntries(AMOUNT_FIELDS.map(([, field]) => [
    field,
    structure?.[field] === undefined ? (field === 'basicSalary' ? '' : '0') : String(structure[field]),
  ]))
}

function calculateTotals(values) {
  const amounts = Object.fromEntries(Object.entries(values).map(([field, value]) => [
    field,
    value === '' ? 0 : Number(value),
  ]))
  const totalAllowances = amounts.houseRentAllowance
    + amounts.medicalAllowance
    + amounts.travelAllowance
    + amounts.otherAllowances
  const grossSalary = amounts.basicSalary + totalAllowances
  const totalDeductions = amounts.providentFundDeduction
    + amounts.professionalTax
    + amounts.otherDeductions
  return { totalAllowances, grossSalary, totalDeductions, netSalary: grossSalary - totalDeductions }
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0)
}

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to save the salary structure. Please try again.'
}

export default function SalaryStructureForm({
  structure,
  employees,
  employeesLoading,
  onClose,
  onSaved,
}) {
  const [employee, setEmployee] = useState(structure?.employee?._id || '')
  const [amounts, setAmounts] = useState(() => getInitialAmounts(structure))
  const [effectiveFrom, setEffectiveFrom] = useState(getDateValue(structure?.effectiveFrom))
  const [status, setStatus] = useState(structure?.status || 'Active')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const totals = calculateTotals(amounts)

  function updateAmount(field, value) {
    setAmounts((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!structure && !employee) {
      setError('Select an employee.')
      return
    }
    if (!effectiveFrom) {
      setError('Effective date is required.')
      return
    }
    for (const [label, field] of AMOUNT_FIELDS) {
      if (field === 'basicSalary' && amounts[field] === '') {
        setError('Basic salary is required.')
        return
      }
      const amount = amounts[field] === '' ? 0 : Number(amounts[field])
      if (!Number.isFinite(amount) || amount < 0 || amount > 999999999999) {
        setError(`${label} must be a non-negative amount within the supported range.`)
        return
      }
    }
    if (totals.netSalary < 0) {
      setError('Total deductions cannot exceed gross salary.')
      return
    }

    const values = {
      ...Object.fromEntries(AMOUNT_FIELDS.map(([, field]) => [field, amounts[field] === '' ? 0 : Number(amounts[field])])),
      currency: 'INR',
      effectiveFrom,
      status,
      ...(!structure ? { employee } : {}),
    }

    setSaving(true)
    try {
      if (structure) {
        await updateSalaryStructure(structure._id, values)
      } else {
        await createSalaryStructure(values)
      }
      onSaved(structure ? 'Salary structure updated.' : 'Salary structure created.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <section
        aria-labelledby="salary-form-title"
        aria-modal="true"
        className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl"
        role="dialog"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900" id="salary-form-title">
              {structure ? 'Edit salary structure' : 'Add salary structure'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">Enter monthly salary components in INR.</p>
          </div>
          <button aria-label="Close salary form" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={onClose} type="button">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form className="space-y-5 px-6 py-5" onSubmit={handleSubmit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="salary-employee">Employee <span className="text-red-600">*</span></label>
              <select
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                disabled={Boolean(structure) || employeesLoading}
                id="salary-employee"
                onChange={(event) => setEmployee(event.target.value)}
                required={!structure}
                value={employee}
              >
                <option value="">{employeesLoading ? 'Loading employees…' : 'Select employee'}</option>
                {employees.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.user?.name || 'Unknown employee'} · {item.employeeId} · {item.department?.name || 'No department'}
                    {item.hasActiveSalaryStructure ? ' · has active structure' : ''}
                  </option>
                ))}
                {structure && employee && !employees.some((item) => item._id === employee) && (
                  <option value={employee}>{structure.employee?.user?.name || 'Employee'} · {structure.employee?.employeeId}</option>
                )}
              </select>
              {structure && <p className="mt-1 text-xs text-slate-500">The employee linked to an existing structure cannot be changed.</p>}
            </div>

            {AMOUNT_FIELDS.map(([label, field]) => (
              <div key={field}>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor={`salary-${field}`}>
                  {label}{field === 'basicSalary' && <span className="text-red-600"> *</span>}
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-500">₹</span>
                  <input
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-8 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                    id={`salary-${field}`}
                    max="999999999999"
                    min="0"
                    onChange={(event) => updateAmount(field, event.target.value)}
                    required={field === 'basicSalary'}
                    step="0.01"
                    type="number"
                    value={amounts[field]}
                  />
                </div>
              </div>
            ))}

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="salary-effective-from">Effective from <span className="text-red-600">*</span></label>
              <input
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                id="salary-effective-from"
                onChange={(event) => setEffectiveFrom(event.target.value)}
                required
                type="date"
                value={effectiveFrom}
              />
            </div>
            {structure && (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="salary-structure-status">Status</label>
                <select
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="salary-structure-status"
                  onChange={(event) => setStatus(event.target.value)}
                  value={status}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            )}
          </div>

          <section aria-label="Calculated salary totals" className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <div><p className="text-xs font-medium text-slate-500">Total allowances</p><p className="mt-1 font-semibold text-slate-900">{formatCurrency(totals.totalAllowances)}</p></div>
            <div><p className="text-xs font-medium text-slate-500">Gross salary</p><p className="mt-1 font-semibold text-slate-900">{formatCurrency(totals.grossSalary)}</p></div>
            <div><p className="text-xs font-medium text-slate-500">Total deductions</p><p className="mt-1 font-semibold text-slate-900">{formatCurrency(totals.totalDeductions)}</p></div>
            <div><p className="text-xs font-medium text-slate-500">Net salary</p><p className="mt-1 font-semibold text-slate-900">{formatCurrency(totals.netSalary)}</p></div>
          </section>
          <p className="text-xs leading-5 text-slate-500">Calculated totals are not independently editable. Creating an active structure preserves prior salary history and does not change existing payroll snapshots.</p>

          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{error}</p>}
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">Cancel</button>
            <button className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-wait disabled:opacity-60" disabled={saving || employeesLoading} type="submit">
              {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {saving ? 'Saving…' : structure ? 'Save changes' : 'Create structure'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
