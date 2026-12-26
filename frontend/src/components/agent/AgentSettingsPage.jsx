import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { Button } from '../ui/Button'
import { Alert, Badge, ErrorState, LoadingState } from '../ui/Feedback'
import { FormField, Input, Select } from '../ui/FormControls'
import {
  IconBell,
  IconCheck,
  IconLock,
  IconLogout,
  IconRefresh,
  IconSettings,
  IconShield,
} from '../ui/Icons'
import { ConfirmDialog } from '../ui/Overlay'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
]

function checkPasswordStrength(pwd) {
  const v = String(pwd || '')
  return {
    length: v.length >= 8 && v.length <= 100,
    upper: /[A-Z]/.test(v),
    lower: /[a-z]/.test(v),
    digit: /\d/.test(v),
  }
}

function prefsEqual(a, b) {
  if (!a || !b) return true
  return (
    a.theme === b.theme &&
    a.language === b.language &&
    a.timezone === b.timezone &&
    a.dateFormat === b.dateFormat &&
    Boolean(a.emailNotifications) === Boolean(b.emailNotifications) &&
    Boolean(a.inAppNotifications) === Boolean(b.inAppNotifications) &&
    Boolean(a.ticketAssignmentAlerts) === Boolean(b.ticketAssignmentAlerts) &&
    Boolean(a.ticketStatusAlerts) === Boolean(b.ticketStatusAlerts) &&
    Boolean(a.systemAlerts) === Boolean(b.systemAlerts)
  )
}

export function AgentSettingsPage({ onNavigateNotifications, onThemeChange }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [savedPrefs, setSavedPrefs] = useState(null)
  const [draftPrefs, setDraftPrefs] = useState(null)
  const [secInfo, setSecInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [localTick, setLocalTick] = useState(0)

  const [savingPrefs, setSavingPrefs] = useState(false)
  const [prefsError, setPrefsError] = useState('')
  const [prefsSuccess, setPrefsSuccess] = useState('')

  // Password change (reuses existing POST /api/users/change-password)
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [savingPwd, setSavingPwd] = useState(false)
  const [pwdError, setPwdError] = useState('')
  const [pwdSuccess, setPwdSuccess] = useState('')

  const [confirmSignOut, setConfirmSignOut] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function loadSettings() {
      try {
        const [prefRes, secRes] = await Promise.allSettled([
          api.get('/users/me/preferences'),
          api.get('/users/me/security-info'),
        ])
        if (cancelled) return

        if (
          prefRes.status !== 'fulfilled' ||
          !prefRes.value?.data ||
          Array.isArray(prefRes.value.data)
        ) {
          setLoadError(
            prefRes.status === 'rejected'
              ? getApiError(prefRes.reason, 'Unable to load your settings')
              : 'Unable to parse settings response.'
          )
          return
        }
        const loaded = prefRes.value.data
        setSavedPrefs(loaded)
        setDraftPrefs(loaded)
        onThemeChange?.(loaded.theme)
        setLoadError('')

        if (
          secRes.status === 'fulfilled' &&
          secRes.value?.data &&
          !Array.isArray(secRes.value.data)
        ) {
          setSecInfo(secRes.value.data)
        } else {
          setSecInfo(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadSettings()
    return () => {
      cancelled = true
    }
  }, [localTick, onThemeChange])

  const handleRefresh = useCallback(() => {
    setLoading(true)
    setLoadError('')
    setPrefsError('')
    setPrefsSuccess('')
    setLocalTick((t) => t + 1)
  }, [])

  const dirty = !prefsEqual(savedPrefs, draftPrefs)

  function handleCancelPrefs() {
    if (!savedPrefs) return
    setDraftPrefs(savedPrefs)
    setPrefsError('')
    setPrefsSuccess('')
  }

  async function handleSavePrefs(event) {
    event.preventDefault()
    if (!draftPrefs || savingPrefs) return
    setSavingPrefs(true)
    setPrefsError('')
    setPrefsSuccess('')
    try {
      const payload = {
        theme: draftPrefs.theme,
        language: draftPrefs.language,
        timezone: draftPrefs.timezone,
        dateFormat: draftPrefs.dateFormat,
        emailNotifications: Boolean(draftPrefs.emailNotifications),
        inAppNotifications: Boolean(draftPrefs.inAppNotifications),
        ticketAssignmentAlerts: Boolean(draftPrefs.ticketAssignmentAlerts),
        ticketStatusAlerts: Boolean(draftPrefs.ticketStatusAlerts),
        systemAlerts: Boolean(draftPrefs.systemAlerts),
      }
      const { data } = await api.put('/users/me/preferences', payload)
      setSavedPrefs(data)
      setDraftPrefs(data)
      onThemeChange?.(data.theme)
      setPrefsSuccess('Preferences saved to your account.')
      showToast('Settings saved successfully.', 'success')
    } catch (err) {
      setPrefsError(getApiError(err, 'Unable to save preferences'))
    } finally {
      setSavingPrefs(false)
    }
  }

  async function handleChangePassword(event) {
    event.preventDefault()
    if (savingPwd) return
    setPwdError('')
    setPwdSuccess('')

    const checks = checkPasswordStrength(pwdForm.newPassword)
    if (!pwdForm.currentPassword) {
      setPwdError('Current password is required.')
      return
    }
    if (!checks.length || !checks.upper || !checks.lower || !checks.digit) {
      setPwdError(
        'New password must be 8–100 characters and include uppercase, lowercase, and a number.'
      )
      return
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      setPwdError('New password and confirmation do not match.')
      return
    }

    setSavingPwd(true)
    try {
      await api.post('/users/change-password', {
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
        confirmPassword: pwdForm.confirmPassword,
      })
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setPwdSuccess('Password changed successfully.')
      showToast('Password updated.', 'success')
    } catch (err) {
      setPwdError(getApiError(err, 'Unable to change password'))
    } finally {
      setSavingPwd(false)
    }
  }

  const strength = checkPasswordStrength(pwdForm.newPassword)

  return (
    <div className="agst-root">
      <header className="agst-header">
        <div className="agst-header-copy">
          <h1 className="agst-title">Settings</h1>
          <p className="agst-subtitle">
            Manage your display preferences, saved notification choices, and account security.
          </p>
        </div>

        <div className="agst-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={handleRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      {loading && !draftPrefs ? (
        <Card>
          <div className="agst-state-pad">
            <LoadingState label="Loading your settings..." rows={5} />
          </div>
        </Card>
      ) : loadError && !draftPrefs ? (
        <Card>
          <div className="agst-state-pad">
            <ErrorState message={loadError} onRetry={handleRefresh} />
          </div>
        </Card>
      ) : draftPrefs ? (
        <>
          <form onSubmit={handleSavePrefs} className="agst-form" noValidate>
            {prefsError && <Alert variant="error">{prefsError}</Alert>}
            {prefsSuccess && <Alert variant="success">{prefsSuccess}</Alert>}

            <div className="agst-grid">
              <Card>
                <div className="agst-card-head">
                  <div>
                    <h2>
                      <IconSettings size={16} aria-hidden="true" />
                      Appearance &amp; Locale
                    </h2>
                    <p>Personal display preferences persisted in <code>user_preferences</code>.</p>
                  </div>
                  <Badge tone="brand">Saved</Badge>
                </div>

                <div className="agst-card-body">
                  <FormField
                    label="Layout Density / Theme"
                    htmlFor="agst-theme"
                    helper="Standard Light and Compact Density are supported. Dark mode is not implemented."
                  >
                    <Select
                      id="agst-theme"
                      value={draftPrefs.theme}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({ ...prev, theme: e.target.value }))
                      }
                    >
                      <option value="LIGHT">Standard Light</option>
                      <option value="COMPACT">Compact Density</option>
                    </Select>
                  </FormField>

                  <FormField
                    label="Language"
                    htmlFor="agst-language"
                    helper="Only English (en) UI copy is currently bundled in ResolveDesk."
                  >
                    <Select
                      id="agst-language"
                      value={draftPrefs.language}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({ ...prev, language: e.target.value }))
                      }
                    >
                      <option value="en">English (en)</option>
                    </Select>
                  </FormField>

                  <FormField
                    label="Time Zone (saved preference)"
                    htmlFor="agst-timezone"
                    helper="Stored on your account; pages currently format dates using browser locale or server timezone."
                  >
                    <Select
                      id="agst-timezone"
                      value={draftPrefs.timezone}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({ ...prev, timezone: e.target.value }))
                      }
                    >
                      {!TIMEZONES.includes(draftPrefs.timezone) && (
                        <option value={draftPrefs.timezone}>{draftPrefs.timezone}</option>
                      )}
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <FormField
                    label="Date Format (saved preference)"
                    htmlFor="agst-date-format"
                    helper="Stored on your account; global date formatting integration is not yet enabled."
                  >
                    <Select
                      id="agst-date-format"
                      value={draftPrefs.dateFormat}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({ ...prev, dateFormat: e.target.value }))
                      }
                    >
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    </Select>
                  </FormField>
                </div>
              </Card>

              <Card>
                <div className="agst-card-head">
                  <div>
                    <h2>
                      <IconBell size={16} aria-hidden="true" />
                      Notification Preferences
                    </h2>
                    <p>Saved choices stored exclusively for your agent account.</p>
                  </div>
                  <Badge tone="warning">Saved Only</Badge>
                </div>

                <div className="agst-card-body">
                  {[
                    ['inAppNotifications', 'In-app notifications', 'Preferred visibility inside your Agent Notifications feed'],
                    ['ticketAssignmentAlerts', 'Ticket assignment alerts', 'Preferred alerts when tickets are assigned or reassigned to you'],
                    ['ticketStatusAlerts', 'Ticket status alerts', 'Preferred alerts on status updates, reopens, and resolutions'],
                    ['emailNotifications', 'Email notifications', 'Opt-in preference for future SMTP email notifications'],
                    ['systemAlerts', 'System alerts', 'Opt-in preference for future operational notices'],
                  ].map(([key, title, desc]) => (
                    <label key={key} className="agst-toggle-row">
                      <span>
                        <strong>{title}</strong>
                        <small>{desc}</small>
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(draftPrefs[key])}
                        onChange={(e) =>
                          setDraftPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                      />
                    </label>
                  ))}

                  <p className="agst-disclosure">
                    <strong>Dispatch Disclosure:</strong> These toggles persist to{' '}
                    <code>user_preferences</code>, but backend notification dispatch (
                    <code>NotificationServiceImpl</code>) does not yet filter out alerts based on
                    per-user mute flags. Outbound email delivery also requires server SMTP
                    configuration.
                  </p>

                  {onNavigateNotifications && (
                    <div>
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={onNavigateNotifications}
                      >
                        Open Notification Feed
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            </div>

            <Card>
              <div className="agst-save-bar">
                <span className="agst-updated">
                  {savedPrefs?.updatedAt
                    ? `Last saved: ${new Date(savedPrefs.updatedAt).toLocaleString()}`
                    : 'Using default preferences until saved.'}
                </span>
                <div className="agst-save-actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!dirty || savingPrefs}
                    onClick={handleCancelPrefs}
                  >
                    Cancel Changes
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={savingPrefs}
                    disabled={!dirty || savingPrefs}
                  >
                    <IconCheck size={14} />
                    Save Preferences
                  </Button>
                </div>
              </div>
            </Card>
          </form>

          <div className="agst-grid">
            <Card>
              <div className="agst-card-head">
                <div>
                  <h2>
                    <IconLock size={16} aria-hidden="true" />
                    Change Password
                  </h2>
                  <p>Reuses the authenticated BCrypt-protected password update workflow.</p>
                </div>
                <Badge tone="brand">Active</Badge>
              </div>

              <form className="agst-card-body" onSubmit={handleChangePassword} noValidate>
                {pwdError && <Alert variant="error">{pwdError}</Alert>}
                {pwdSuccess && <Alert variant="success">{pwdSuccess}</Alert>}

                <FormField label="Current Password" htmlFor="agst-cur-pwd" required>
                  <Input
                    id="agst-cur-pwd"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={pwdForm.currentPassword}
                    onChange={(e) =>
                      setPwdForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                    }
                  />
                </FormField>

                <FormField label="New Password" htmlFor="agst-new-pwd" required>
                  <Input
                    id="agst-new-pwd"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={pwdForm.newPassword}
                    onChange={(e) =>
                      setPwdForm((prev) => ({ ...prev, newPassword: e.target.value }))
                    }
                  />
                </FormField>

                <ul className="agst-strength" aria-label="Password strength requirements">
                  <li className={strength.length ? 'is-ok' : ''}>
                    <IconCheck size={12} /> 8–100 characters
                  </li>
                  <li className={strength.upper ? 'is-ok' : ''}>
                    <IconCheck size={12} /> Uppercase letter
                  </li>
                  <li className={strength.lower ? 'is-ok' : ''}>
                    <IconCheck size={12} /> Lowercase letter
                  </li>
                  <li className={strength.digit ? 'is-ok' : ''}>
                    <IconCheck size={12} /> Number (0–9)
                  </li>
                </ul>

                <FormField label="Confirm New Password" htmlFor="agst-cfm-pwd" required>
                  <Input
                    id="agst-cfm-pwd"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={pwdForm.confirmPassword}
                    onChange={(e) =>
                      setPwdForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                    }
                  />
                </FormField>

                <div className="agst-btn-row">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={savingPwd}
                    disabled={savingPwd}
                  >
                    Update Password
                  </Button>
                </div>
              </form>
            </Card>

            <Card>
              <div className="agst-card-head">
                <div>
                  <h2>
                    <IconShield size={16} aria-hidden="true" />
                    Security &amp; Session
                  </h2>
                  <p>Read-only security status and sign-out controls for your account.</p>
                </div>
                <Badge tone="neutral">Account</Badge>
              </div>

              <div className="agst-card-body">
                <dl className="agst-kv-list">
                  <div>
                    <dt>Signed-in Email</dt>
                    <dd>{user?.email || '—'}</dd>
                  </div>
                  <div>
                    <dt>Account Status</dt>
                    <dd>
                      <Badge tone={secInfo?.accountActive !== false ? 'success' : 'neutral'} dot>
                        {secInfo?.accountActive !== false ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>Last Login</dt>
                    <dd>
                      {secInfo?.lastLoginAt
                        ? new Date(secInfo.lastLoginAt).toLocaleString()
                        : 'Not recorded yet'}
                    </dd>
                  </div>
                  <div>
                    <dt>Two-Factor Authentication</dt>
                    <dd className="is-muted">Not supported in current release</dd>
                  </div>
                  <div>
                    <dt>Session Revocation</dt>
                    <dd className="is-muted">Not supported in current release</dd>
                  </div>
                  <div>
                    <dt>Role &amp; Permissions</dt>
                    <dd className="is-muted">Managed by administrators only</dd>
                  </div>
                </dl>

                <p className="agst-disclosure">
                  Password hashes, reset tokens, and internal security fields are never returned or
                  logged.
                </p>

                <div className="agst-btn-row">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setConfirmSignOut(true)}
                  >
                    <IconLogout size={14} />
                    Sign Out
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </>
      ) : null}

      <ConfirmDialog
        open={confirmSignOut}
        title="Sign out of ResolveDesk?"
        description="You will be returned to the login page and must sign in again to access the Agent Portal."
        confirmLabel="Sign Out"
        danger
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false)
          logout()
          navigate('/login')
        }}
      />
    </div>
  )
}
