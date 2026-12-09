/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines employment profiles linked to users and departments.
 */
import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'

const EMPLOYMENT_STATUSES = Object.freeze(['Active', 'Inactive', 'On Leave', 'Terminated'])
const GENDERS = Object.freeze(['Female', 'Male', 'Non-binary', 'Other', 'Prefer not to say'])

const emergencyContactSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 100 },
  relationship: { type: String, trim: true, maxlength: 50 },
  phone: { type: String, trim: true, maxlength: 30 },
}, { _id: false })

const employeeSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  },
  employeeId: {
    type: String,
    required: true,
    unique: true,
    immutable: true,
  },
  department: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    required: true,
  },
  designation: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 100,
  },
  joiningDate: {
    type: Date,
    required: true,
  },
  phone: {
    type: String,
    required: true,
    trim: true,
    maxlength: 30,
  },
  dateOfBirth: {
    type: Date,
    default: null,
  },
  gender: {
    type: String,
    enum: [...GENDERS, null],
    default: null,
  },
  address: {
    type: String,
    trim: true,
    maxlength: 500,
    default: '',
  },
  emergencyContact: {
    type: emergencyContactSchema,
    default: null,
  },
  employmentStatus: {
    type: String,
    enum: EMPLOYMENT_STATUSES,
    default: 'Active',
    required: true,
  },
  leaveBalanceVersion: {
    type: Number,
    default: 0,
    select: false,
  },
}, {
  timestamps: true,
})

employeeSchema.pre('validate', function generateEmployeeId() {
  if (this.isNew && !this.employeeId) {
    this.employeeId = `EMP-${randomBytes(12).toString('hex').toUpperCase()}`
  }
})

employeeSchema.index({ department: 1, employmentStatus: 1 })
employeeSchema.index({ employmentStatus: 1 })
employeeSchema.index({ designation: 1 })

const Employee = mongoose.model('Employee', employeeSchema)

export { EMPLOYMENT_STATUSES, GENDERS }
export default Employee
