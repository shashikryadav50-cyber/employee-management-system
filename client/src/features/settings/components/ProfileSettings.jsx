import { Camera, LoaderCircle, Trash2, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import useAuth from '../../../shared/hooks/useAuth.js'
import {
  deleteProfilePhoto,
  getProfilePhoto,
  getSettingsProfile,
  uploadProfilePhoto,
} from '../services/settingsApi.js'
import {
  SettingsCard,
  SettingsFeedback,
  SettingsLoading,
  settingsButtonClass,
  settingsInputClass,
} from './SettingsFeedback.jsx'

const MAX_PHOTO_BYTES = 1024 * 1024
const PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

function getErrorMessage(error, fallback) {
  return error.response?.data?.error?.message || fallback
}

function formatDate(value, dateFormat) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return '—'
  if (dateFormat === 'dd/MM/yyyy') {
    return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
  }
  if (dateFormat === 'MM/dd/yyyy') {
    return new Intl.DateTimeFormat('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' }).format(date)
  }
  return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

export default function ProfileSettings({ compact = false, dateFormat = 'MMM d, yyyy' }) {
  const { updateProfile } = useAuth()
  const fileInput = useRef(null)
  const [profile, setProfile] = useState(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [photoSaving, setPhotoSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    let objectUrl = ''
    async function loadProfile() {
      try {
        const response = await getSettingsProfile()
        if (!active) return
        setProfile(response.data.data)
        if (response.data.data.user.hasProfilePhoto) {
          const photoResponse = await getProfilePhoto()
          const nextUrl = URL.createObjectURL(photoResponse.data)
          if (active) {
            objectUrl = nextUrl
            setPhotoUrl(nextUrl)
          } else {
            URL.revokeObjectURL(nextUrl)
          }
        }
      } catch (requestError) {
        if (active) setError(getErrorMessage(requestError, 'Unable to load your profile.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadProfile()
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [])

  function updateField(field, value) {
    setProfile((current) => ({
      ...current,
      user: { ...current.user, [field]: value },
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const name = profile.user.name.trim()
    if (name.length < 2 || name.length > 100) {
      setError('Full name must contain 2 to 100 characters.')
      return
    }
    if (profile.user.phone.length > 30) {
      setError('Phone number must be 30 characters or fewer.')
      return
    }
    const phone = profile.user.phone.trim()
    if (profile.employee && !phone) {
      setError('Employee phone number is required.')
      return
    }
    if (
      phone
      && (
        !/^[+]?[\d\s().-]{7,30}$/.test(phone)
        || (phone.match(/\d/g) || []).length < 7
      )
    ) {
      setError('Enter a valid phone number.')
      return
    }
    if (profile.user.address.length > 500) {
      setError('Address must be 500 characters or fewer.')
      return
    }

    setSaving(true)
    try {
      const response = await updateProfile({
        name,
        phone,
        address: profile.user.address.trim(),
      })
      setProfile((current) => ({
        ...current,
        user: { ...current.user, ...response },
      }))
      setSuccess('Profile saved.')
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to save your profile.'))
    } finally {
      setSaving(false)
    }
  }

  async function handlePhotoChange(event) {
    const [file] = event.target.files || []
    event.target.value = ''
    if (!file) return
    setError('')
    setSuccess('')
    if (!PHOTO_TYPES.has(file.type)) {
      setError('Choose a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size === 0 || file.size > MAX_PHOTO_BYTES) {
      setError('Profile photos must be between 1 byte and 1 MB.')
      return
    }

    setPhotoSaving(true)
    try {
      await uploadProfilePhoto(file)
      setProfile((current) => ({
        ...current,
        user: { ...current.user, hasProfilePhoto: true },
      }))
      window.dispatchEvent(new Event('ems:profile-photo-updated'))
      const photoResponse = await getProfilePhoto()
      const nextUrl = URL.createObjectURL(photoResponse.data)
      setPhotoUrl((previousUrl) => {
        if (previousUrl) URL.revokeObjectURL(previousUrl)
        return nextUrl
      })
      setSuccess('Profile photo updated.')
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'The photo may have been saved, but the preview could not be refreshed.'))
    } finally {
      setPhotoSaving(false)
    }
  }

  async function handlePhotoDelete() {
    setError('')
    setSuccess('')
    setPhotoSaving(true)
    try {
      await deleteProfilePhoto()
      setPhotoUrl((previousUrl) => {
        if (previousUrl) URL.revokeObjectURL(previousUrl)
        return ''
      })
      setProfile((current) => ({
        ...current,
        user: { ...current.user, hasProfilePhoto: false },
      }))
      window.dispatchEvent(new Event('ems:profile-photo-updated'))
      setSuccess('Profile photo removed.')
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to remove your profile photo.'))
    } finally {
      setPhotoSaving(false)
    }
  }

  if (loading) return <SettingsLoading label="Loading your profile…" />
  if (!profile) {
    return <SettingsFeedback error={error || 'Your profile is unavailable.'} />
  }

  const { user, employee } = profile
  return (
    <div>
      <SettingsFeedback error={error} success={success} />
      <div className="space-y-5">
        <SettingsCard compact={compact}>
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-50 text-brand-700">
              {photoUrl
                ? <img alt={`${user.name} profile`} className="h-full w-full object-cover" src={photoUrl} />
                : <UserRound className="h-9 w-9" aria-hidden="true" />}
            </div>
            <div className="flex-1">
              <h2 className="font-semibold text-slate-900">Profile photo</h2>
              <p className="mt-1 text-sm text-slate-500">JPEG, PNG, or WebP; maximum size 1 MB.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handlePhotoChange}
                  ref={fileInput}
                  type="file"
                />
                <button
                  className={settingsButtonClass}
                  disabled={photoSaving}
                  onClick={() => fileInput.current?.click()}
                  type="button"
                >
                  {photoSaving
                    ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    : <Camera className="h-4 w-4" aria-hidden="true" />}
                  {photoSaving ? 'Updating…' : 'Upload photo'}
                </button>
                {user.hasProfilePhoto && (
                  <button
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    disabled={photoSaving}
                    onClick={handlePhotoDelete}
                    type="button"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        </SettingsCard>

        <SettingsCard compact={compact}>
          <h2 className="font-semibold text-slate-900">Personal information</h2>
          <form className="mt-5 space-y-5" onSubmit={handleSubmit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="settings-full-name">
                Full name
                <input
                  autoComplete="name"
                  className={settingsInputClass}
                  id="settings-full-name"
                  maxLength={100}
                  minLength={2}
                  onChange={(event) => updateField('name', event.target.value)}
                  required
                  value={user.name}
                />
              </label>
              <label className="text-sm font-medium text-slate-700" htmlFor="settings-email">
                Email address
                <input className={settingsInputClass} id="settings-email" readOnly value={user.email} />
                <span className="mt-1 block text-xs font-normal text-slate-500">Email changes are not enabled for this account.</span>
              </label>
              <label className="text-sm font-medium text-slate-700" htmlFor="settings-phone">
                Phone number
                <input
                  autoComplete="tel"
                  className={settingsInputClass}
                  id="settings-phone"
                  maxLength={30}
                  onChange={(event) => updateField('phone', event.target.value)}
                  type="tel"
                  value={user.phone}
                />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2" htmlFor="settings-address">
                Address
                <textarea
                  autoComplete="street-address"
                  className={`${settingsInputClass} min-h-24 resize-y`}
                  id="settings-address"
                  maxLength={500}
                  onChange={(event) => updateField('address', event.target.value)}
                  rows={3}
                  value={user.address}
                />
              </label>
            </div>
            <div className="flex justify-end">
              <button className={settingsButtonClass} disabled={saving} type="submit">
                {saving && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {saving ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        </SettingsCard>

        <SettingsCard compact={compact}>
          <h2 className="font-semibold text-slate-900">Account and employment</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            {[
              ['Role', user.role],
              ['Account status', user.status],
              ['Employee ID', employee?.employeeId],
              ['Department', employee?.department?.name],
              ['Designation', employee?.designation],
              ['Joining date', formatDate(employee?.joiningDate, dateFormat)],
              ['Employment status', employee?.employmentStatus],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
                <dd className="mt-1 text-sm font-medium text-slate-900">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </SettingsCard>
      </div>
    </div>
  )
}
