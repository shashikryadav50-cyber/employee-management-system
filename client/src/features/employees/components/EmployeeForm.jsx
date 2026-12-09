import { Clipboard, LoaderCircle, RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import {
  createEmployee,
  updateEmployee,
} from '../services/employeeApi.js'

function getErrorMessage(error) {
  return error.response?.data?.error?.message || 'Unable to save employee. Please try again.'
}

function createTemporaryPassword() {
  const bytes = new Uint8Array(24)
  window.crypto.getRandomValues(bytes)
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function getDateValue(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : ''
}

export default function EmployeeForm({ employee, departments, onClose, onSaved }) {
  const [name, setName] = useState(employee?.user?.name || '')
  const [email, setEmail] = useState(employee?.user?.email || '')
  const [department, setDepartment] = useState(employee?.department?._id || '')
  const [designation, setDesignation] = useState(employee?.designation || '')
  const [joiningDate, setJoiningDate] = useState(getDateValue(employee?.joiningDate))
  const [phone, setPhone] = useState(employee?.phone || '')
  const [dateOfBirth, setDateOfBirth] = useState(getDateValue(employee?.dateOfBirth))
  const [gender, setGender] = useState(employee?.gender || '')
  const [address, setAddress] = useState(employee?.address || '')
  const [emergencyName, setEmergencyName] = useState(employee?.emergencyContact?.name || '')
  const [emergencyRelationship, setEmergencyRelationship] = useState(employee?.emergencyContact?.relationship || '')
  const [emergencyPhone, setEmergencyPhone] = useState(employee?.emergencyContact?.phone || '')
  const [employmentStatus, setEmploymentStatus] = useState(employee?.employmentStatus || 'Active')
  const [temporaryPassword, setTemporaryPassword] = useState(() => employee ? '' : createTemporaryPassword())
  const [error, setError] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const departmentOptions = departments.filter((item) => (
    item.status === 'Active' || item._id === employee?.department?._id
  ))

  async function copyTemporaryPassword() {
    try {
      await navigator.clipboard.writeText(temporaryPassword)
      setCopyMessage('Temporary password copied. Share it through a secure channel.')
    } catch {
      setCopyMessage('Clipboard access is unavailable. Select and copy the password manually.')
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setCopyMessage('')

    const trimmedName = name.trim()
    const trimmedEmail = email.trim()
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setError('Full name must be between 2 and 100 characters.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail) || trimmedEmail.length > 254) {
      setError('Enter a valid email address.')
      return
    }
    if (!department) {
      setError('Select an active department.')
      return
    }
    if (!designation.trim() || designation.trim().length > 100) {
      setError('Designation is required and must be 100 characters or fewer.')
      return
    }
    if (!joiningDate) {
      setError('Joining date is required.')
      return
    }
    if (!/^[+()\d\s.-]{7,30}$/.test(phone.trim())) {
      setError('Enter a valid phone number.')
      return
    }
    if (dateOfBirth && dateOfBirth > new Date().toISOString().slice(0, 10)) {
      setError('Date of birth cannot be in the future.')
      return
    }
    if (emergencyPhone.trim() && !/^[+()\d\s.-]{7,30}$/.test(emergencyPhone.trim())) {
      setError('Enter a valid emergency contact phone number.')
      return
    }
    if (!employee && new TextEncoder().encode(temporaryPassword).length < 12) {
      setError('The temporary password must be at least 12 UTF-8 bytes.')
      return
    }
    if (address.length > 500) {
      setError('Address must be 500 characters or fewer.')
      return
    }

    const values = {
      name: trimmedName,
      email: trimmedEmail,
      department,
      designation: designation.trim(),
      joiningDate,
      phone: phone.trim(),
      dateOfBirth: dateOfBirth || null,
      gender: gender || null,
      address: address.trim(),
      emergencyContact: emergencyName || emergencyRelationship || emergencyPhone
        ? {
          name: emergencyName.trim(),
          relationship: emergencyRelationship.trim(),
          phone: emergencyPhone.trim(),
        }
        : null,
      employmentStatus,
    }

    setSaving(true)
    try {
      if (employee) {
        await updateEmployee(employee._id, values)
        onSaved('Employee updated.', false)
      } else {
        await createEmployee({ ...values, temporaryPassword })
        setSaved(true)
        onSaved('Employee created. The temporary password is shown until this dialog is closed.', true)
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <section
        aria-labelledby="employee-form-title"
        aria-modal="true"
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl"
        role="dialog"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-100 bg-white px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900" id="employee-form-title">
              {saved ? 'Employee account created' : employee ? 'Edit employee' : 'Add employee'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {saved ? 'Share this one-time password securely with the employee.' : 'Enter the employee profile and employment details.'}
            </p>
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

        {saved ? (
          <div className="space-y-5 px-6 py-6">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-sm font-semibold text-emerald-900">Employee created successfully</p>
              <p className="mt-1 text-sm text-emerald-800">
                The password is not returned by the API or stored as plaintext. It is generated in this browser and will be cleared when you close this dialog.
              </p>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="temporary-password-copy">
                One-time temporary password
              </label>
              <div className="flex gap-2">
                <input
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 font-mono text-sm text-slate-900"
                  id="temporary-password-copy"
                  readOnly
                  value={temporaryPassword}
                />
                <button
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  onClick={copyTemporaryPassword}
                  type="button"
                >
                  <Clipboard className="h-4 w-4" aria-hidden="true" />
                  Copy
                </button>
              </div>
              {copyMessage && <p className="mt-2 text-sm text-slate-600" role="status">{copyMessage}</p>}
            </div>
            <p className="text-sm text-slate-600">
              The employee must change this password at first sign-in. Deliver it separately through an approved secure channel.
            </p>
            <div className="flex justify-end border-t border-slate-100 pt-4">
              <button
                className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                onClick={onClose}
                type="button"
              >
                Close and clear password
              </button>
            </div>
          </div>
        ) : (
          <form className="space-y-5 px-6 py-5" onSubmit={handleSubmit}>
            {!employee && (
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <p className="text-sm font-semibold text-slate-900">Secure temporary password</p>
                <p className="mt-1 text-sm text-slate-600">
                  Generated locally. It is hashed by the existing User model and must be changed on first sign-in.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-800">
                    {temporaryPassword}
                  </code>
                  <button
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    onClick={() => setTemporaryPassword(createTemporaryPassword())}
                    type="button"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Generate new
                  </button>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-name">Full name *</label>
                <input
                  autoFocus
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-name"
                  maxLength={100}
                  onChange={(event) => setName(event.target.value)}
                  required
                  value={name}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-email">Email *</label>
                <input
                  autoComplete="email"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-email"
                  maxLength={254}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-department">Department *</label>
                <select
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-department"
                  onChange={(event) => setDepartment(event.target.value)}
                  required
                  value={department}
                >
                  <option value="">Select a department</option>
                  {departmentOptions.map((item) => (
                    <option key={item._id} value={item._id}>
                      {item.name}{item.status === 'Inactive' ? ' (current, inactive)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-designation">Designation *</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-designation"
                  maxLength={100}
                  onChange={(event) => setDesignation(event.target.value)}
                  required
                  value={designation}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-joining-date">Joining date *</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-joining-date"
                  onChange={(event) => setJoiningDate(event.target.value)}
                  required
                  type="date"
                  value={joiningDate}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-phone">Phone number *</label>
                <input
                  autoComplete="tel"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-phone"
                  maxLength={30}
                  onChange={(event) => setPhone(event.target.value)}
                  required
                  type="tel"
                  value={phone}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-dob">Date of birth</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-dob"
                  onChange={(event) => setDateOfBirth(event.target.value)}
                  type="date"
                  value={dateOfBirth}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-gender">Gender</label>
                <select
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-gender"
                  onChange={(event) => setGender(event.target.value)}
                  value={gender}
                >
                  <option value="">Not specified</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-status">Employment status</label>
                <select
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="employee-status"
                  onChange={(event) => setEmploymentStatus(event.target.value)}
                  value={employmentStatus}
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="On Leave">On Leave</option>
                  <option value="Terminated">Terminated</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="employee-address">Address</label>
              <textarea
                className="min-h-20 w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                id="employee-address"
                maxLength={500}
                onChange={(event) => setAddress(event.target.value)}
                value={address}
              />
            </div>

            <fieldset className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-3">
              <legend className="px-1 text-sm font-medium text-slate-700">Emergency contact (optional)</legend>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600" htmlFor="emergency-name">Name</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="emergency-name"
                  maxLength={100}
                  onChange={(event) => setEmergencyName(event.target.value)}
                  value={emergencyName}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600" htmlFor="emergency-relationship">Relationship</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="emergency-relationship"
                  maxLength={50}
                  onChange={(event) => setEmergencyRelationship(event.target.value)}
                  value={emergencyRelationship}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-600" htmlFor="emergency-phone">Phone</label>
                <input
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                  id="emergency-phone"
                  maxLength={30}
                  onChange={(event) => setEmergencyPhone(event.target.value)}
                  value={emergencyPhone}
                />
              </div>
            </fieldset>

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
                disabled={saving}
                type="submit"
              >
                {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {saving ? 'Saving…' : employee ? 'Save changes' : 'Create employee'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}
