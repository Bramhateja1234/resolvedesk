import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import {
  AuthAlert,
  AuthInputField,
  AuthPasswordField,
} from '../../components/auth/AuthFields'
import { PublicFooter, PublicHeader } from '../../components/public/PublicChrome'
import { IconLock, IconMail, IconPhone, IconUser } from '../../components/ui/Icons'
import { useAuth } from '../../context/useAuth'
import { getDefaultRouteForRole, isTokenValid } from '../../utils/auth'
import '../../styles/public-pages.css'

export function RegisterPage() {
  const navigate = useNavigate()
  const { user, setAuthSession } = useAuth()
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    acceptedTerms: false,
  })
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  if (user?.token && isTokenValid(user.token)) {
    return <Navigate to={getDefaultRouteForRole(user.role)} replace />
  }

  const strengthScore = [
    form.password.length >= 8,
    /[A-Z]/.test(form.password) && /[a-z]/.test(form.password),
    /\d/.test(form.password),
    /[^A-Za-z0-9]/.test(form.password),
  ].filter(Boolean).length

  const strengthLabel = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][strengthScore]

  async function submit(event) {
    event.preventDefault()
    if (loading) return
    setError('')
    setSuccess('')

    if (form.name.trim().length < 2) {
      setError('Please enter your full name.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Please provide a valid email address.')
      return
    }
    if (form.phone && !/^\+?[0-9\s().-]{7,20}$/.test(form.phone.trim())) {
      setError('Please enter a valid mobile number.')
      return
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (!form.acceptedTerms) {
      setError('Please accept the Terms and Conditions to continue.')
      return
    }

    setLoading(true)
    try {
      const { name, email, phone, password } = form
      const { data } = await api.post('/users/register', {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
      })
      setAuthSession(data)
      setSuccess('Account created successfully.')
      setTimeout(() => navigate(getDefaultRouteForRole(data.role), { replace: true }), 400)
    } catch (err) {
      setError(getApiError(err, 'Unable to create account'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="public-site">
      <PublicHeader />

      <main className="public-auth-main public-register" id="main-content" tabIndex="-1">
        <section className="public-auth-card public-auth-card--wide" aria-labelledby="register-heading">
          <header className="public-auth-head">
            <h2 id="register-heading" className="public-auth-title">
              Create Your Account
            </h2>
            <p className="public-auth-subtitle">
              Join ResolveDesk to get the best support experience.
            </p>
          </header>

          <form className="public-auth-form" onSubmit={submit} noValidate>
            <AuthInputField
              id="register-name"
              label="Full Name"
              leadingIcon={<IconUser size={17} />}
              required
              autoComplete="name"
              placeholder="Full Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />

            <AuthInputField
              id="register-email"
              type="email"
              label="Email Address"
              leadingIcon={<IconMail size={17} />}
              required
              autoComplete="email"
              placeholder="Email Address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />

            <AuthInputField
              id="register-phone"
              type="tel"
              label="Phone Number (Optional)"
              leadingIcon={<IconPhone size={17} />}
              autoComplete="tel"
              placeholder="Phone Number (Optional)"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />

            <AuthPasswordField
              id="register-password"
              label="Password"
              leadingIcon={<IconLock size={17} />}
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />

            {form.password && (
              <div className="public-strength" aria-live="polite">
                <div className="public-strength-top">
                  <span>Password strength</span>
                  <strong>{strengthLabel}</strong>
                </div>
                <div className="public-strength-track">
                  <span className={`public-strength-fill lvl-${strengthScore}`} />
                </div>
              </div>
            )}

            <AuthPasswordField
              id="register-confirm-password"
              label="Confirm Password"
              leadingIcon={<IconLock size={17} />}
              required
              autoComplete="new-password"
              placeholder="Confirm Password"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
            />

            <label className="public-check-label">
              <input
                type="checkbox"
                checked={form.acceptedTerms}
                onChange={(e) => setForm({ ...form, acceptedTerms: e.target.checked })}
              />
              <span>I agree to the Terms and Conditions.</span>
            </label>

            {error && <AuthAlert variant="error">{error}</AuthAlert>}
            {success && <AuthAlert variant="success">{success}</AuthAlert>}

            <button
              type="submit"
              className="public-btn public-btn--primary public-btn--full"
              disabled={loading}
            >
              {loading && <span className="ui-spinner" aria-hidden="true" />}
              <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
            </button>
          </form>

          <footer className="public-auth-footer">
            Already have an account?{' '}
            <Link className="public-inline-link" to="/login">
              Sign In
            </Link>
          </footer>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
