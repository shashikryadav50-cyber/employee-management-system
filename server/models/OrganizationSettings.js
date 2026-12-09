/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines organization-wide display and contact settings.
 */
import mongoose from 'mongoose'

const organizationSettingsSchema = new mongoose.Schema({
  key: {
    type: String,
    default: 'default',
    unique: true,
    immutable: true,
  },
  organizationName: {
    type: String,
    trim: true,
    minlength: 2,
    maxlength: 120,
    required: true,
  },
  contactEmail: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 254,
    default: '',
  },
  phone: {
    type: String,
    trim: true,
    maxlength: 30,
    default: '',
  },
  address: {
    type: String,
    trim: true,
    maxlength: 500,
    default: '',
  },
}, {
  timestamps: true,
})

const OrganizationSettings = mongoose.model('OrganizationSettings', organizationSettingsSchema)

export default OrganizationSettings
