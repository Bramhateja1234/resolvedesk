import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import {
  AuthAlert,
  AuthInputField,
  AuthPasswordField,
} from '../../components/auth/AuthFields'
import { PublicFooter, PublicHeader } from '../../components/public/PublicChrome'
import {
  IconHeadset,
  IconLock,
  IconLogin,
  IconMail,
  IconShield,
  IconUsers,
} from '../../components/ui/Icons'
import { useAuth } from '../../context/useAuth'
import { getDefaultRouteForRole, isTokenValid, normalizeRole } from '../../utils/auth'
import '../../styles/public-pages.css'

const WORKSPACE_ROLES = [
  {
    key: 'CUSTOMER',
    label: 'Customer',
    buttonLabel: 'Sign In as Customer',
    description: 'Access tickets and knowledge base.',
    icon: <IconUsers size={20} />,
  },
  {
    key: 'AGENT',
    label: 'Agent',
    buttonLabel: 'Sign In as Agent',
    description: 'Manage and resolve customer tickets.',
    icon: <IconHeadset size={20} />,
  },
  {
    key: 'ADMIN',
    label: 'Admin',
    buttonLabel: 'Sign In as Admin',
    description: 'Manage the support platform.',
    icon: <IconShield size={20} />,
  },
]

function resolveInitialRole(rawParam) {
  const normalized = normalizeRole(rawParam || '')
  return WORKSPACE_ROLES.some((r) => r.key === normalized) ? normalized : 'CUSTOMER'
}

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user, setAuthSession } = useAuth()

  const [selectedRole, setSelectedRole] = useState(() =>
    resolveInitialRole(searchParams.get('role'))
  )
  const [form, setForm] = useState({ email: '', password: '' })
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (user?.token && isTokenValid(user.token)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />
  }

  const activeRoleMeta =
    WORKSPACE_ROLES.find((item) => item.key === selectedRole) || WORKSPACE_ROLES[0]

  function handleRoleKeyDown(event, index) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault()
      setSelectedRole(WORKSPACE_ROLES[(index + 1) % WORKSPACE_ROLES.length].key)
      setError('')
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault()
      setSelectedRole(
        WORKSPACE_ROLES[(index - 1 + WORKSPACE_ROLES.length) % WORKSPACE_ROLES.length].key
      )
      setError('')
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (loading) return
    setError('')

    const email = form.email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!form.password) {
      setError('Please enter your password.')
      return
    }

    setLoading(true)
    try {
      const { data } = await api.post('/users/login', {
        email,
        password: form.password,
        expectedRole: selectedRole,
      })

      const serverRole = normalizeRole(data?.role)
      if (serverRole !== selectedRole) {
        setError(
          `This account is not authorized for the ${activeRoleMeta.label} workspace. Please select the correct workspace.`
        )
        return
      }

      setAuthSession(data, remember)
      navigate(getDefaultRouteForRole(data.role), { replace: true })
    } catch (err) {
      setError(getApiError(err, 'Unable to sign in'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="public-site">
      <PublicHeader />

      <main className="public-auth-main public-login" id="main-content" tabIndex="-1">
        <section className="public-auth-card" aria-labelledby="login-heading">
          <header className="public-auth-head">
            <h2 id="login-heading" className="public-auth-title">
              Welcome Back
            </h2>
            <p className="public-auth-subtitle">
              Select your workspace to continue.
            </p>
          </header>

          <div
            className="public-role-selector"
            role="radiogroup"
            aria-label="Select workspace role"
          >
            {WORKSPACE_ROLES.map((item, idx) => {
              const isSelected = selectedRole === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  className={`public-role-option ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => {
                    setSelectedRole(item.key)
                    setError('')
                  }}
                  onKeyDown={(e) => handleRoleKeyDown(e, idx)}
                >
                  <span className="public-role-opt-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="public-role-opt-name">{item.label}</span>
                  <span className="public-role-opt-desc">{item.description}</span>
                </button>
              )
            })}
          </div>

          <form className="public-auth-form" onSubmit={submit} noValidate>
            <AuthInputField
              id="login-email"
              type="email"
              label="Email Address"
              leadingIcon={<IconMail size={17} />}
              required
              autoComplete="email"
              placeholder="Email Address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />

            <AuthPasswordField
              id="login-password"
              label="Password"
              leadingIcon={<IconLock size={17} />}
              required
              autoComplete="current-password"
              placeholder="Password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />

            <div className="public-options-row">
              <label className="public-check-label">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                <span>Remember Me</span>
              </label>
              <Link className="public-inline-link" to="/forgot-password">
                Forgot Password?
              </Link>
            </div>

            {error && <AuthAlert variant="error">{error}</AuthAlert>}

            <button
              type="submit"
              className="public-btn public-btn--primary public-btn--full"
              disabled={loading}
            >
              {loading ? (
                <span className="ui-spinner" aria-hidden="true" />
              ) : (
                <IconLogin size={17} />
              )}
              <span>{loading ? 'Signing in...' : activeRoleMeta.buttonLabel}</span>
            </button>
          </form>

          <footer className="public-auth-footer">
            New to ResolveDesk?{' '}
            <Link className="public-inline-link" to="/register">
              Create a Customer Account.
            </Link>
          </footer>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
