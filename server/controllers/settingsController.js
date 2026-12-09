import Employee from '../models/Employee.js'
import OrganizationSettings from '../models/OrganizationSettings.js'
import User from '../models/User.js'
import { sendApiError } from '../utils/http.js'
import { isValidEmail, normalizeEmail } from '../utils/validation.js'

const PROFILE_FIELDS = new Set(['name', 'phone', 'address'])
const PREFERENCE_FIELDS = new Set(['dateFormat', 'timeFormat', 'compactMode'])
const NOTIFICATION_FIELDS = new Set(['leaveUpdates', 'attendanceReminders', 'payrollUpdates'])
const ORGANIZATION_FIELDS = new Set(['organizationName', 'contactEmail', 'phone', 'address'])
const DATE_FORMATS = new Set(['MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy'])
const TIME_FORMATS = new Set(['12-hour', '24-hour'])
const MAX_PROFILE_PHOTO_SIZE = 1024 * 1024

const sendError = sendApiError

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasUnexpectedFields(body, allowedFields) {
  return Object.keys(body).some((field) => !allowedFields.has(field))
}

function isValidPhone(value) {
  return value === '' || (
    /^[+]?[\d\s().-]{7,30}$/.test(value)
    && (value.match(/\d/g) || []).length >= 7
  )
}

function publicProfile(user, employee) {
  return {
    user: {
      id: user.id ?? user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      phone: employee?.phone ?? user.phone ?? '',
      address: employee?.address ?? user.address ?? '',
      hasProfilePhoto: Boolean(user.profilePhotoContentType),
      createdAt: user.createdAt,
    },
    employee: employee ? {
      employeeId: employee.employeeId,
      department: employee.department,
      designation: employee.designation,
      joiningDate: employee.joiningDate,
      employmentStatus: employee.employmentStatus,
    } : null,
  }
}

export async function getProfile(request, response) {
  const user = await User.findById(request.auth.userId)
    .select('name email role status phone address createdAt +profilePhotoContentType')
    .lean()
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')

  const employee = await Employee.findOne({ user: request.auth.userId })
    .select('employeeId department designation joiningDate phone address employmentStatus')
    .populate('department', 'name')
    .lean()

  return response.status(200).json({
    success: true,
    data: publicProfile(user, employee),
    message: 'Profile loaded.',
  })
}

export async function updateProfile(request, response) {
  const body = request.body
  if (!isPlainObject(body) || hasUnexpectedFields(body, PROFILE_FIELDS)) {
    return sendError(response, 400, 'INVALID_PROFILE', 'Only name, phone, and address can be updated.')
  }

  const updates = {}
  if (Object.hasOwn(body, 'name')) {
    if (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 100) {
      return sendError(response, 400, 'INVALID_NAME', 'Name must contain 2 to 100 characters.')
    }
    updates.name = body.name.trim()
  }
  if (Object.hasOwn(body, 'phone')) {
    if (typeof body.phone !== 'string' || body.phone.trim().length > 30 || !isValidPhone(body.phone.trim())) {
      return sendError(response, 400, 'INVALID_PHONE', 'Enter a valid phone number.')
    }
    updates.phone = body.phone.trim()
  }
  if (Object.hasOwn(body, 'address')) {
    if (typeof body.address !== 'string' || body.address.trim().length > 500) {
      return sendError(response, 400, 'INVALID_ADDRESS', 'Address must be 500 characters or fewer.')
    }
    updates.address = body.address.trim()
  }
  if (Object.keys(updates).length === 0) {
    return sendError(response, 400, 'EMPTY_PROFILE_UPDATE', 'Provide at least one profile field to update.')
  }

  const user = await User.findById(request.auth.userId)
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')

  const employee = await Employee.findOne({ user: request.auth.userId })
  if (employee && Object.hasOwn(updates, 'phone')) {
    if (!updates.phone) return sendError(response, 400, 'INVALID_PHONE', 'Employee phone number is required.')
    employee.phone = updates.phone
  } else if (Object.hasOwn(updates, 'phone')) {
    user.phone = updates.phone
  }
  if (employee && Object.hasOwn(updates, 'address')) employee.address = updates.address
  else if (Object.hasOwn(updates, 'address')) user.address = updates.address
  if (Object.hasOwn(updates, 'name')) user.name = updates.name

  if (employee && (Object.hasOwn(updates, 'phone') || Object.hasOwn(updates, 'address'))) {
    await employee.save()
  }
  await user.save()

  return response.status(200).json({
    success: true,
    data: {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        phone: employee?.phone ?? user.phone ?? '',
        address: employee?.address ?? user.address ?? '',
      },
    },
    message: 'Profile updated.',
  })
}

function getImageType(buffer) {
  if (
    buffer.length >= 3
    && buffer[0] === 0xff
    && buffer[1] === 0xd8
    && buffer[2] === 0xff
  ) return 'image/jpeg'

  if (
    buffer.length >= 8
    && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return 'image/png'

  if (
    buffer.length >= 12
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP'
  ) return 'image/webp'

  return null
}

export async function getProfilePhoto(request, response) {
  const user = await User.findById(request.auth.userId)
    .select('+profilePhoto +profilePhotoContentType')
  if (!user?.profilePhoto || !user.profilePhotoContentType) {
    return sendError(response, 404, 'PROFILE_PHOTO_NOT_FOUND', 'No profile photo has been uploaded.')
  }

  response.set({
    'Cache-Control': 'private, no-store',
    'Content-Type': user.profilePhotoContentType,
    'X-Content-Type-Options': 'nosniff',
  })
  return response.status(200).send(user.profilePhoto)
}

export async function updateProfilePhoto(request, response) {
  if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
    return sendError(response, 400, 'INVALID_PROFILE_PHOTO', 'Upload a JPEG, PNG, or WebP image.')
  }
  if (request.body.length > MAX_PROFILE_PHOTO_SIZE) {
    return sendError(response, 413, 'PROFILE_PHOTO_TOO_LARGE', 'Profile photos must be 1 MB or smaller.')
  }

  const imageType = getImageType(request.body)
  if (!imageType || request.get('Content-Type') !== imageType) {
    return sendError(response, 400, 'INVALID_PROFILE_PHOTO', 'Image content does not match an allowed image type.')
  }

  const user = await User.findById(request.auth.userId).select('+profilePhoto +profilePhotoContentType')
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')
  user.profilePhoto = request.body
  user.profilePhotoContentType = imageType
  await user.save()

  return response.status(200).json({
    success: true,
    data: { hasProfilePhoto: true },
    message: 'Profile photo updated.',
  })
}

export async function deleteProfilePhoto(request, response) {
  const user = await User.findById(request.auth.userId).select('+profilePhoto +profilePhotoContentType')
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')
  user.profilePhoto = undefined
  user.profilePhotoContentType = undefined
  await user.save()
  return response.status(200).json({
    success: true,
    data: { hasProfilePhoto: false },
    message: 'Profile photo removed.',
  })
}

function getUserSettingsQuery(userId) {
  return User.findById(userId).select('preferences notificationPreferences')
}

export async function getPreferences(request, response) {
  const user = await getUserSettingsQuery(request.auth.userId).lean()
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')
  return response.status(200).json({
    success: true,
    data: {
      dateFormat: user.preferences?.dateFormat ?? 'MMM d, yyyy',
      timeFormat: user.preferences?.timeFormat ?? '12-hour',
      compactMode: user.preferences?.compactMode ?? false,
    },
    message: 'Preferences loaded.',
  })
}

export async function updatePreferences(request, response) {
  const body = request.body
  if (
    !isPlainObject(body)
    || hasUnexpectedFields(body, PREFERENCE_FIELDS)
    || Object.keys(body).length !== PREFERENCE_FIELDS.size
    || !DATE_FORMATS.has(body.dateFormat)
    || !TIME_FORMATS.has(body.timeFormat)
    || typeof body.compactMode !== 'boolean'
  ) {
    return sendError(response, 400, 'INVALID_PREFERENCES', 'Choose supported date/time formats and a boolean compact-mode value.')
  }

  const user = await User.findById(request.auth.userId)
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')
  user.preferences = body
  await user.save()
  return response.status(200).json({
    success: true,
    data: user.preferences,
    message: 'Preferences updated.',
  })
}

export async function getNotificationPreferences(request, response) {
  const user = await getUserSettingsQuery(request.auth.userId).lean()
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')
  return response.status(200).json({
    success: true,
    data: {
      leaveUpdates: user.notificationPreferences?.leaveUpdates ?? true,
      attendanceReminders: user.notificationPreferences?.attendanceReminders ?? true,
      payrollUpdates: user.notificationPreferences?.payrollUpdates ?? true,
    },
    message: 'Notification preferences loaded.',
  })
}

export async function updateNotificationPreferences(request, response) {
  const body = request.body
  if (
    !isPlainObject(body)
    || hasUnexpectedFields(body, NOTIFICATION_FIELDS)
    || Object.keys(body).length !== NOTIFICATION_FIELDS.size
    || [...NOTIFICATION_FIELDS].some((field) => typeof body[field] !== 'boolean')
  ) {
    return sendError(response, 400, 'INVALID_NOTIFICATION_PREFERENCES', 'Each notification preference must be a boolean.')
  }

  const user = await User.findById(request.auth.userId)
  if (!user) return sendError(response, 404, 'PROFILE_NOT_FOUND', 'User profile not found.')
  user.notificationPreferences = body
  await user.save()
  return response.status(200).json({
    success: true,
    data: user.notificationPreferences,
    message: 'Notification preferences updated.',
  })
}

export async function getOrganizationSettings(_request, response) {
  const settings = await OrganizationSettings.findOne({ key: 'default' }).lean()
  return response.status(200).json({
    success: true,
    data: settings ? {
      organizationName: settings.organizationName,
      contactEmail: settings.contactEmail,
      phone: settings.phone,
      address: settings.address,
      updatedAt: settings.updatedAt,
    } : null,
    message: 'Organization settings loaded.',
  })
}

export async function updateOrganizationSettings(request, response) {
  const body = request.body
  if (
    !isPlainObject(body)
    || hasUnexpectedFields(body, ORGANIZATION_FIELDS)
    || Object.keys(body).length !== ORGANIZATION_FIELDS.size
  ) {
    return sendError(response, 400, 'INVALID_ORGANIZATION_SETTINGS', 'Provide the organization name, contact email, phone, and address.')
  }

  const organizationName = typeof body.organizationName === 'string' ? body.organizationName.trim() : ''
  const contactEmail = normalizeEmail(body.contactEmail)
  const phone = typeof body.phone === 'string' ? body.phone.trim() : null
  const address = typeof body.address === 'string' ? body.address.trim() : null

  if (organizationName.length < 2 || organizationName.length > 120) {
    return sendError(response, 400, 'INVALID_ORGANIZATION_NAME', 'Organization name must contain 2 to 120 characters.')
  }
  if (typeof body.contactEmail !== 'string' || (contactEmail && !isValidEmail(contactEmail))) {
    return sendError(response, 400, 'INVALID_ORGANIZATION_EMAIL', 'Enter a valid contact email address or leave it blank.')
  }
  if (phone === null || phone.length > 30 || !isValidPhone(phone)) {
    return sendError(response, 400, 'INVALID_ORGANIZATION_PHONE', 'Enter a valid contact phone number.')
  }
  if (address === null || address.length > 500) {
    return sendError(response, 400, 'INVALID_ORGANIZATION_ADDRESS', 'Organization address must be 500 characters or fewer.')
  }

  const settings = await OrganizationSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $set: { organizationName, contactEmail, phone, address },
      $setOnInsert: { key: 'default' },
    },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  ).lean()
  return response.status(200).json({
    success: true,
    data: {
      organizationName: settings.organizationName,
      contactEmail: settings.contactEmail,
      phone: settings.phone,
      address: settings.address,
      updatedAt: settings.updatedAt,
    },
    message: 'Organization settings updated.',
  })
}