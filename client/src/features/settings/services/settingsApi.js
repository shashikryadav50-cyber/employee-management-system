import api from '../../../shared/services/api.js'

export function getSettingsProfile() {
  return api.get('/settings/profile')
}

export function updateSettingsProfile(payload) {
  return api.put('/settings/profile', payload)
}

export function getProfilePhoto() {
  return api.get('/settings/profile/photo', { responseType: 'blob' })
}

export function uploadProfilePhoto(file) {
  return api.put('/settings/profile/photo', file, {
    headers: { 'Content-Type': file.type },
  })
}

export function deleteProfilePhoto() {
  return api.delete('/settings/profile/photo')
}

export function getPersonalPreferences() {
  return api.get('/settings/preferences')
}

export function updatePersonalPreferences(payload) {
  return api.put('/settings/preferences', payload)
}

export function getNotificationPreferences() {
  return api.get('/settings/notifications')
}

export function updateNotificationPreferences(payload) {
  return api.put('/settings/notifications', payload)
}

export function getOrganizationSettings() {
  return api.get('/settings/organization')
}

export function updateOrganizationSettings(payload) {
  return api.put('/settings/organization', payload)
}
