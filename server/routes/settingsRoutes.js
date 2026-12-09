import express, { Router } from 'express'
import {
  deleteProfilePhoto,
  getNotificationPreferences,
  getOrganizationSettings,
  getPreferences,
  getProfile,
  getProfilePhoto,
  updateNotificationPreferences,
  updateOrganizationSettings,
  updatePreferences,
  updateProfile,
  updateProfilePhoto,
} from '../controllers/settingsController.js'
import {
  authenticate,
  authorizeRoles,
  requirePasswordChangeComplete,
  verifyCsrf,
} from '../middleware/authMiddleware.js'

const router = Router()
const profilePhotoParser = express.raw({
  type: ['image/jpeg', 'image/png', 'image/webp'],
  limit: '1mb',
})

router.use(authenticate, requirePasswordChangeComplete)

router.get('/profile', getProfile)
router.put('/profile', verifyCsrf, updateProfile)
router.get('/profile/photo', getProfilePhoto)
router.put('/profile/photo', verifyCsrf, profilePhotoParser, updateProfilePhoto)
router.delete('/profile/photo', verifyCsrf, deleteProfilePhoto)

router.get('/preferences', getPreferences)
router.put('/preferences', verifyCsrf, updatePreferences)
router.get('/notifications', getNotificationPreferences)
router.put('/notifications', verifyCsrf, updateNotificationPreferences)

router.get('/organization', getOrganizationSettings)
router.put('/organization', verifyCsrf, authorizeRoles('Admin'), updateOrganizationSettings)

export default router
