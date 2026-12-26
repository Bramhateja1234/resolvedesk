import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import { AuthAlert, AuthPasswordField } from '../../components/auth/AuthFields'
import { PublicFooter, PublicHeader } from '../../components/public/PublicChrome'
import { IconLock } from '../../components/ui/Icons'
import '../../styles/public-pages.css'

export function ResetPasswordPage() {
  const { token } = useParams()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (loading) return
    setError('')
    setMessage('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    setLoading(true)
    try {
      await api.post('/users/reset-password', { token, password })
      setMessage('Password updated successfully. Redirecting to sign in...')
      setTimeout(() => navigate('/login', { replace: true }), 900)
    } catch (err) {
      setError(getApiError(err, 'Unable to reset password'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="public-site">
      <PublicHeader />

      <main className="public-auth-main" id="main-content" tabIndex="-1">
        <section className="public-auth-card" aria-label="Password reset form">
          <header className="public-auth-head">
            <h2 id="reset-heading" className="public-auth-title">
              Choose a New Password
            </h2>
            <p className="public-auth-subtitle">
              Create a strong new password for your ResolveDesk account.
            </p>
          </header>

          <form className="public-auth-form" onSubmit={submit} noValidate>
            <AuthPasswordField
              id="reset-password"
              label="New password"
              leadingIcon={<IconLock size={17} />}
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              helper="Use at least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && <AuthAlert variant="error">{error}</AuthAlert>}
            {message && <AuthAlert variant="success">{message}</AuthAlert>}

            <button
              type="submit"
              className="public-btn public-btn--primary public-btn--full"
              disabled={loading}
            >
              {loading && <span className="ui-spinner" aria-hidden="true" />}
              <span>{loading ? 'Updating password...' : 'Update password'}</span>
            </button>
          </form>

          <footer className="public-auth-footer">
            <Link className="public-inline-link" to="/login">
              Back to sign in
            </Link>
          </footer>
        </section>
      </main>

      <PublicFooter />
    </div>
  )
}
