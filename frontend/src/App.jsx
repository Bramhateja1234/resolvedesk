import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/ProtectedRoute'
import { LoadingState } from './components/ui/Feedback'
import { ToastProvider } from './components/ui/ToastProvider'
import { AuthProvider } from './context/AuthContext'
import { useAuth } from './context/useAuth'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { LoginPage } from './pages/auth/LoginPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { HomePage } from './pages/HomePage'
import { UnauthorizedPage } from './pages/UnauthorizedPage'
import { getDefaultRouteForRole, isTokenValid } from './utils/auth'

const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
)
const AgentDashboard = lazy(() =>
  import('./pages/AgentDashboard').then((m) => ({ default: m.AgentDashboard }))
)
const CustomerDashboard = lazy(() =>
  import('./pages/CustomerDashboard').then((m) => ({ default: m.CustomerDashboard }))
)

function RoleRedirect() {
  const { user } = useAuth()
  if (!user?.token || !isTokenValid(user.token)) {
    return <Navigate to="/login" replace />
  }
  return <Navigate to={getDefaultRouteForRole(user.role)} replace />
}

function HomeRoute() {
  const { user } = useAuth()
  if (user?.token && isTokenValid(user.token)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />
  }
  return <HomePage />
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <a className="skip-link" href="#main-content">
            Skip to main content
          </a>
          <Suspense fallback={<LoadingState label="Loading workspace..." rows={4} />}>
            <Routes>
              <Route
                path="/"
                element={
                  <HomeRoute />
                }
              />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <RoleRedirect />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/*"
                element={
                  <ProtectedRoute allowedRoles={['CUSTOMER']}>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/agent/*"
                element={
                  <ProtectedRoute allowedRoles={['AGENT']}>
                    <AgentDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/*"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<RoleRedirect />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  )
}
