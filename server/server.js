/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Configures and starts the Express API server.
 */
import cors from 'cors'
import cookieParser from 'cookie-parser'
import dotenv from 'dotenv'
import express from 'express'
import helmet from 'helmet'
import connectToDatabase from './config/database.js'
import authRoutes from './routes/authRoutes.js'
import healthRoutes from './routes/healthRoutes.js'
import { assertJwtSecret } from './utils/auth.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import adminRoutes from './routes/adminRoutes.js'
import departmentRoutes from './routes/departmentRoutes.js'
import employeeRoutes from './routes/employeeRoutes.js'
import leaveRoutes from './routes/leaveRoutes.js'
import leavePolicyRoutes from './routes/leavePolicyRoutes.js'
import salaryRoutes from './routes/salaryRoutes.js'
import attendanceRoutes from './routes/attendanceRoutes.js'
import settingsRoutes from './routes/settingsRoutes.js'

dotenv.config()

const app = express()
const port = Number(process.env.PORT) || 5000

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1)
}

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    const configuredOrigins = (process.env.CLIENT_URLS || process.env.CLIENT_URL || 'http://localhost:5173')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)

    if (!origin || configuredOrigins.includes(origin)) {
      callback(null, true)
      return
    }

    callback(null, false)
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
}))
app.use(express.json({ limit: '16kb' }))
app.use(cookieParser())
app.use('/api/health', healthRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/departments', departmentRoutes)
app.use('/api/employees', employeeRoutes)
app.use('/api/leaves', leaveRoutes)
app.use('/api/leave-policies', leavePolicyRoutes)
app.use('/api/salaries', salaryRoutes)
app.use('/api/attendance', attendanceRoutes)
app.use('/api/settings', settingsRoutes)
app.use(notFound)
app.use(errorHandler)

async function startServer() {
  assertJwtSecret()

  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured before starting the API.')
  }
  await connectToDatabase()

  app.listen(port, () => {
    console.log(`EMS API listening on http://localhost:${port}`)
  })
}

startServer().catch((error) => {
  console.error('Failed to start EMS API:', error.message)
  process.exitCode = 1
})
