import { LoaderCircle } from 'lucide-react'

export default function LoadingState({ label = 'Loading your account' }) {
  return (
    <div
      className="flex min-h-screen items-center justify-center gap-3 text-sm font-medium text-slate-600"
      role="status"
      aria-live="polite"
    >
      <LoaderCircle className="h-5 w-5 animate-spin text-brand-600" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
