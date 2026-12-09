import { AlertCircle, ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import DashboardStatCard from '../../../shared/components/DashboardStatCard.jsx'
import PayrollDetailsModal from '../components/PayrollDetailsModal.jsx'
import PayrollTable from '../components/PayrollTable.jsx'
import { getMySalary } from '../services/salaryApi.js'

const PAGE_SIZE = 10

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to load your salary information. Please try again.'
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(value || 0)
}

function SalaryBreakdown({ structure }) {
  const rows = [
    ['Basic salary', structure.basicSalary],
    ['House rent allowance', structure.houseRentAllowance],
    ['Medical allowance', structure.medicalAllowance],
    ['Travel allowance', structure.travelAllowance],
    ['Other allowances', structure.otherAllowances],
    ['Total allowances', structure.calculations.totalAllowances],
    ['Gross salary', structure.calculations.grossSalary],
    ['Provident fund deduction', structure.providentFundDeduction],
    ['Professional tax', structure.professionalTax],
    ['Other deductions', structure.otherDeductions],
    ['Total deductions', structure.calculations.totalDeductions],
    ['Net salary', structure.calculations.netSalary],
  ]
  return (
    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-4">
      {rows.map(([label, amount]) => (
        <div className="flex items-center justify-between gap-4 py-2.5 text-sm" key={label}>
          <span className="text-slate-600">{label}</span>
          <span className="whitespace-nowrap font-medium text-slate-900">{formatCurrency(amount)}</span>
        </div>
      ))}
    </div>
  )
}

export default function MySalaryPage() {
  const [salaryData, setSalaryData] = useState(null)
  const [selectedPayroll, setSelectedPayroll] = useState(null)
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 })
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    getMySalary({ page, limit: PAGE_SIZE })
      .then((response) => {
        if (!active) return
        setSalaryData(response.data.data)
        setPagination(response.data.data.pagination)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [page, reloadKey])

  function retry() {
    setError('')
    setLoading(true)
    setReloadKey((key) => key + 1)
  }

  const totalPages = Math.max(1, pagination.totalPages)
  const currentSalary = salaryData?.currentSalaryStructure

  return (
    <div>
      <div className="mb-7">
        <p className="text-sm font-semibold text-brand-700">Compensation</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">My Salary</h1>
        <p className="mt-2 text-sm text-slate-600">View your current salary structure, monthly payroll history, and salary slips.</p>
      </div>

      {error && (
        <div className="mb-6 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
          <div className="flex-1"><p className="text-sm text-red-800">{error}</p><button className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-red-800" onClick={retry} type="button"><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />Try again</button></div>
        </div>
      )}

      {loading && !salaryData ? (
        <div className="flex min-h-64 items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-600" role="status" aria-live="polite"><LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />Loading your salary information…</div>
      ) : !error && salaryData && (
        <>
          {currentSalary ? (
            <section aria-labelledby="current-salary-heading" className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900" id="current-salary-heading">Current salary structure</h2>
                <p className="mt-1 text-sm text-slate-500">Effective from {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(currentSalary.effectiveFrom))}. Amounts are monthly and shown in INR.</p>
              </div>
              <section aria-label="Current monthly salary summary" className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <DashboardStatCard description="Fixed monthly base pay" icon={Wallet} label="Basic salary" tone="blue" value={formatCurrency(currentSalary.basicSalary)} />
                <DashboardStatCard description="Basic salary plus allowances" icon={Wallet} label="Gross salary" tone="green" value={formatCurrency(currentSalary.calculations.grossSalary)} />
                <DashboardStatCard description="Provident fund, tax, and other deductions" icon={Wallet} label="Total deductions" tone="amber" value={formatCurrency(currentSalary.calculations.totalDeductions)} />
                <DashboardStatCard description="Calculated monthly salary after deductions" icon={Wallet} label="Net salary" tone="blue" value={formatCurrency(currentSalary.calculations.netSalary)} />
              </section>
              <SalaryBreakdown structure={currentSalary} />
            </section>
          ) : (
            <div className="mb-8 flex min-h-40 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Wallet className="h-5 w-5" aria-hidden="true" /></span>
              <h2 className="mt-4 text-sm font-semibold text-slate-900">No current salary structure</h2>
              <p className="mt-1 max-w-md text-sm text-slate-500">Your salary information will appear here once a salary structure is assigned.</p>
            </div>
          )}

          {salaryData.salaryHistory.length > 1 && (
            <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold text-slate-900">Salary structure history</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr><th className="py-3 pr-4">Effective from</th><th className="py-3 pr-4">Gross</th><th className="py-3 pr-4">Net</th><th className="py-3">Status</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {salaryData.salaryHistory.map((structure) => (
                      <tr key={structure._id}>
                        <td className="whitespace-nowrap py-3 pr-4 text-slate-700">{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(structure.effectiveFrom))}</td>
                        <td className="whitespace-nowrap py-3 pr-4 text-slate-700">{formatCurrency(structure.calculations.grossSalary)}</td>
                        <td className="whitespace-nowrap py-3 pr-4 font-medium text-slate-900">{formatCurrency(structure.calculations.netSalary)}</td>
                        <td className="py-3 text-slate-600">{structure.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h2 className="font-semibold text-slate-900">Monthly payroll history</h2>
              <p className="mt-1 text-sm text-slate-500">Generated payroll records and their recorded status.</p>
            </div>
            {loading ? (
              <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-600" role="status" aria-live="polite"><LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />Loading payroll history…</div>
            ) : salaryData.payroll.length === 0 ? (
              <div className="flex min-h-48 items-center justify-center px-6 text-center text-sm text-slate-500">No payroll history is available yet.</div>
            ) : (
              <>
                <PayrollTable payroll={salaryData.payroll} onView={setSelectedPayroll} showEmployee={false} />
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4">
                  <p className="text-sm text-slate-500">Showing {Math.min((page - 1) * PAGE_SIZE + 1, pagination.total)}–{Math.min(page * PAGE_SIZE, pagination.total)} of {pagination.total}</p>
                  <div className="flex items-center gap-2">
                    <button aria-label="Previous page" className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40" disabled={page <= 1} onClick={() => { setLoading(true); setPage((current) => current - 1) }} type="button"><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
                    <span className="px-2 text-sm text-slate-600">Page {page} of {totalPages}</span>
                    <button aria-label="Next page" className="rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-40" disabled={page >= totalPages} onClick={() => { setLoading(true); setPage((current) => current + 1) }} type="button"><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}

      {selectedPayroll && <PayrollDetailsModal onClose={() => setSelectedPayroll(null)} payroll={selectedPayroll} />}
    </div>
  )
}
