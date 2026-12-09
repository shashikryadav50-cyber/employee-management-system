/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines department records and uniqueness rules.
 */
import mongoose from 'mongoose'
import { ACCOUNT_STATUSES } from '../utils/validation.js'

const departmentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 100,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: '',
  },
  departmentHead: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  status: {
    type: String,
    enum: ACCOUNT_STATUSES,
    default: 'Active',
    required: true,
  },
}, {
  timestamps: true,
})

departmentSchema.index(
  { name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
)
departmentSchema.index({ status: 1 })

const Department = mongoose.model('Department', departmentSchema)

export default Department
