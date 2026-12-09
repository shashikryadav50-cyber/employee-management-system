/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines leave allocation policy for the organization.
 */
import mongoose from 'mongoose'

const allocationsSchema = new mongoose.Schema({
  annual: {
    type: Number,
    default: 0,
    min: 0,
    max: 366,
    validate: Number.isInteger,
  },
  sick: {
    type: Number,
    default: 0,
    min: 0,
    max: 366,
    validate: Number.isInteger,
  },
  casual: {
    type: Number,
    default: 0,
    min: 0,
    max: 366,
    validate: Number.isInteger,
  },
}, { _id: false })

const leavePolicySchema = new mongoose.Schema({
  key: {
    type: String,
    default: 'default',
    unique: true,
    immutable: true,
  },
  allocations: {
    type: allocationsSchema,
    default: () => ({}),
  },
  yearCycle: {
    type: String,
    enum: ['calendar'],
    default: 'calendar',
    immutable: true,
  },
}, {
  timestamps: true,
})

const LeavePolicy = mongoose.model('LeavePolicy', leavePolicySchema)

export default LeavePolicy
