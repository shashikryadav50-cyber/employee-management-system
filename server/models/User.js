/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines user accounts, roles, preferences, and password hashing.
 */
import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import { ACCOUNT_STATUSES, USER_ROLES } from '../utils/validation.js'

const userPreferencesSchema = new mongoose.Schema({
  dateFormat: {
    type: String,
    enum: ['MMM d, yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy'],
    default: 'MMM d, yyyy',
  },
  timeFormat: {
    type: String,
    enum: ['12-hour', '24-hour'],
    default: '12-hour',
  },
  compactMode: {
    type: Boolean,
    default: false,
  },
}, { _id: false })

const notificationPreferencesSchema = new mongoose.Schema({
  leaveUpdates: { type: Boolean, default: true },
  attendanceReminders: { type: Boolean, default: true },
  payrollUpdates: { type: Boolean, default: true },
}, { _id: false })

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: 254,
  },
  password: {
    type: String,
    required: true,
    minlength: 12,
    select: false,
    validate: {
      validator: (value) => Buffer.byteLength(value, 'utf8') <= 72,
      message: 'Password must not exceed 72 UTF-8 bytes.',
    },
  },
  role: {
    type: String,
    enum: USER_ROLES,
    required: true,
  },
  status: {
    type: String,
    enum: ACCOUNT_STATUSES,
    default: 'Active',
    required: true,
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
  profilePhoto: {
    type: Buffer,
    select: false,
  },
  profilePhotoContentType: {
    type: String,
    enum: ['image/jpeg', 'image/png', 'image/webp'],
    select: false,
  },
  preferences: {
    type: userPreferencesSchema,
    default: () => ({}),
  },
  notificationPreferences: {
    type: notificationPreferencesSchema,
    default: () => ({}),
  },
  mustChangePassword: {
    type: Boolean,
    default: false,
  },
  tokenVersion: {
    type: Number,
    default: 0,
    select: false,
  },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, returned) {
      delete returned.password
      delete returned.tokenVersion
      delete returned.profilePhoto
      delete returned.profilePhotoContentType
      delete returned.__v
      return returned
    },
  },
})

userSchema.pre('save', async function hashPassword() {
  if (this.isModified('password')) {
    this.password = await bcrypt.hash(this.password, 12)
  }
})

const User = mongoose.model('User', userSchema)

export default User
