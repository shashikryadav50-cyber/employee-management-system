import { Download, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { downloadSalarySlip } from '../services/salaryApi.js'

function getErrorMessage(error) {
  return error.response?.data?.error?.message
    || 'Unable to download the salary slip. Please try again.'
}

export default function SalarySlip({ payroll }) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  async function handleDownload() {
    setError('')
    setDownloading(true)
    try {
      await downloadSalarySlip(payroll._id)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div>
      <button
        className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        disabled={downloading}
        onClick={handleDownload}
        type="button"
      >
        {downloading
          ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          : <Download className="h-4 w-4" aria-hidden="true" />}
        {downloading ? 'Preparing…' : 'Download salary slip'}
      </button>
      {error && <p className="mt-2 text-sm text-red-700" role="alert">{error}</p>}
    </div>
  )
}
