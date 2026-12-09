
import dotenv from 'dotenv'
import mongoose from 'mongoose'
import User from '../models/User.js'
import connectToDatabase from '../config/database.js'
import {
  getPasswordValidationError,
  isValidEmail,
  normalizeEmail,
} from '../utils/validation.js'

// Load environment variables from server/.env
dotenv.config()

async function seedAdmin() {
  const name = process.env.ADMIN_NAME?.trim()
  const email = normalizeEmail(process.env.ADMIN_EMAIL)
  const password = process.env.ADMIN_PASSWORD

  // Validate Admin name
  if (!name || name.length < 2 || name.length > 100) {
    throw new Error('ADMIN_NAME must contain 2 to 100 characters.')
  }

  // Validate Admin email
  if (!isValidEmail(email)) {
    throw new Error('Please provide a valid ADMIN_EMAIL.')
  }

  // Validate Admin password
  const passwordError = getPasswordValidationError(password)

  if (passwordError) {
    throw new Error(`ADMIN_PASSWORD is invalid: ${passwordError}`)
  }

  // Check MongoDB configuration
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured before seeding.')
  }

  try {
    await connectToDatabase()

    // Prevent duplicate Admin accounts
    const existingAdmin = await User.exists({ role: 'Admin' })

    if (existingAdmin) {
      throw new Error(
        'An Admin account already exists. No new account was created.'
      )
    }

    // Prevent duplicate email accounts
    const existingUser = await User.exists({ email })

    if (existingUser) {
      throw new Error(
        'An account already uses ADMIN_EMAIL. No new account was created.'
      )
    }

    // Create initial Admin account
    const admin = new User({
      name,
      email,
      password,
      role: 'Admin',
      status: 'Active',
    })

    await admin.save()

    console.log('Initial Admin account created successfully.')
  } finally {
    // Close MongoDB connection
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
    }
  }
}

seedAdmin().catch((error) => {
  console.error('Admin seed failed:', error.message)
  process.exitCode = 1
})
