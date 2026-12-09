import { Eye } from 'lucide-react'

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(value || 0)
}

function formatMonth(month, year) {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)))
}

function formatDate(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : '—'
}

function PayrollStatus({ status }) {
  const style = status === 'Paid'
    ? 'bg-emerald-50 text-emerald-700'
    : status === 'On Hold'
      ? 'bg-amber-50 text-amber-800'
      : 'bg-slate-100 text-slate-700'
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{status}</span>
}

export default function PayrollTable({ payroll, onView, showEmployee = true }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] text-left text-sm">
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            {showEmployee && <th className="px-4 py-3.5">Employee</th>}
            <th className="px-4 py-3.5">Period</th>
            {showEmployee && <th className="px-4 py-3.5">Department</th>}
            <th className="px-4 py-3.5 text-right">Gross salary</th>
            <th className="px-4 py-3.5 text-right">Deductions</th>
            <th className="px-4 py-3.5 text-right">Net salary</th>
            <th className="px-4 py-3.5">Status</th>
            <th className="px-4 py-3.5">Payment date</th>
            <th className="px-4 py-3.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {payroll.map((record) => (
            <tr className="hover:bg-slate-50/70" key={record._id}>
              {showEmployee && (
                <td className="px-4 py-4">
                  <p className="font-semibold text-slate-900">{record.employee?.user?.name || 'Unknown employee'}</p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">{record.employee?.employeeId || '—'}</p>
                </td>
              )}
              <td className="whitespace-nowrap px-4 py-4 font-medium text-slate-800">
                {formatMonth(record.month, record.year)}
              </td>
              {showEmployee && <td className="px-4 py-4 text-slate-700">{record.employee?.department?.name || '—'}</td>}
              <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">{formatCurrency(record.grossSalary)}</td>
              <td className="whitespace-nowrap px-4 py-4 text-right text-slate-700">{formatCurrency(record.totalDeductions)}</td>
              <td className="whitespace-nowrap px-4 py-4 text-right font-semibold text-slate-900">{formatCurrency(record.netSalary)}</td>
              <td className="px-4 py-4"><PayrollStatus status={record.status} /></td>
              <td className="whitespace-nowrap px-4 py-4 text-slate-600">{formatDate(record.paymentDate)}</td>
              <td className="px-4 py-4">
                <div className="flex justify-end">
                  <button
                    aria-label={`View payroll for ${record.employee?.user?.name || 'employee'}`}
                    className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                    onClick={() => onView(record)}
                    type="button"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
