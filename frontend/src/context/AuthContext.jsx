import { useCallback, useEffect, useState } from 'react'
import { AuthContext } from './authContextObject'
import { clearStoredAuth, getStoredAuth, saveStoredAuth, updateStoredAuthUser } from '../utils/auth'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredAuth())

  const setAuthSession = useCallback((data, remember = true) => {
    saveStoredAuth(data, remember)
    setUser(data)
  }, [])

  const updateAuthUser = useCallback((patch) => {
    setUser((prev) => {
      if (!prev) return prev
      const next = {
        ...prev,
        ...(typeof patch?.name === 'string' ? { name: patch.name } : {}),
        ...(patch && Object.prototype.hasOwnProperty.call(patch, 'phone')
          ? { phone: patch.phone }
          : {}),
      }
      updateStoredAuthUser({
        ...(typeof patch?.name === 'string' ? { name: patch.name } : {}),
        ...(patch && Object.prototype.hasOwnProperty.call(patch, 'phone')
          ? { phone: patch.phone }
          : {}),
      })
      return next
    })
  }, [])

  const logout = useCallback(() => {
    clearStoredAuth()
    setUser(null)
  }, [])

  useEffect(() => {
    function handleUnauthorized() {
      clearStoredAuth()
      setUser(null)
    }
    window.addEventListener('auth:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized)
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user?.token),
        setAuthSession,
        updateAuthUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
