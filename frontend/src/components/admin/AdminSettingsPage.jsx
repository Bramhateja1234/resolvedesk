import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { Button } from '../ui/Button'
import { Alert, Badge, ErrorState, LoadingState } from '../ui/Feedback'
import { FormField, Select } from '../ui/FormControls'
import { IconLock, IconLogout, IconServer, IconSettings, IconShield } from '../ui/Icons'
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

export function AdminSettingsPage({ onNavigateTab, onThemeChange }) {
  const { user: currentUser, logout } = useAuth()
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [prefs, setPrefs] = useState(null)
  const [secInfo, setSecInfo] = useState(null)
  const [healthMeta, setHealthMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')
  const [retryTick, setRetryTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const [prefRes, secRes, healthRes] = await Promise.allSettled([
          api.get('/users/me/preferences'),
          api.get('/users/me/security-info'),
          api.get('/admin/system-health'),
        ])
        if (cancelled) return
        if (prefRes.status !== 'fulfilled' || !prefRes.value.data || Array.isArray(prefRes.value.data)) {
          setLoadError(
            prefRes.status === 'rejected'
              ? getApiError(prefRes.reason, 'Unable to load account preferences')
              : 'Unable to load account preferences'
          )
          return
        }
        setPrefs(prefRes.value.data)
        setLoadError('')
        if (secRes.status === 'fulfilled' && secRes.value.data && !Array.isArray(secRes.value.data)) {
          setSecInfo(secRes.value.data)
        }
        if (healthRes.status === 'fulfilled' && healthRes.value.data && !Array.isArray(healthRes.value.data)) {
          setHealthMeta(healthRes.value.data)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [retryTick])

  async function handleSave(e) {
    e.preventDefault()
    if (!prefs || saving) return
    setSaving(true)
    setSaveError('')
    setSaveSuccess('')
    try {
      const payload = {
        theme: prefs.theme,
        language: prefs.language,
        timezone: prefs.timezone,
        dateFormat: prefs.dateFormat,
        emailNotifications: Boolean(prefs.emailNotifications),
        inAppNotifications: Boolean(prefs.inAppNotifications),
        ticketAssignmentAlerts: Boolean(prefs.ticketAssignmentAlerts),
        ticketStatusAlerts: Boolean(prefs.ticketStatusAlerts),
        systemAlerts: Boolean(prefs.systemAlerts),
      }
      const { data } = await api.put('/users/me/preferences', payload)
      setPrefs(data)
      onThemeChange?.(data.theme)
      setSaveSuccess('Preferences saved to your account.')
      showToast('Settings saved.')
    } catch (err) {
      setSaveError(getApiError(err, 'Unable to save preferences'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="ast-root">
      <div className="ast-header">
        <div className="ast-header-copy">
          <h1 className="ast-title">Settings</h1>
          <p className="ast-subtitle">
            Manage your personal preferences, notification choices, security info, and read-only server configuration.
          </p>
        </div>
      </div>

      {loading ? (
        <Card>
          <div className="ast-state-pad">
            <LoadingState label="Loading settings..." rows={4} />
          </div>
        </Card>
      ) : loadError ? (
        <Card>
          <div className="ast-state-pad">
            <ErrorState
              message={loadError}
              onRetry={() => {
                setLoading(true)
                setLoadError('')
                setRetryTick((t) => t + 1)
              }}
            />
          </div>
        </Card>
      ) : prefs ? (
        <form onSubmit={handleSave} className="ast-form" noValidate>
          {saveError && <Alert variant="error">{saveError}</Alert>}
          {saveSuccess && <Alert variant="success">{saveSuccess}</Alert>}

          <div className="ast-grid">
            <Card>
              <div className="ast-card-head">
                <div>
                  <h2><IconSettings size={16} /> Account Preferences</h2>
                  <p>Personal display preferences persisted in <code>user_preferences</code>.</p>
                </div>
                <Badge tone="brand">User-Specific</Badge>
              </div>
              <div className="ast-card-body">
                <FormField label="Layout Theme / Density" htmlFor="ast-theme">
                  <Select
                    id="ast-theme"
                    value={prefs.theme}
                    onChange={(e) => setPrefs((prev) => ({ ...prev, theme: e.target.value }))}
                  >
                    <option value="LIGHT">Standard Light</option>
                    <option value="COMPACT">Compact Density</option>
                  </Select>
                </FormField>

                <FormField
                  label="Language"
                  htmlFor="ast-language"
                  helper="Only English UI copy is currently bundled."
                >
                  <Select
                    id="ast-language"
                    value={prefs.language}
                    onChange={(e) => setPrefs((prev) => ({ ...prev, language: e.target.value }))}
                  >
                    <option value="en">English (en)</option>
                  </Select>
                </FormField>

                <FormField label="Time Zone" htmlFor="ast-timezone">
                  <Select
                    id="ast-timezone"
                    value={prefs.timezone}
                    onChange={(e) => setPrefs((prev) => ({ ...prev, timezone: e.target.value }))}
                  >
                    {TIMEZONES.includes(prefs.timezone) ? null : (
                      <option value={prefs.timezone}>{prefs.timezone}</option>
                    )}
                    {TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </Select>
                </FormField>

                <FormField label="Date Format" htmlFor="ast-date-format">
                  <Select
                    id="ast-date-format"
                    value={prefs.dateFormat}
                    onChange={(e) => setPrefs((prev) => ({ ...prev, dateFormat: e.target.value }))}
                  >
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  </Select>
                </FormField>
              </div>
            </Card>

            <Card>
              <div className="ast-card-head">
                <div>
                  <h2>Notification Preferences</h2>
                  <p>Stored exclusively for your Admin account (not global settings).</p>
                </div>
                <Badge tone="brand">User-Specific</Badge>
              </div>
              <div className="ast-card-body">
                {[
                  ['emailNotifications', 'Email notifications', 'Opt in/out of future SMTP email notifications'],
                  ['inAppNotifications', 'In-app notifications', 'Show updates in your notification feed'],
                  ['ticketAssignmentAlerts', 'Ticket assignment alerts', 'Notify on ticket assignment changes'],
                  ['ticketStatusAlerts', 'Ticket status alerts', 'Notify on status transitions and resolutions'],
                  ['systemAlerts', 'System alerts', 'Opt in/out of operational health notices'],
                ].map(([key, title, desc]) => (
                  <label key={key} className="ast-toggle-row">
                    <span>
                      <strong>{title}</strong>
                      <small>{desc}</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[key])}
                      onChange={(e) =>
                        setPrefs((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                    />
                  </label>
                ))}
                <p className="ast-inline-note">
                  These toggles persist to the database. Outbound email delivery requires SMTP configuration, and ticket event dispatch does not yet filter by per-user mute flags.
                </p>
              </div>
            </Card>
          </div>

          <div className="ast-save-bar">
            <span className="ast-updated">
              {prefs.updatedAt
                ? `Last saved: ${new Date(prefs.updatedAt).toLocaleString()}`
                : 'Using default preferences until saved.'}
            </span>
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              Save Preferences
            </Button>
          </div>

          <div className="ast-grid">
            <Card>
              <div className="ast-card-head">
                <div>
                  <h2><IconLock size={16} /> Security Settings</h2>
                  <p>Account security status and password access.</p>
                </div>
                <Badge tone="neutral">Account</Badge>
              </div>
              <div className="ast-card-body">
                <dl className="ast-kv-list">
                  <div>
                    <dt>Signed-in Email</dt>
                    <dd>{currentUser?.email || '—'}</dd>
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
                    <dt>Two-Factor Auth / Session Revocation</dt>
                    <dd>Not supported in current release</dd>
                  </div>
                </dl>
                <div className="ast-btn-row">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onNavigateTab?.('profile')}
                  >
                    Change Password
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      logout()
                      navigate('/login')
                    }}
                  >
                    <IconLogout size={14} />
                    Sign Out
                  </Button>
                </div>
              </div>
            </Card>

            <Card>
              <div className="ast-card-head">
                <div>
                  <h2><IconServer size={16} /> Application Settings</h2>
                  <p>Read-only infrastructure status (secrets cannot be edited in the UI).</p>
                </div>
                <Badge tone="info">Global • Read-Only</Badge>
              </div>
              <div className="ast-card-body">
                <dl className="ast-kv-list">
                  <div>
                    <dt>Active Profile(s)</dt>
                    <dd>{healthMeta?.backend?.activeProfiles?.join(', ') || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>AI Integration</dt>
                    <dd>
                      <Badge tone={healthMeta?.ai?.configured ? 'success' : 'info'}>
                        {healthMeta?.ai?.configured ? 'Configured' : 'Fallback Mode'}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>Email (SMTP)</dt>
                    <dd>
                      <Badge tone={healthMeta?.email?.smtpConfigured ? 'success' : 'neutral'}>
                        {healthMeta?.email?.smtpConfigured ? 'Configured' : 'Not Configured'}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>Database Schema</dt>
                    <dd>{healthMeta?.database?.schemaVersion ? `v${healthMeta.database.schemaVersion}` : 'Unavailable'}</dd>
                  </div>
                </dl>
                <p className="ast-inline-note">
                  <IconShield size={13} /> To change <code>JWT_SECRET</code>, <code>DB_PASSWORD</code>, <code>SMTP_*</code>, or <code>OPENAI_API_KEY</code>, update server environment variables and restart the backend.
                </p>
                <div className="ast-btn-row">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onNavigateTab?.('health')}
                  >
                    Open System Health
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </form>
      ) : null}
    </div>
  )
}
