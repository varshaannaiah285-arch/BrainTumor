import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { apiRequest, getToken, setToken } from '../api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [modelStatus, setModelStatus] = useState(null)

  const refreshModelStatus = useCallback(async () => {
    try {
      const data = await apiRequest('/api/system/model-status')
      setModelStatus(data)
    } catch {
      // ignore if unauthenticated
    }
  }, [])

  useEffect(() => {
    async function bootstrap() {
      const token = getToken()
      if (!token) {
        setLoading(false)
        return
      }
      try {
        const me = await apiRequest('/api/auth/me')
        setUser(me)
        await refreshModelStatus()
      } catch {
        setToken(null)
        setUser(null)
      } finally {
        setLoading(false)
      }
    }
    bootstrap()

    const handleExpired = () => {
      setUser(null)
      setModelStatus(null)
    }
    window.addEventListener('nv-auth-expired', handleExpired)
    return () => window.removeEventListener('nv-auth-expired', handleExpired)
  }, [refreshModelStatus])

  const login = async (email, password) => {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setToken(res.access_token)
    setUser(res.user)
    await refreshModelStatus()
    return res.user
  }

  const register = async (payload) => {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setToken(res.access_token)
    setUser(res.user)
    await refreshModelStatus()
    return res.user
  }

  const logout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' })
    } catch {
      // proceed with client signout
    }
    setToken(null)
    setUser(null)
    setModelStatus(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, modelStatus, login, register, logout, refreshModelStatus }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
