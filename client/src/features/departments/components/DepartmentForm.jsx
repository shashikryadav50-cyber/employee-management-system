import { LoaderCircle, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  createDepartment,
  loadDepartmentHeads,
  updateDepartment,
} from '../services/departmentApi.js'

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to save department. Please try again.'
}

export default function DepartmentForm({ department, onClose, onSaved }) {
  const [users, setUsers] = useState([])
  const [name, setName] = useState(department?.name || '')
  const [description, setDescription] = useState(department?.description || '')
  const [departmentHead, setDepartmentHead] = useState(department?.departmentHead?._id || '')
  const [status, setStatus] = useState(department?.status || 'Active')
  const [error, setError] = useState('')
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    loadDepartmentHeads()
      .then((response) => {
        if (active) setUsers(response.data.data.users)
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.error?.message
            || 'Unable to load department head options.')
        }
      })
      .finally(() => {
        if (active) setLoadingUsers(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Department name is required.')
      return
    }
    if (trimmedName.length > 100) {
      setError('Department name must be 100 characters or fewer.')
      return
    }
    if (description.length > 1000) {
      setError('Description must be 1,000 characters or fewer.')
      return
    }

    setSaving(true)
    const values = {
      name: trimmedName,
      description: description.trim(),
      departmentHead: departmentHead || null,
      status,
    }
    try {
      if (department) {
        await updateDepartment(department._id, values)
      } else {
        await createDepartment(values)
      }
      onSaved(department ? 'Department updated.' : 'Department created.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <section
        aria-labelledby="department-form-title"
        aria-modal="true"
        className="w-full max-w-xl rounded-2xl bg-white shadow-xl"
        role="dialog"
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900" id="department-form-title">
              {department ? 'Edit department' : 'Add department'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">Enter the department details below.</p>
          </div>
          <button
            aria-label="Close form"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            onClick={onClose}
            type="button"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form className="space-y-5 px-6 py-5" onSubmit={handleSubmit}>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="department-name">
              Department name <span className="text-red-600">*</span>
            </label>
            <input
              autoFocus
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              id="department-name"
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="department-description">
              Description
            </label>
            <textarea
              className="min-h-24 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              id="department-description"
              maxLength={1000}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="A short overview of this department"
              value={description}
            />
            <p className="mt-1 text-right text-xs text-slate-400">{description.length}/1,000</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="department-head">
                Department head
              </label>
              <select
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                disabled={loadingUsers}
                id="department-head"
                onChange={(event) => setDepartmentHead(event.target.value)}
                value={departmentHead}
              >
                <option value="">{loadingUsers ? 'Loading users…' : 'No department head'}</option>
                {users.map((user) => (
                  <option key={user._id} value={user._id}>
                    {user.name} · {user.role}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="department-status">
                Status
              </label>
              <select
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                id="department-status"
                onChange={(event) => setStatus(event.target.value)}
                value={status}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-wait disabled:opacity-60"
              disabled={saving || loadingUsers}
              type="submit"
            >
              {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {saving ? 'Saving…' : department ? 'Save changes' : 'Create department'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
