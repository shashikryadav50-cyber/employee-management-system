/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines employee leave requests and review state.
 */
import mongoose from 'mongoose'

const LEAVE_TYPES = Object.freeze(['Annual', 'Sick', 'Casual', 'Unpaid'])
const LEAVE_STATUSES = Object.freeze(['Pending', 'Approved', 'Rejected', 'Cancelled'])
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000

const leaveSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  leaveType: {
    type: String,
    enum: LEAVE_TYPES,
    required: true,
  },
  startDate: {
    type: Date,
    required: true,
  },
  endDate: {
    type: Date,
    required: true,
    validate: {
      validator(value) {
        return !this.startDate || value >= this.startDate
      },
      message: 'End date must be on or after the start date.',
    },
  },
  totalDays: {
    type: Number,
    required: true,
    min: 1,
  },
  reason: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 1000,
  },
  status: {
    type: String,
    enum: LEAVE_STATUSES,
    default: 'Pending',
    required: true,
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  reviewedAt: {
    type: Date,
    default: null,
  },
  reviewComment: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: '',
  },
}, {
  timestamps: true,
})

leaveSchema.pre('validate', function calculateTotalDays() {
  if (this.startDate && this.endDate && this.endDate >= this.startDate) {
    this.totalDays = Math.floor(
      (this.endDate.getTime() - this.startDate.getTime()) / DAY_IN_MILLISECONDS,
    ) + 1
  }
})

leaveSchema.index({ employee: 1, status: 1, startDate: 1, endDate: 1 })
leaveSchema.index({ status: 1, createdAt: -1 })
leaveSchema.index({ startDate: 1, endDate: 1 })

const Leave = mongoose.model('Leave', leaveSchema)

export { LEAVE_STATUSES, LEAVE_TYPES }
export default Leave
