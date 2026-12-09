import assert from 'node:assert/strict'
import test from 'node:test'
import MonthlyPayroll from '../models/MonthlyPayroll.js'
import SalaryStructure from '../models/SalaryStructure.js'
import {
  calculateSalaryAmounts,
  createPayrollSnapshot,
  roundMoney,
} from '../services/salaryCalculator.js'

test('salary calculations round currency components and return consistent totals', () => {
  const amounts = calculateSalaryAmounts({
    basicSalary: 50000.105,
    houseRentAllowance: 10000.105,
    medicalAllowance: 1000,
    travelAllowance: 500,
    otherAllowances: 0,
    providentFundDeduction: 3000,
    professionalTax: 200,
    otherDeductions: 100,
  })

  assert.deepEqual(amounts, {
    basicSalary: 50000.11,
    houseRentAllowance: 10000.11,
    medicalAllowance: 1000,
    travelAllowance: 500,
    otherAllowances: 0,
    totalAllowances: 11500.11,
    grossSalary: 61500.22,
    providentFundDeduction: 3000,
    professionalTax: 200,
    otherDeductions: 100,
    totalDeductions: 3300,
    netSalary: 58200.22,
  })
  assert.equal(roundMoney(-0.001), 0)
})

test('payroll calculation snapshots are independent of later structure edits', () => {
  const structure = {
    basicSalary: 40000,
    houseRentAllowance: 8000,
    medicalAllowance: 1000,
    travelAllowance: 500,
    otherAllowances: 100,
    providentFundDeduction: 2000,
    professionalTax: 200,
    otherDeductions: 0,
    currency: 'INR',
  }
  const snapshot = createPayrollSnapshot(structure)

  structure.basicSalary = 90000
  assert.equal(snapshot.basicSalary, 40000)
  assert.equal(snapshot.grossSalary, 49600)
  assert.equal(snapshot.netSalary, 47400)
  assert.equal(snapshot.currency, 'INR')
})

test('salary and payroll schemas enforce history and duplicate-period indexes', async () => {
  const salaryIndexes = SalaryStructure.schema.indexes()
  const activeEmployeeIndex = salaryIndexes.find(([fields, options]) => (
    fields.employee === 1 && options.unique
  ))
  assert.deepEqual(activeEmployeeIndex[1].partialFilterExpression, { status: 'Active' })
  assert.ok(salaryIndexes.some(([fields]) => fields.employee === 1 && fields.effectiveFrom === -1))

  const payrollIndexes = MonthlyPayroll.schema.indexes()
  assert.ok(payrollIndexes.some(([fields, options]) => (
    fields.employee === 1 && fields.year === 1 && fields.month === 1 && options.unique
  )))
  const invalidPayroll = new MonthlyPayroll({
    employee: '507f1f77bcf86cd799439011',
    salaryStructure: '507f1f77bcf86cd799439012',
    month: 13,
    year: 2027,
    basicSalary: -1,
    totalAllowances: 0,
    grossSalary: 0,
    totalDeductions: 0,
    netSalary: 0,
    generatedBy: '507f1f77bcf86cd799439013',
  })
  const validation = await invalidPayroll.validate().then(
    () => null,
    (error) => error,
  )
  assert.ok(validation.errors.month)
  assert.ok(validation.errors.basicSalary)
})
