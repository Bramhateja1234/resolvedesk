import { useCallback, useEffect, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { normalizeRole } from '../../utils/auth'
import { Button } from '../ui/Button'
import { Alert, Badge, ErrorState, LoadingState } from '../ui/Feedback'
import { FormField, Input } from '../ui/FormControls'
import {
  IconCalendar,
  IconCheck,
  IconRefresh,
  IconShield,
  IconUser,
} from '../ui/Icons'
import { Avatar, Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

function formatDateTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return String(value)
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function validateProfileFields(name, phone) {
  const errors = {}
  const trimmedName = String(name || '').trim()
  const trimmedPhone = String(phone || '').trim()

  if (!trimmedName) {
    errors.name = 'Full name is required.'
  } else if (trimmedName.length < 2) {
    errors.name = 'Full name must be at least 2 characters.'
  } else if (trimmedName.length > 100) {
    errors.name = 'Full name must be at most 100 characters.'
  }

  if (
    trimmedPhone &&
    (trimmedPhone.length > 25 || !/^(?=.*\d)[0-9+()\-\s]{5,25}$/.test(trimmedPhone))
  ) {
    errors.phone = 'Enter a valid mobile number (5–25 digits and standard symbols).'
  }
  return errors
}

export function AgentProfilePage({ refreshVersion = 0 }) {
  const { updateAuthUser } = useAuth()
  const { showToast } = useToast()

  const [profile, setProfile] = useState(null)
  const [secInfo, setSecInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [localTick, setLocalTick] = useState(0)

  const [editing, setEditing] = useState(false)
  const [nameInput, setNameInput] = useState('')
  const [phoneInput, setPhoneInput] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function loadProfile() {
      try {
        const [meRes, secRes] = await Promise.allSettled([
          api.get('/users/me'),
          api.get('/users/me/security-info'),
        ])
        if (cancelled) return

        if (meRes.status !== 'fulfilled' || !meRes.value?.data?.userId) {
          setError(
            meRes.status === 'rejected'
              ? getApiError(meRes.reason, 'Unable to load your profile')
              : 'Unable to parse profile response.'
          )
          return
        }
        const me = meRes.value.data
        setProfile(me)
        setNameInput(me.name || '')
        setPhoneInput(me.phone || '')
        setError('')

        if (secRes.status === 'fulfilled' && secRes.value?.data && !Array.isArray(secRes.value.data)) {
          setSecInfo(secRes.value.data)
        } else {
          setSecInfo(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadProfile()
    return () => {
      cancelled = true
    }
  }, [localTick, refreshVersion])

  const handleRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setSaveSuccess('')
    setLocalTick((t) => t + 1)
  }, [])

  function handleStartEdit() {
    setNameInput(profile?.name || '')
    setPhoneInput(profile?.phone || '')
    setFieldErrors({})
    setSaveError('')
    setSaveSuccess('')
    setEditing(true)
  }

  function handleCancelEdit() {
    setNameInput(profile?.name || '')
    setPhoneInput(profile?.phone || '')
    setFieldErrors({})
    setSaveError('')
    setEditing(false)
  }

  async function handleSave(event) {
    event.preventDefault()
    if (saving || !profile) return

    setSaveError('')
    setSaveSuccess('')
    const validation = validateProfileFields(nameInput, phoneInput)
    setFieldErrors(validation)
    if (Object.keys(validation).length > 0) return

    setSaving(true)
    try {
      const payload = {
        name: nameInput.trim(),
        phone: phoneInput.trim() || null,
      }
      const { data } = await api.put('/users/me', payload)
      setProfile(data)
      setNameInput(data.name || '')
      setPhoneInput(data.phone || '')
      updateAuthUser({ name: data.name, phone: data.phone })
      setEditing(false)
      setSaveSuccess('Your profile has been updated.')
      showToast('Profile updated successfully.', 'success')
    } catch (err) {
      const apiMsg = getApiError(err, 'Unable to update your profile')
      const backendFieldErrors = err?.response?.data?.fieldErrors
      if (backendFieldErrors && typeof backendFieldErrors === 'object') {
        setFieldErrors(backendFieldErrors)
      }
      setSaveError(apiMsg)
    } finally {
      setSaving(false)
    }
  }

  const roleLabel = normalizeRole(profile?.role || 'AGENT')
  const isActive = profile?.active !== false

  return (
    <div className="agpf-root">
      <header className="agpf-header">
        <div className="agpf-header-copy">
          <h1 className="agpf-title">My Profile</h1>
          <p className="agpf-subtitle">
            View and manage your authenticated support agent profile.
          </p>
        </div>

        <div className="agpf-header-actions">
          {profile && !editing && (
            <Button variant="primary" size="sm" onClick={handleStartEdit}>
              <IconUser size={14} />
              Edit Profile
            </Button>
          )}
          <Button variant="secondary" size="sm" loading={loading} onClick={handleRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      {loading && !profile ? (
        <Card>
          <div className="agpf-state-pad">
            <LoadingState label="Loading your profile..." rows={5} />
          </div>
        </Card>
      ) : error && !profile ? (
        <Card>
          <div className="agpf-state-pad">
            <ErrorState message={error} onRetry={handleRefresh} />
          </div>
        </Card>
      ) : profile ? (
        <>
          <Card>
            <div className="agpf-hero">
              <Avatar name={profile.name} size="lg" />
              <div className="agpf-hero-copy">
                <div className="agpf-hero-badges">
                  <Badge tone="brand">{roleLabel}</Badge>
                  <Badge tone={isActive ? 'success' : 'neutral'} dot>
                    {isActive ? 'ACTIVE' : 'INACTIVE'}
                  </Badge>
                </div>
                <h2 className="agpf-hero-name">{profile.name}</h2>
                <p className="agpf-hero-email">{profile.email}</p>
                <p className="agpf-hero-meta">
                  Agent ID #{profile.userId}
                  {' · '}
                  Member since {formatDateTime(profile.createdAt)}
                </p>
              </div>
            </div>
            <div className="agpf-photo-note">
              <IconUser size={14} aria-hidden="true" />
              <span>
                Profile photo upload is not supported in ResolveDesk. Initials are displayed safely instead.
              </span>
            </div>
          </Card>

          {saveSuccess && (
            <Alert variant="success">{saveSuccess}</Alert>
          )}

          <div className="agpf-grid">
            <Card>
              <div className="agpf-card-head">
                <div>
                  <h2>Personal Information</h2>
                  <p>
                    {editing
                      ? 'Update your display name or optional mobile number.'
                      : 'Email, role, and account status remain read-only for security.'}
                  </p>
                </div>
                {!editing && (
                  <Button variant="soft" size="sm" onClick={handleStartEdit}>
                    Edit
                  </Button>
                )}
              </div>

              {editing ? (
                <form className="agpf-form" onSubmit={handleSave} noValidate>
                  {saveError && <Alert variant="error">{saveError}</Alert>}

                  <FormField
                    label="Full Name"
                    htmlFor="agpf-name"
                    error={fieldErrors.name}
                    required
                  >
                    <Input
                      id="agpf-name"
                      maxLength={100}
                      required
                      value={nameInput}
                      onChange={(e) => {
                        setNameInput(e.target.value)
                        if (fieldErrors.name) {
                          setFieldErrors((prev) => ({ ...prev, name: undefined }))
                        }
                      }}
                    />
                  </FormField>

                  <FormField
                    label="Mobile Number"
                    htmlFor="agpf-phone"
                    error={fieldErrors.phone}
                    helper="Optional (5–25 digits and +, -, (), spaces). Leave blank to clear."
                  >
                    <Input
                      id="agpf-phone"
                      maxLength={25}
                      placeholder="+1 555 0100"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value)
                        if (fieldErrors.phone) {
                          setFieldErrors((prev) => ({ ...prev, phone: undefined }))
                        }
                      }}
                    />
                  </FormField>

                  <FormField
                    label="Email Address (read-only)"
                    htmlFor="agpf-email"
                    helper="Verified email change workflow is not enabled in the current platform."
                  >
                    <Input id="agpf-email" value={profile.email || ''} disabled readOnly />
                  </FormField>

                  <div className="agpf-readonly-pair">
                    <div>
                      <span className="agpf-ro-label">Role</span>
                      <Badge tone="brand">{roleLabel}</Badge>
                    </div>
                    <div>
                      <span className="agpf-ro-label">Account Status</span>
                      <Badge tone={isActive ? 'success' : 'neutral'} dot>
                        {isActive ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </div>
                  </div>

                  <div className="agpf-form-actions">
                    <Button type="submit" variant="primary" size="sm" loading={saving} disabled={saving}>
                      <IconCheck size={14} />
                      Save Changes
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      onClick={handleCancelEdit}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <dl className="agpf-dl">
                  <div className="agpf-dl-row">
                    <dt>Full Name</dt>
                    <dd>{profile.name}</dd>
                  </div>
                  <div className="agpf-dl-row">
                    <dt>Email Address</dt>
                    <dd>{profile.email}</dd>
                  </div>
                  <div className="agpf-dl-row">
                    <dt>Mobile Number</dt>
                    <dd className={!profile.phone ? 'is-muted' : ''}>
                      {profile.phone || 'Not provided'}
                    </dd>
                  </div>
                  <div className="agpf-dl-row">
                    <dt>Role</dt>
                    <dd>
                      <Badge tone="brand">{roleLabel}</Badge>
                    </dd>
                  </div>
                  <div className="agpf-dl-row">
                    <dt>Account Status</dt>
                    <dd>
                      <Badge tone={isActive ? 'success' : 'neutral'} dot>
                        {isActive ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </dd>
                  </div>
                </dl>
              )}
            </Card>

            <Card>
              <div className="agpf-card-head">
                <div>
                  <h2>Professional Information</h2>
                  <p>Verified account metadata persisted by ResolveDesk.</p>
                </div>
                <Badge tone="info">
                  <IconCalendar size={12} />
                  Read-only
                </Badge>
              </div>

              <dl className="agpf-dl">
                <div className="agpf-dl-row">
                  <dt>Agent Identifier</dt>
                  <dd>#{profile.userId}</dd>
                </div>
                <div className="agpf-dl-row">
                  <dt>Assigned Role</dt>
                  <dd>{roleLabel}</dd>
                </div>
                <div className="agpf-dl-row">
                  <dt>Account Created</dt>
                  <dd>{formatDateTime(profile.createdAt)}</dd>
                </div>
                <div className="agpf-dl-row">
                  <dt>Last Login</dt>
                  <dd className={!secInfo?.lastLoginAt ? 'is-muted' : ''}>
                    {secInfo?.lastLoginAt ? formatDateTime(secInfo.lastLoginAt) : 'Not recorded yet'}
                  </dd>
                </div>
                <div className="agpf-dl-row">
                  <dt>Department / Team</dt>
                  <dd className="is-muted">Not configured in current data model</dd>
                </div>
                <div className="agpf-dl-row">
                  <dt>Profile Photo Upload</dt>
                  <dd className="is-muted">Not supported (initials shown)</dd>
                </div>
                <div className="agpf-dl-row">
                  <dt>Email Change</dt>
                  <dd className="is-muted">Read-only (no verification flow enabled)</dd>
                </div>
              </dl>
            </Card>
          </div>

          <Card>
            <div className="agpf-security-note">
              <IconShield size={16} aria-hidden="true" />
              <span>
                <strong>Security &amp; Ownership:</strong> Profile reads and updates are scoped strictly to your JWT-authenticated account (<code>GET /api/users/me</code>, <code>PUT /api/users/me</code>). User ID, role, account status, and email cannot be modified here. Password management and preferences are available in Settings.
              </span>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  )
}
