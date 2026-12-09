import { X } from 'lucide-react'

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(value || 0)
}

function formatDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—'
}

function SalaryRow({ label, value, total = false }) {
  return (
    <div className={`flex items-center justify-between gap-4 py-2.5 ${total ? 'border-t border-slate-200 font-semibold text-slate-900' : 'text-slate-600'}`}>
      <span>{label}</span>
      <span className="whitespace-nowrap">{formatCurrency(value)}</span>
    </div>
  )
}

export default function SalaryStructureDetails({ structure, onClose }) {
  const employee = structure.employee
  const calculations = structure.calculations
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <section
        aria-labelledby="salary-details-title"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900" id="salary-details-title">Salary structure details</h2>
            <p className="mt-1 text-sm text-slate-500">
              {employee?.user?.name || 'Unknown employee'} · {employee?.employeeId || '—'}
            </p>
          </div>
          <button aria-label="Close salary details" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={onClose} type="button">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-5 px-6 py-5">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-slate-500">Department</dt><dd className="mt-1 font-medium text-slate-900">{employee?.department?.name || '—'}</dd></div>
            <div><dt className="text-slate-500">Effective from</dt><dd className="mt-1 font-medium text-slate-900">{formatDate(structure.effectiveFrom)}</dd></div>
            <div><dt className="text-slate-500">Employment status</dt><dd className="mt-1 font-medium text-slate-900">{employee?.employmentStatus || '—'}</dd></div>
            <div><dt className="text-slate-500">Salary structure status</dt><dd className="mt-1 font-medium text-slate-900">{structure.status}</dd></div>
          </dl>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
            <SalaryRow label="Basic salary" value={structure.basicSalary} />
            <SalaryRow label="House rent allowance" value={structure.houseRentAllowance} />
            <SalaryRow label="Medical allowance" value={structure.medicalAllowance} />
            <SalaryRow label="Travel allowance" value={structure.travelAllowance} />
            <SalaryRow label="Other allowances" value={structure.otherAllowances} />
            <SalaryRow label="Total allowances" value={calculations.totalAllowances} total />
            <SalaryRow label="Gross salary" value={calculations.grossSalary} total />
            <SalaryRow label="Provident fund deduction" value={structure.providentFundDeduction} />
            <SalaryRow label="Professional tax" value={structure.professionalTax} />
            <SalaryRow label="Other deductions" value={structure.otherDeductions} />
            <SalaryRow label="Total deductions" value={calculations.totalDeductions} total />
            <SalaryRow label="Net salary" value={calculations.netSalary} total />
          </div>
          <p className="text-xs leading-5 text-slate-500">
            Salary totals are calculated from the component values. Existing monthly payroll records remain saved as snapshots.
          </p>
        </div>
        <div className="flex justify-end border-t border-slate-100 px-6 py-4">
          <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" onClick={onClose} type="button">Close</button>
        </div>
      </section>
    </div>
  )
}
