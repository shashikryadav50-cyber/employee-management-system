/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines employee salary structures and compensation fields.
 */
import mongoose from 'mongoose'

const salaryStructureSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  basicSalary: { type: Number, required: true, min: 0, max: 999999999999 },
  houseRentAllowance: { type: Number, default: 0, min: 0, max: 999999999999 },
  medicalAllowance: { type: Number, default: 0, min: 0, max: 999999999999 },
  travelAllowance: { type: Number, default: 0, min: 0, max: 999999999999 },
  otherAllowances: { type: Number, default: 0, min: 0, max: 999999999999 },
  providentFundDeduction: { type: Number, default: 0, min: 0, max: 999999999999 },
  professionalTax: { type: Number, default: 0, min: 0, max: 999999999999 },
  otherDeductions: { type: Number, default: 0, min: 0, max: 999999999999 },
  currency: { type: String, enum: ['INR'], default: 'INR', required: true },
  effectiveFrom: { type: Date, required: true },
  status: { type: String, enum: ['Active', 'Inactive'], default: 'Active', required: true },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
}, {
  timestamps: true,
})

salaryStructureSchema.index(
  { employee: 1 },
  { unique: true, partialFilterExpression: { status: 'Active' } },
)
salaryStructureSchema.index({ employee: 1, effectiveFrom: -1 })
salaryStructureSchema.index({ status: 1, effectiveFrom: -1 })

const SalaryStructure = mongoose.model('SalaryStructure', salaryStructureSchema)

export default SalaryStructure
