/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Calculates rounded salary and payroll amounts.
 */
export function roundMoney(value) {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100
  return Object.is(rounded, -0) ? 0 : rounded
}

export function calculateSalaryAmounts(salary) {
  const basicSalary = roundMoney(salary.basicSalary)
  const houseRentAllowance = roundMoney(salary.houseRentAllowance || 0)
  const medicalAllowance = roundMoney(salary.medicalAllowance || 0)
  const travelAllowance = roundMoney(salary.travelAllowance || 0)
  const otherAllowances = roundMoney(salary.otherAllowances || 0)
  const providentFundDeduction = roundMoney(salary.providentFundDeduction || 0)
  const professionalTax = roundMoney(salary.professionalTax || 0)
  const otherDeductions = roundMoney(salary.otherDeductions || 0)

  const totalAllowances = roundMoney(
    houseRentAllowance + medicalAllowance + travelAllowance + otherAllowances,
  )
  const grossSalary = roundMoney(basicSalary + totalAllowances)
  const totalDeductions = roundMoney(
    providentFundDeduction + professionalTax + otherDeductions,
  )
  const netSalary = roundMoney(grossSalary - totalDeductions)

  return {
    basicSalary,
    houseRentAllowance,
    medicalAllowance,
    travelAllowance,
    otherAllowances,
    totalAllowances,
    grossSalary,
    providentFundDeduction,
    professionalTax,
    otherDeductions,
    totalDeductions,
    netSalary,
  }
}

export function createPayrollSnapshot(salaryStructure) {
  return {
    ...calculateSalaryAmounts(salaryStructure),
    currency: salaryStructure.currency || 'INR',
  }
}
