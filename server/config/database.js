/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Establishes the MongoDB connection through Mongoose.
 */
import mongoose from 'mongoose'

function getCompatibleMongoUri(uri) {
  const connectionString = new URL(uri)
  connectionString.searchParams.set('retryWrites', 'false')
  return connectionString.toString()
}

export default async function connectToDatabase() {
  await mongoose.connect(getCompatibleMongoUri(process.env.MONGODB_URI))
  console.log('MongoDB connected successfully.')
}
