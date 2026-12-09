/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Defines monthly payroll records and salary snapshots.
 */
import mongoose from 'mongoose'

const monthlyPayrollSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true,
  },
  salaryStructure: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SalaryStructure',
    required: true,
  },
  month: { type: Number, required: true, min: 1, max: 12 },
  year: { type: Number, required: true, min: 2000, max: 2100 },
  basicSalary: { type: Number, required: true, min: 0, max: 999999999999 },
  houseRentAllowance: { type: Number, default: 0, min: 0, max: 999999999999 },
  medicalAllowance: { type: Number, default: 0, min: 0, max: 999999999999 },
  travelAllowance: { type: Number, default: 0, min: 0, max: 999999999999 },
  otherAllowances: { type: Number, default: 0, min: 0, max: 999999999999 },
  totalAllowances: { type: Number, required: true, min: 0, max: 999999999999 },
  grossSalary: { type: Number, required: true, min: 0, max: 999999999999 },
  providentFundDeduction: { type: Number, default: 0, min: 0, max: 999999999999 },
  professionalTax: { type: Number, default: 0, min: 0, max: 999999999999 },
  otherDeductions: { type: Number, default: 0, min: 0, max: 999999999999 },
  totalDeductions: { type: Number, required: true, min: 0, max: 999999999999 },
  netSalary: { type: Number, required: true, min: 0, max: 999999999999 },
  currency: { type: String, enum: ['INR'], default: 'INR', required: true },
  status: { type: String, enum: ['Draft', 'Paid', 'On Hold'], default: 'Draft', required: true },
  paymentDate: { type: Date, default: null },
  remarks: { type: String, trim: true, maxlength: 1000, default: '' },
  generatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
}, {
  timestamps: true,
})

monthlyPayrollSchema.index({ employee: 1, year: 1, month: 1 }, { unique: true })
monthlyPayrollSchema.index({ year: 1, month: 1, status: 1 })
monthlyPayrollSchema.index({ employee: 1, year: -1, month: -1 })

const MonthlyPayroll = mongoose.model('MonthlyPayroll', monthlyPayrollSchema)

export default MonthlyPayroll
