import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import { AuthAlert, AuthInputField } from '../../components/auth/AuthFields'
import { PublicFooter, PublicHeader } from '../../components/public/PublicChrome'
import { IconMail } from '../../components/ui/Icons'
import '../../styles/public-pages.css'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (loading) return
    setError('')
    setMessage('')

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid account email address.')
      return
    }

    setLoading(true)
    try {
      const { data } = await api.post('/users/forgot-password', { email: email.trim() })
      setMessage(data.message || 'If the email exists, a reset link has been sent.')
    } catch (err) {
      setError(getApiError(err, 'Unable to process request'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="public-site">
      <PublicHeader />

      <main className="public-auth-main" id="main-content" tabIndex="-1">
        <section className="public-auth-card" aria-labelledby="forgot-heading">
          <header className="public-auth-head">
            <h2 id="forgot-heading" className="public-auth-title">
              Reset Password
            </h2>
            <p className="public-auth-subtitle">
              Enter your email address and we will send recovery instructions if an account matches.
            </p>
          </header>

          <form className="public-auth-form" onSubmit={submit} noValidate>
            <AuthInputField
              id="forgot-email"
              type="email"
              label="Email Address"
              leadingIcon={<IconMail size={17} />}
              required
              autoComplete="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            {error && <AuthAlert variant="error">{error}</AuthAlert>}
            {message && <AuthAlert variant="success">{message}</AuthAlert>}

            <button
              type="submit"
              className="public-btn public-btn--primary public-btn--full"
              disabled={loading}
            >
              {loading && <span className="ui-spinner" aria-hidden="true" />}
              <span>{loading ? 'Sending reset link...' : 'Send reset link'}</span>
            </button>
          </form>

          <footer className="public-auth-footer">
            Remembered your password?{' '}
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
