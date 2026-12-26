import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { isTokenValid, normalizeRole } from '../utils/auth'

export function ProtectedRoute({ allowedRoles, children }) {
  const { user, logout } = useAuth()
  const location = useLocation()

  if (!user?.token || !isTokenValid(user.token)) {
    if (user) {
      logout()
    }
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const role = normalizeRole(user.role)
    const permitted = allowedRoles.map(normalizeRole).includes(role)
    if (!permitted) {
      return <Navigate to="/unauthorized" replace />
    }
  }

  return children
}
