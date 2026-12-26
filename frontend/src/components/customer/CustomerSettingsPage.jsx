import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { normalizeRole } from '../../utils/auth'
import { Button } from '../ui/Button'
import { ErrorState, LoadingState } from '../ui/Feedback'
import {
  IconArrowRight,
  IconBell,
  IconLock,
  IconLogout,
  IconPlus,
  IconShield,
  IconUser,
} from '../ui/Icons'

function formatRegistrationDate(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

function sanitizeSafeError(err, fallback) {
  const raw = getApiError(err, fallback)
  if (
    !raw ||
    /Exception|Traceback|StackTrace|org\.springframework|java\.lang|Bearer\s+/i.test(raw)
  ) {
    return fallback
  }
  return raw
}

export function CustomerSettingsPage({
  notificationSummary = null,
  onOpenProfile,
  onOpenNotifications,
  onCreateTicket,
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const loadAccount = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const { data } = await api.get('/users/me')
      setProfile(data || null)
    } catch (err) {
      setLoadError(sanitizeSafeError(err, 'Unable to load your account settings right now.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function init() {
      setLoading(true)
      setLoadError('')
      try {
        const { data } = await api.get('/users/me')
        if (!cancelled) setProfile(data || null)
      } catch (err) {
        if (!cancelled) {
          setLoadError(sanitizeSafeError(err, 'Unable to load your account settings right now.'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  function handleSignOut() {
    logout()
    navigate('/login')
  }

  const displayName = profile?.name || user?.name || 'Customer'
  const displayEmail = profile?.email || user?.email || 'Not provided'
  const displayRole = normalizeRole(profile?.role || user?.role || 'CUSTOMER')
  const hasActiveFlag = typeof profile?.active === 'boolean'
  const memberSince = formatRegistrationDate(profile?.createdAt)
  const hasNotifSummary =
    notificationSummary &&
    typeof notificationSummary.totalCount === 'number' &&
    typeof notificationSummary.unreadCount === 'number'

  return (
    <div className="cp-settings-page">
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <h1 className="cp-page-title">Settings</h1>
          <p className="cp-subtitle">
            Review your account preferences, notification behavior, security options, and current
            session.
          </p>
        </div>
      </header>

      {loading ? (
        <section className="cp-card" aria-label="Loading settings">
          <div className="cp-settings-card-body">
            <LoadingState label="Loading your account settings..." rows={4} />
          </div>
        </section>
      ) : loadError ? (
        <section className="cp-card" aria-label="Settings load error">
          <div className="cp-settings-card-body">
            <ErrorState message={loadError} onRetry={loadAccount} />
          </div>
        </section>
      ) : (
        <div className="cp-settings-grid">
          {/* A. Account Preferences */}
          <section className="cp-card cp-settings-card" aria-label="Account Preferences">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconUser size={17} />
                </span>
                <h2 className="cp-card-title">Account Preferences</h2>
              </div>
            </div>

            <div className="cp-settings-card-body">
              <dl className="cp-settings-dl">
                <div className="cp-settings-dl-row">
                  <dt>Full Name</dt>
                  <dd>{displayName}</dd>
                </div>
                <div className="cp-settings-dl-row">
                  <dt>Registered Email</dt>
                  <dd>
                    <span>{displayEmail}</span>
                    <span className="cp-settings-tag">Read-only</span>
                  </dd>
                </div>
                <div className="cp-settings-dl-row">
                  <dt>Phone Number</dt>
                  <dd className={profile?.phone ? '' : 'is-muted'}>
                    {profile?.phone || 'Not provided'}
                  </dd>
                </div>
                <div className="cp-settings-dl-row">
                  <dt>Account Role</dt>
                  <dd>
                    <span className="cp-settings-role-pill">{displayRole}</span>
                  </dd>
                </div>
              </dl>

              <p className="cp-settings-note">
                Display theme, language, and timezone preferences are not configurable in
                ResolveDesk yet. To edit your name or phone number, visit My Profile.
              </p>

              <div className="cp-settings-actions">
                <Button variant="primary" size="sm" onClick={() => onOpenProfile?.()}>
                  Open My Profile
                  <IconArrowRight size={14} />
                </Button>
              </div>
            </div>
          </section>

          {/* B. Notification Preferences */}
          <section className="cp-card cp-settings-card" aria-label="Notification Preferences">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon cp-head-icon--purple" aria-hidden="true">
                  <IconBell size={17} />
                </span>
                <h2 className="cp-card-title">Notification Preferences</h2>
              </div>
            </div>

            <div className="cp-settings-card-body">
              {hasNotifSummary && (
                <div className="cp-settings-notif-stats" aria-label="Current notification counts">
                  <span className="cp-settings-stat-chip">
                    Total: <strong>{notificationSummary.totalCount}</strong>
                  </span>
                  <span className="cp-settings-stat-chip is-accent">
                    Unread: <strong>{notificationSummary.unreadCount}</strong>
                  </span>
                  {typeof notificationSummary.readCount === 'number' && (
                    <span className="cp-settings-stat-chip">
                      Read: <strong>{notificationSummary.readCount}</strong>
                    </span>
                  )}
                </div>
              )}

              <p className="cp-settings-copy">
                ResolveDesk automatically records in-app notifications for ticket lifecycle events
                (ticket created, agent assigned, agent replied, status updated, resolved, closed,
                reopened, and feedback saved).
              </p>

              <div className="cp-settings-disclosure" role="note">
                <strong>Not currently configurable</strong>
                <span>
                  Per-event notification opt-out toggles, ticket email notification preferences, and
                  browser push alerts are not supported by the current backend API. (Email delivery
                  is used only for password reset recovery links.)
                </span>
              </div>

              <div className="cp-settings-actions">
                <Button variant="secondary" size="sm" onClick={() => onOpenNotifications?.()}>
                  <IconBell size={14} />
                  Open Notification Center
                </Button>
              </div>
            </div>
          </section>

          {/* C. Security */}
          <section className="cp-card cp-settings-card" aria-label="Security">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon cp-head-icon--orange" aria-hidden="true">
                  <IconLock size={17} />
                </span>
                <h2 className="cp-card-title">Security</h2>
              </div>
            </div>

            <div className="cp-settings-card-body">
              <dl className="cp-settings-dl">
                {hasActiveFlag && (
                  <div className="cp-settings-dl-row">
                    <dt>Account Status</dt>
                    <dd>
                      <span
                        className={`cp-settings-status-pill ${
                          profile.active ? 'is-active' : 'is-inactive'
                        }`}
                      >
                        <span className="cp-settings-status-dot" aria-hidden="true" />
                        {profile.active ? 'Active' : 'Inactive'}
                      </span>
                    </dd>
                  </div>
                )}
                {memberSince && (
                  <div className="cp-settings-dl-row">
                    <dt>Member Since</dt>
                    <dd>{memberSince}</dd>
                  </div>
                )}
                <div className="cp-settings-dl-row">
                  <dt>Authentication</dt>
                  <dd>Stateless JWT bearer session</dd>
                </div>
              </dl>

              <p className="cp-settings-copy">
                Password changes use the verified email recovery workflow. Passwords and tokens are
                never displayed in this portal. Two-factor authentication (2FA) and active-device
                lists are not currently implemented.
              </p>

              <div className="cp-settings-actions">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('/forgot-password')}
                >
                  <IconLock size={14} />
                  Change Password
                </Button>
              </div>
            </div>
          </section>

          {/* D. Privacy and Account */}
          <section className="cp-card cp-settings-card" aria-label="Privacy and Account">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconShield size={17} />
                </span>
                <h2 className="cp-card-title">Privacy and Account</h2>
              </div>
            </div>

            <div className="cp-settings-card-body">
              <ul className="cp-settings-list">
                <li>
                  <strong>Editable by you:</strong> Full name and optional phone number via My
                  Profile.
                </li>
                <li>
                  <strong>Read-only / admin-managed:</strong> Registered email address, role,
                  account status, and Customer ID.
                </li>
                <li>
                  <strong>Data privacy:</strong> Only your own tickets, public ticket replies, and
                  personal notifications are accessible from your account.
                </li>
              </ul>

              <div className="cp-settings-disclosure" role="note">
                <strong>Self-service account deletion is not supported</strong>
                <span>
                  ResolveDesk does not provide an automated delete-account button. To request
                  account deletion, deactivation, or an email address update, please submit a
                  support ticket so an administrator can assist you securely.
                </span>
              </div>

              <div className="cp-settings-actions">
                <Button variant="secondary" size="sm" onClick={() => onCreateTicket?.()}>
                  <IconPlus size={14} />
                  Contact Support
                </Button>
              </div>
            </div>
          </section>

          {/* E. Session */}
          <section
            className="cp-card cp-settings-card cp-settings-card--full"
            aria-label="Session"
          >
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon cp-head-icon--red" aria-hidden="true">
                  <IconLogout size={17} />
                </span>
                <h2 className="cp-card-title">Session</h2>
              </div>
            </div>

            <div className="cp-settings-card-body cp-settings-session-body">
              <div className="cp-settings-session-copy">
                <p className="cp-settings-copy">
                  Signed in as <strong>{displayEmail}</strong> ({displayRole}). Signing out clears
                  your JWT authentication token from this browser and returns you to the sign-in
                  screen. Because JWT sessions are stateless, signing out affects this browser
                  only—there is no remote multi-device session revocation list yet.
                </p>
              </div>

              <div className="cp-settings-actions">
                <Button variant="danger" size="sm" onClick={handleSignOut}>
                  <IconLogout size={14} />
                  Sign Out
                </Button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
