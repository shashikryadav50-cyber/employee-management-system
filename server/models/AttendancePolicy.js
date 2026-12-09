/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines attendance policy and holiday configuration.
 */
import mongoose from 'mongoose'

const holidaySchema = new mongoose.Schema({
  date: {
    type: String,
    required: true,
    match: /^\d{4}-\d{2}-\d{2}$/,
  },
  name: {
    type: String,
    trim: true,
    maxlength: 100,
    default: '',
  },
}, { _id: false })

const attendancePolicySchema = new mongoose.Schema({
  key: {
    type: String,
    default: 'default',
    unique: true,
    immutable: true,
  },
  organizationTimeZone: {
    type: String,
    default: 'UTC',
    required: true,
    validate: {
      validator(value) {
        try {
          new Intl.DateTimeFormat('en', { timeZone: value })
          return true
        } catch {
          return false
        }
      },
      message: 'Organization timezone must be a supported IANA timezone.',
    },
  },
  officeStartTime: {
    type: String,
    default: '',
    validate: (value) => value === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value),
  },
  officeEndTime: {
    type: String,
    default: '',
    validate: (value) => value === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value),
  },
  gracePeriodMinutes: {
    type: Number,
    default: 0,
    min: 0,
    max: 1440,
    validate: Number.isInteger,
  },
  halfDayThresholdMinutes: {
    type: Number,
    default: 240,
    min: 1,
    max: 1440,
    validate: Number.isInteger,
  },
  fullDayThresholdMinutes: {
    type: Number,
    default: 480,
    min: 1,
    max: 1440,
    validate: Number.isInteger,
  },
  weeklyOffDays: {
    type: [{ type: Number, min: 0, max: 6, validate: Number.isInteger }],
    default: [0, 6],
  },
  holidays: {
    type: [holidaySchema],
    default: [],
  },
  lateArrivalEnabled: {
    type: Boolean,
    default: true,
  },
  overtimeEnabled: {
    type: Boolean,
    default: false,
  },
}, {
  timestamps: true,
})

attendancePolicySchema.pre('validate', function validatePolicy() {
  if (this.halfDayThresholdMinutes >= this.fullDayThresholdMinutes) {
    this.invalidate('fullDayThresholdMinutes', 'Full-day threshold must exceed the half-day threshold.')
  }
  if (
    this.officeStartTime
    && this.officeEndTime
    && this.officeEndTime <= this.officeStartTime
  ) {
    this.invalidate('officeEndTime', 'Office end time must be later than office start time.')
  }
  const holidayDates = this.holidays.map((holiday) => holiday.date)
  if (new Set(holidayDates).size !== holidayDates.length) {
    this.invalidate('holidays', 'Holiday dates must be unique.')
  }
})

const AttendancePolicy = mongoose.model('AttendancePolicy', attendancePolicySchema)

export default AttendancePolicy
