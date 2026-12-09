/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines employee attendance records and constraints.
 */
import mongoose from 'mongoose'

const ATTENDANCE_STATUSES = Object.freeze(['Present', 'Absent', 'Half Day', 'On Leave', 'Holiday'])
const ATTENDANCE_SOURCES = Object.freeze(['Self', 'Admin', 'HR'])

const attendanceSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  date: {
    type: String,
    required: true,
    match: /^\d{4}-\d{2}-\d{2}$/,
  },
  timeZone: {
    type: String,
    required: true,
  },
  checkIn: {
    type: Date,
    required: true,
  },
  checkOut: {
    type: Date,
    default: null,
    validate: {
      validator(value) {
        return !value || !this.checkIn || value > this.checkIn
      },
      message: 'Check-out must be later than check-in.',
    },
  },
  status: {
    type: String,
    enum: ATTENDANCE_STATUSES,
    required: true,
  },
  workDurationMinutes: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger,
  },
  lateMinutes: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger,
  },
  overtimeMinutes: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isInteger,
  },
  source: {
    type: String,
    enum: ATTENDANCE_SOURCES,
    required: true,
  },
  remarks: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: '',
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
}, {
  timestamps: true,
})

attendanceSchema.index({ employee: 1, date: 1 }, { unique: true })
attendanceSchema.index({ date: 1, status: 1 })
attendanceSchema.index({ employee: 1, date: -1 })

const Attendance = mongoose.model('Attendance', attendanceSchema)

export { ATTENDANCE_SOURCES, ATTENDANCE_STATUSES }
export default Attendance
