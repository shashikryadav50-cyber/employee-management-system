/**
 * Project: Employee Management System (EMS)
 * Author: Shashi Kumar
 * Portfolio: https://shashikryadav50-cyber.github.io/Shashi-Portfolio/
 * Description: Provides session state and authentication actions to React components.
 */
import axios from 'axios'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'
import api, {
  hasCsrfToken,
  initializeCsrfToken,
} from '../services/api.js'
import { AuthContext } from './authContext.js'

const UNAUTHORIZED_EVENT = 'ems:auth-unauthorized'
const DEMO_EMAIL = (import.meta.env.VITE_DEMO_EMAIL || 'demo@ems.example').trim().toLowerCase()

function markDemoUser(user) {
  if (!user) return user
  return {
    ...user,
    isDemo: user.isDemo === true || user.email?.trim().toLowerCase() === DEMO_EMAIL,
  }
}

function getErrorMessage(error) {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.error?.message
      || 'The authentication service is unavailable. Try again.'
  }
  return error.message || 'The authentication service is unavailable. Try again.'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [initializationError, setInitializationError] = useState('')

  useEffect(() => {
    let active = true
    const handleUnauthorized = () => {
      if (active) setUser(null)
    }
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)

    async function initializeAuthentication() {
      try {
        await initializeCsrfToken()
        const response = await api.get('/auth/me')
        if (active) setUser(markDemoUser(response.data.data.user))
      } catch (error) {
        if (active && error.response?.status !== 401) {
          setInitializationError(getErrorMessage(error))
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void initializeAuthentication()

    return () => {
      active = false
      window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized)
    }
  }, [])

  const login = useCallback(async (credentials) => {
    if (!hasCsrfToken()) {
      await initializeCsrfToken()
    }
    setInitializationError('')
    const response = await api.post('/auth/login', credentials)
    const user = markDemoUser(response.data.data.user)
    setUser(user)
    return user
  }, [])

  const logout = useCallback(async () => {
    await api.post('/auth/logout')
    setUser(null)
  }, [])

  const changePassword = useCallback(async (passwords) => {
    const response = await api.post('/auth/change-password', passwords)
    setUser(null)
    return response.data.data.user
  }, [])

  const updateProfile = useCallback(async (profile) => {
    const response = await api.put('/settings/profile', profile)
    const updatedUser = response.data.data.user
    setUser((current) => current ? { ...current, ...updatedUser } : current)
    return updatedUser
  }, [])

  const recoverAdminPassword = useCallback(async (details) => {
    if (!hasCsrfToken()) {
      await initializeCsrfToken()
    }
    await api.post('/auth/admin/forgot-password', details)
    setUser(null)
  }, [])

  const value = useMemo(() => ({
    user,
    loading,
    initializationError,
    login,
    logout,
    changePassword,
    updateProfile,
    recoverAdminPassword,
  }), [user, loading, initializationError, login, logout, changePassword, updateProfile, recoverAdminPassword])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
