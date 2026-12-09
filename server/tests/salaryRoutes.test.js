import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import test from 'node:test'
import cookieParser from 'cookie-parser'
import express from 'express'
import mongoose from 'mongoose'
import Employee from '../models/Employee.js'
import MonthlyPayroll from '../models/MonthlyPayroll.js'
import SalaryStructure from '../models/SalaryStructure.js'
import User from '../models/User.js'

process.env.JWT_SECRET = randomBytes(48).toString('base64url')

const [
  { default: salaryRoutes },
  { AUTH_COOKIE, CSRF_COOKIE, signAccessToken },
  { errorHandler },
] = await Promise.all([
  import('../routes/salaryRoutes.js'),
  import('../utils/auth.js'),
  import('../middleware/errorHandler.js'),
])

const admin = {
  id: '507f1f77bcf86cd799439011',
  name: 'Admin User',
  email: 'admin@example.invalid',
  role: 'Admin',
  status: 'Active',
  tokenVersion: 0,
}
const hr = {
  ...admin,
  id: '507f1f77bcf86cd799439012',
  name: 'HR User',
  email: 'hr@example.invalid',
  role: 'HR',
}
const employeeAccount = {
  ...admin,
  id: '507f1f77bcf86cd799439013',
  name: 'Employee User',
  email: 'employee@example.invalid',
  role: 'Employee',
}
const otherEmployeeAccount = {
  ...admin,
  id: '507f1f77bcf86cd799439014',
  name: 'Other Employee',
  email: 'other@example.invalid',
  role: 'Employee',
}
const csrfToken = 's'.repeat(64)

function createQuery(resolve) {
  return {
    select() { return this },
    populate() { return this },
    sort() { return this },
    skip() { return this },
    limit() { return this },
    lean() { return Promise.resolve().then(resolve) },
    then(onFulfilled, onRejected) {
      return Promise.resolve().then(resolve).then(onFulfilled, onRejected)
    },
  }
}

function authHeaders(user = admin, csrf = true) {
  const headers = {
    Cookie: [
      `${AUTH_COOKIE}=${signAccessToken(user)}`,
      `${CSRF_COOKIE}=${csrfToken}`,
    ].join('; '),
  }
  if (csrf) headers['X-CSRF-Token'] = csrfToken
  return headers
}

function addStructureDocument(values, id = new mongoose.Types.ObjectId()) {
  return {
    _id: id,
    ...values,
    toObject() {
      return { ...this, toObject: undefined }
    },
  }
}

function matchesEmployee(employee, filter) {
  if (filter._id && employee._id.toString() !== filter._id.toString()) return false
  if (filter.user && employee.user.toString() !== filter.user.toString()) return false
  if (filter.employmentStatus?.$in && !filter.employmentStatus.$in.includes(employee.employmentStatus)) return false
  if (filter.employmentStatus && typeof filter.employmentStatus === 'string' && employee.employmentStatus !== filter.employmentStatus) return false
  if (filter.$or && !filter.$or.some((condition) => {
    if (condition.employeeId) return condition.employeeId.test(employee.employeeId)
    if (condition.user?.$in) return condition.user.$in.some((id) => id.toString() === employee.user.toString())
    return false
  })) return false
  if (filter.$and && !filter.$and.every((condition) => matchesEmployee(employee, condition))) return false
  if (filter.department && employee.department.toString() !== filter.department.toString()) return false
  return true
}

test('salary routes enforce roles and CSRF, preserve snapshots, and restrict employee access', async (t) => {
  const eligibleId = new mongoose.Types.ObjectId()
  const onLeaveId = new mongoose.Types.ObjectId()
  const terminatedId = new mongoose.Types.ObjectId()
  const otherId = new mongoose.Types.ObjectId()
  const departmentId = new mongoose.Types.ObjectId()
  const existingStructureId = new mongoose.Types.ObjectId()
  const otherPayrollId = new mongoose.Types.ObjectId()
  const users = new Map([
    [admin.id, admin],
    [hr.id, hr],
    [employeeAccount.id, employeeAccount],
    [otherEmployeeAccount.id, otherEmployeeAccount],
  ])
  const employees = [
    {
      _id: eligibleId,
      user: employeeAccount.id,
      employeeId: 'EMP-001',
      department: departmentId,
      designation: 'Engineer',
      employmentStatus: 'Active',
    },
    {
      _id: onLeaveId,
      user: otherEmployeeAccount.id,
      employeeId: 'EMP-002',
      department: departmentId,
      designation: 'Analyst',
      employmentStatus: 'On Leave',
    },
    {
      _id: terminatedId,
      user: new mongoose.Types.ObjectId(),
      employeeId: 'EMP-003',
      department: departmentId,
      employmentStatus: 'Terminated',
    },
    {
      _id: otherId,
      user: otherEmployeeAccount.id,
      employeeId: 'EMP-004',
      department: departmentId,
      employmentStatus: 'Active',
    },
  ]
  const structures = [
    addStructureDocument({
      employee: eligibleId,
      basicSalary: 40000,
      houseRentAllowance: 8000,
      medicalAllowance: 1000,
      travelAllowance: 500,
      otherAllowances: 100,
      providentFundDeduction: 2000,
      professionalTax: 200,
      otherDeductions: 0,
      currency: 'INR',
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      status: 'Active',
      createdBy: admin.id,
    }, existingStructureId),
  ]
  const payrollRecords = []
  let createdPayrollId

  t.mock.method(User, 'findById', (id) => createQuery(() => users.get(id.toString()) || null))
  t.mock.method(User, 'find', () => createQuery(() => []))
  t.mock.method(Employee, 'findById', (id) => createQuery(() => (
    employees.find((employee) => employee._id.toString() === id.toString()) || null
  )))
  t.mock.method(Employee, 'findOne', (filter) => createQuery(() => (
    employees.find((employee) => employee.user.toString() === filter.user.toString()) || null
  )))
  t.mock.method(Employee, 'find', (filter) => createQuery(() => (
    employees.filter((employee) => matchesEmployee(employee, filter))
  )))
  t.mock.method(Employee, 'countDocuments', async (filter) => employees.filter((employee) => matchesEmployee(employee, filter)).length)

  t.mock.method(SalaryStructure, 'find', (filter = {}) => createQuery(() => structures
    .filter((structure) => (
      (!filter.employee || filter.employee.$in?.some((id) => id.toString() === structure.employee.toString()) || filter.employee.toString() === structure.employee.toString())
      && (!filter.status || structure.status === filter.status)
    ))
    .sort((left, right) => new Date(right.effectiveFrom) - new Date(left.effectiveFrom))))
  t.mock.method(SalaryStructure, 'findById', (id) => createQuery(() => (
    structures.find((structure) => structure._id.toString() === id.toString()) || null
  )))
  t.mock.method(SalaryStructure, 'findOne', (filter) => createQuery(() => (
    structures.find((structure) => (
      structure.employee.toString() === filter.employee.toString()
      && structure.status === filter.status
      && (!filter._id?.$ne || structure._id.toString() !== filter._id.$ne.toString())
    )) || null
  )))
  t.mock.method(SalaryStructure, 'findOneAndUpdate', (filter, update) => createQuery(() => {
    const structure = structures.find((item) => (
      item.employee.toString() === filter.employee.toString()
      && item.status === filter.status
      && (!filter._id?.$ne || item._id.toString() !== filter._id.$ne.toString())
    ))
    if (!structure) return null
    Object.assign(structure, update.$set)
    return structure
  }))
  t.mock.method(SalaryStructure, 'findByIdAndUpdate', (id, update) => createQuery(() => {
    const structure = structures.find((item) => item._id.toString() === id.toString())
    if (!structure) return null
    Object.assign(structure, update.$set)
    return structure
  }))
  t.mock.method(SalaryStructure, 'create', async (values) => {
    const items = Array.isArray(values) ? values : [values]
    const created = items.map((item) => {
      if (item.status === 'Active' && structures.some((structure) => (
        structure.employee.toString() === item.employee.toString() && structure.status === 'Active'
      ))) {
        throw Object.assign(new Error('duplicate key'), { code: 11000, keyPattern: { employee: 1 } })
      }
      const structure = addStructureDocument({
        ...item,
        employee: new mongoose.Types.ObjectId(item.employee),
      })
      structures.push(structure)
      return structure
    })
    return Array.isArray(values) ? created : created[0]
  })
  t.mock.method(SalaryStructure, 'countDocuments', async (filter) => structures.filter((item) => (
    !filter.status || item.status === filter.status
  )).length)
  t.mock.method(SalaryStructure, 'aggregate', async () => [])

  t.mock.method(MonthlyPayroll, 'find', (filter = {}) => createQuery(() => payrollRecords.filter((record) => (
    (!filter.month || record.month === filter.month)
    && (!filter.year || record.year === filter.year)
    && (!filter.status || record.status === filter.status)
    && (!filter.employee || filter.employee.$in?.some((id) => id.toString() === record.employee.toString()) || filter.employee.toString() === record.employee.toString())
  ))))
  t.mock.method(MonthlyPayroll, 'findById', (id) => createQuery(() => (
    payrollRecords.find((record) => record._id.toString() === id.toString()) || null
  )))
  t.mock.method(MonthlyPayroll, 'findOne', (filter) => createQuery(() => (
    payrollRecords.find((record) => (
      record._id.toString() === filter._id.toString()
      && record.employee.toString() === filter.employee.toString()
    )) || null
  )))
  t.mock.method(MonthlyPayroll, 'findOneAndUpdate', (filter, update) => createQuery(() => {
    const record = payrollRecords.find((item) => (
      item._id.toString() === filter._id.toString()
      && (item.status !== 'Paid' || filter.status?.$ne !== 'Paid')
    ))
    if (!record) return null
    Object.assign(record, update.$set)
    return record
  }))
  t.mock.method(MonthlyPayroll, 'create', async (values) => {
    const items = Array.isArray(values) ? values : [values]
    const created = items.map((item) => {
      if (payrollRecords.some((record) => (
        record.employee.toString() === item.employee.toString()
        && record.month === item.month
        && record.year === item.year
      ))) {
        throw Object.assign(new Error('duplicate key'), { code: 11000, keyPattern: { employee: 1, month: 1, year: 1 } })
      }
      const record = { _id: new mongoose.Types.ObjectId(), ...item, status: item.status || 'Draft', paymentDate: null }
      payrollRecords.push(record)
      return record
    })
    createdPayrollId = created[0]?._id
    return Array.isArray(values) ? created : created[0]
  })
  t.mock.method(MonthlyPayroll, 'countDocuments', async (filter) => payrollRecords.filter((record) => (
    !filter.employee || record.employee.toString() === filter.employee.toString()
  )).length)
  t.mock.method(MonthlyPayroll, 'exists', async ({ _id }) => (
    payrollRecords.some((record) => record._id.toString() === _id.toString())
  ))
  t.mock.method(MonthlyPayroll, 'aggregate', async (pipeline) => {
    const filter = pipeline.find((stage) => stage.$match)?.$match || {}
    const periodRecords = payrollRecords.filter((record) => (
      (!filter.month || record.month === filter.month)
      && (!filter.year || record.year === filter.year)
    ))
    return periodRecords.length ? [{
      totalPayrollRecords: periodRecords.length,
      monthlyPayrollAmount: periodRecords.reduce((sum, record) => sum + record.netSalary, 0),
      draftPayrollCount: periodRecords.filter((record) => record.status === 'Draft').length,
    }] : []
  })

  const app = express()
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/salaries', salaryRoutes)
  app.use(errorHandler)
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  }))
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`

  const anonymous = await fetch(`${baseUrl}/salaries/structures`)
  assert.equal(anonymous.status, 401)

  const employeeForbidden = await fetch(`${baseUrl}/salaries/structures`, {
    headers: authHeaders(employeeAccount),
  })
  assert.equal(employeeForbidden.status, 403)

  const hrCanView = await fetch(`${baseUrl}/salaries/structures`, {
    headers: authHeaders(hr),
  })
  assert.equal(hrCanView.status, 200)

  const missingCsrf = await fetch(`${baseUrl}/salaries/structures`, {
    method: 'POST',
    headers: { ...authHeaders(hr, false), 'Content-Type': 'application/json' },
    body: JSON.stringify({ employee: eligibleId.toString(), basicSalary: 1, effectiveFrom: '2026-01-01' }),
  })
  assert.equal(missingCsrf.status, 403)

  const invalidAmount = await fetch(`${baseUrl}/salaries/structures`, {
    method: 'POST',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ employee: eligibleId.toString(), basicSalary: -1, effectiveFrom: '2026-01-01' }),
  })
  assert.equal(invalidAmount.status, 400)

  const createdStructure = await fetch(`${baseUrl}/salaries/structures`, {
    method: 'POST',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      employee: eligibleId.toString(),
      basicSalary: 50000,
      houseRentAllowance: 10000,
      medicalAllowance: 1000,
      travelAllowance: 500,
      otherAllowances: 0,
      providentFundDeduction: 3000,
      professionalTax: 200,
      otherDeductions: 100,
      effectiveFrom: '2026-02-01',
    }),
  })
  assert.equal(createdStructure.status, 201)
  const createdStructureBody = await createdStructure.json()
  const salaryStructureId = createdStructureBody.data.salaryStructure._id
  assert.equal(createdStructureBody.data.salaryStructure.calculations.grossSalary, 61500)
  assert.equal(createdStructureBody.data.salaryStructure.calculations.totalDeductions, 3300)
  assert.equal(createdStructureBody.data.salaryStructure.calculations.netSalary, 58200)
  assert.equal(structures.find((item) => item._id.toString() === existingStructureId.toString()).status, 'Inactive')

  const searchStructures = await fetch(`${baseUrl}/salaries/structures?search=EMP-001&page=1&limit=10`, {
    headers: authHeaders(hr),
  })
  assert.equal(searchStructures.status, 200)
  assert.equal((await searchStructures.json()).data.salaryStructures.length, 2)

  const historicalGenerated = await fetch(`${baseUrl}/salaries/payroll/generate`, {
    method: 'POST',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ month: 1, year: 2026 }),
  })
  assert.equal(historicalGenerated.status, 201)
  assert.equal(payrollRecords[0].basicSalary, 40000)
  assert.equal(payrollRecords[0].netSalary, 47400)

  const generated = await fetch(`${baseUrl}/salaries/payroll/generate`, {
    method: 'POST',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ month: 2, year: 2026 }),
  })
  assert.equal(generated.status, 201)
  const generatedBody = await generated.json()
  assert.equal(generatedBody.data.generatedCount, 1)
  assert.deepEqual(
    generatedBody.data.employeesWithoutStructure.map(({ employeeId }) => employeeId).sort(),
    ['EMP-002', 'EMP-004'],
  )
  assert.equal(payrollRecords.length, 2)
  const currentPayroll = payrollRecords.find((record) => record.month === 2)
  assert.equal(currentPayroll.basicSalary, 50000)
  assert.equal(currentPayroll.netSalary, 58200)

  const payrollStats = await fetch(`${baseUrl}/salaries/payroll/stats?month=2&year=2026`, {
    headers: authHeaders(hr),
  })
  assert.equal(payrollStats.status, 200)
  const payrollStatsBody = await payrollStats.json()
  assert.equal(payrollStatsBody.data.totalPayrollRecords, 1)
  assert.equal(payrollStatsBody.data.monthlyPayrollAmount, 58200)
  assert.equal(payrollStatsBody.data.draftPayrollCount, 1)

  const duplicateGeneration = await fetch(`${baseUrl}/salaries/payroll/generate`, {
    method: 'POST',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ month: 2, year: 2026 }),
  })
  assert.equal(duplicateGeneration.status, 409)

  const updateStructure = await fetch(`${baseUrl}/salaries/structures/${salaryStructureId}`, {
    method: 'PUT',
    headers: { ...authHeaders(admin), 'Content-Type': 'application/json' },
    body: JSON.stringify({ basicSalary: 60000 }),
  })
  assert.equal(updateStructure.status, 200)
  assert.equal(currentPayroll.basicSalary, 50000)
  assert.equal(currentPayroll.netSalary, 58200)

  const onHold = await fetch(`${baseUrl}/salaries/payroll/${createdPayrollId}/status`, {
    method: 'PATCH',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'On Hold' }),
  })
  assert.equal(onHold.status, 200)
  assert.equal(currentPayroll.status, 'On Hold')

  const paid = await fetch(`${baseUrl}/salaries/payroll/${createdPayrollId}/status`, {
    method: 'PATCH',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Paid', paymentDate: '2026-03-01' }),
  })
  assert.equal(paid.status, 200)
  assert.equal(currentPayroll.status, 'Paid')

  const paidTerminal = await fetch(`${baseUrl}/salaries/payroll/${createdPayrollId}/status`, {
    method: 'PATCH',
    headers: { ...authHeaders(hr), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Draft' }),
  })
  assert.equal(paidTerminal.status, 409)

  const employeeMySalary = await fetch(`${baseUrl}/salaries/my`, {
    headers: authHeaders(employeeAccount),
  })
  assert.equal(employeeMySalary.status, 200)
  const mySalaryBody = await employeeMySalary.json()
  assert.equal(mySalaryBody.data.payroll.length, 2)
  assert.ok(mySalaryBody.data.payroll.some((record) => record.netSalary === 58200))

  payrollRecords.push({
    _id: otherPayrollId,
    employee: otherId,
    salaryStructure: existingStructureId,
    month: 2,
    year: 2026,
    basicSalary: 1,
    totalAllowances: 0,
    grossSalary: 1,
    totalDeductions: 0,
    netSalary: 1,
    status: 'Draft',
  })
  const otherEmployeePayroll = await fetch(`${baseUrl}/salaries/my/${otherPayrollId}`, {
    headers: authHeaders(employeeAccount),
  })
  assert.equal(otherEmployeePayroll.status, 404)

  const employeeStatusForbidden = await fetch(`${baseUrl}/salaries/payroll/${createdPayrollId}/status`, {
    method: 'PATCH',
    headers: { ...authHeaders(employeeAccount), 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'Draft' }),
  })
  assert.equal(employeeStatusForbidden.status, 403)

  const slip = await fetch(`${baseUrl}/salaries/payroll/${createdPayrollId}/slip`, {
    headers: authHeaders(employeeAccount),
  })
  assert.equal(slip.status, 200)
  assert.equal(slip.headers.get('content-type'), 'application/pdf')
  assert.equal(Buffer.from(await slip.arrayBuffer()).subarray(0, 4).toString(), '%PDF')

  const otherSlip = await fetch(`${baseUrl}/salaries/payroll/${otherPayrollId}/slip`, {
    headers: authHeaders(employeeAccount),
  })
  assert.equal(otherSlip.status, 404)
})
