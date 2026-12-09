import mongoose from 'mongoose'

const connectionStates = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
}

export function getHealth(_request, response) {
  const databaseReady = mongoose.connection.readyState === 1
  response.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? 'ok' : 'degraded',
    database: connectionStates[mongoose.connection.readyState] || 'unknown',
  })
}
