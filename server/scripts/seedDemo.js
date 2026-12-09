import dotenv from 'dotenv'
import mongoose from 'mongoose'
import Department from '../models/Department.js'
import Employee from '../models/Employee.js'
import User from '../models/User.js'
import connectToDatabase from '../config/database.js'
import {
  getPasswordValidationError,
  isValidEmail,
  normalizeEmail,
} from '../utils/validation.js'

dotenv.config()

async function seedDemo() {
  const name = process.env.DEMO_NAME?.trim() || 'EMS Demo Employee'
  const email = normalizeEmail(process.env.DEMO_EMAIL) || 'demo@ems.example'
  const password = process.env.DEMO_PASSWORD || 'Demo@EMS2026'

  if (name.length < 2 || name.length > 100) {
    throw new Error('DEMO_NAME must contain 2 to 100 characters.')
  }
  if (!isValidEmail(email)) {
    throw new Error('DEMO_EMAIL must be a valid email address.')
  }
  const passwordError = getPasswordValidationError(password)
  if (passwordError) {
    throw new Error(`DEMO_PASSWORD is invalid: ${passwordError}`)
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured before seeding.')
  }

  try {
    await connectToDatabase()

    let department = await Department.findOne({ name: 'Demo Department' })
      .collation({ locale: 'en', strength: 2 })
    if (!department) {
      department = await Department.create({
        name: 'Demo Department',
        description: 'A safe department for exploring EMS demo features.',
        status: 'Active',
        departmentHead: null,
      })
    }

    let user = await User.findOne({ email }).select('+tokenVersion')
    if (user && user.role !== 'Employee') {
      throw new Error('The demo email is already assigned to a non-Employee account.')
    }
    if (user) {
      user.name = name
      user.password = password
      user.role = 'Employee'
      user.status = 'Active'
      user.mustChangePassword = false
      await user.save()
    } else {
      user = await User.create({
        name,
        email,
        password,
        role: 'Employee',
        status: 'Active',
        mustChangePassword: false,
      })
    }

    const existingEmployee = await Employee.findOne({ user: user._id })
    if (existingEmployee) {
      existingEmployee.department = department._id
      existingEmployee.designation = 'Demo Employee'
      existingEmployee.phone = '+1 555 0100'
      existingEmployee.address = 'Demo workspace'
      existingEmployee.employmentStatus = 'Active'
      await existingEmployee.save()
    } else {
      await Employee.create({
        user: user._id,
        department: department._id,
        designation: 'Demo Employee',
        joiningDate: new Date(),
        phone: '+1 555 0100',
        address: 'Demo workspace',
        employmentStatus: 'Active',
      })
    }

    console.log('EMS demo Employee account is ready.')
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
    }
  }
}

seedDemo().catch((error) => {
  console.error('Demo seed failed:', error.message)
  process.exitCode = 1
})
