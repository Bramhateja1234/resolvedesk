import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { normalizeRole } from '../../utils/auth'
import { Button } from '../ui/Button'
import { Alert, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { FormField, Input } from '../ui/FormControls'
import {
  IconBell,
  IconCheck,
  IconClose,
  IconLock,
  IconPlus,
  IconShield,
  IconUser,
} from '../ui/Icons'
import { Avatar } from '../ui/Surface'

const NAME_MIN = 2
const NAME_MAX = 100
const PHONE_MAX = 25
const PHONE_PATTERN = /^(?=.*\d)[0-9+()\-\s]{5,25}$/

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

function validateProfileDraft(nameValue, phoneValue) {
  const errors = {}
  const trimmedName = String(nameValue || '').trim()
  const trimmedPhone = String(phoneValue || '').trim()

  if (!trimmedName) {
    errors.name = 'Name is required.'
  } else if (trimmedName.length < NAME_MIN || trimmedName.length > NAME_MAX) {
    errors.name = `Name must be between ${NAME_MIN} and ${NAME_MAX} characters.`
  }

  if (trimmedPhone) {
    if (trimmedPhone.length > PHONE_MAX) {
      errors.phone = `Phone number must be at most ${PHONE_MAX} characters.`
    } else if (!PHONE_PATTERN.test(trimmedPhone)) {
      errors.phone = 'Please enter a valid phone number.'
    }
  }

  return errors
}

export function CustomerProfilePage({ onCreateTicket, onOpenNotifications }) {
  const navigate = useNavigate()
  const { updateAuthUser } = useAuth()
  const savingRef = useRef(false)
  const nameInputRef = useRef(null)

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [editing, setEditing] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [draftPhone, setDraftPhone] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveSuccess, setSaveSuccess] = useState('')

  const loadProfile = useCallback(async ({ showSpinner = true } = {}) => {
    if (showSpinner) setLoading(true)
    setLoadError('')
    try {
      const { data } = await api.get('/users/me')
      if (!data || (!data.email && !data.name)) {
        setProfile(null)
      } else {
        setProfile(data)
      }
      return data || null
    } catch (err) {
      setLoadError(sanitizeSafeError(err, 'Unable to load your profile information right now.'))
      return null
    } finally {
      if (showSpinner) setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function init() {
      setLoading(true)
      setLoadError('')
      try {
        const { data } = await api.get('/users/me')
        if (cancelled) return
        if (!data || (!data.email && !data.name)) {
          setProfile(null)
        } else {
          setProfile(data)
        }
      } catch (err) {
        if (cancelled) return
        setLoadError(sanitizeSafeError(err, 'Unable to load your profile information right now.'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  function handleStartEdit() {
    if (!profile) return
    setDraftName(profile.name || '')
    setDraftPhone(profile.phone || '')
    setFieldErrors({})
    setSaveError('')
    setSaveSuccess('')
    setEditing(true)
    window.setTimeout(() => nameInputRef.current?.focus(), 0)
  }

  function handleCancelEdit() {
    if (savingRef.current) return
    setEditing(false)
    setFieldErrors({})
    setSaveError('')
    setDraftName(profile?.name || '')
    setDraftPhone(profile?.phone || '')
  }

  async function handleSaveProfile(event) {
    event.preventDefault()
    if (savingRef.current || !profile) return

    setSaveError('')
    setSaveSuccess('')

    const errors = validateProfileDraft(draftName, draftPhone)
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    savingRef.current = true
    setSaving(true)
    setFieldErrors({})

    const payload = {
      name: draftName.trim(),
      phone: draftPhone.trim(),
    }

    try {
      const { data: updated } = await api.put('/users/me', payload)
      // Refresh authoritative server profile after update
      const refreshed = await loadProfile({ showSpinner: false })
      const finalProfile = refreshed || updated
      if (finalProfile) {
        setProfile(finalProfile)
        updateAuthUser?.({
          name: finalProfile.name,
          phone: finalProfile.phone ?? null,
        })
      }
      setEditing(false)
      setSaveSuccess('Your profile has been updated successfully.')
    } catch (err) {
      const serverFieldErrors = err?.response?.data?.fieldErrors
      let hasFieldErrors = false
      if (serverFieldErrors && typeof serverFieldErrors === 'object') {
        const mapped = {}
        if (serverFieldErrors.name) mapped.name = serverFieldErrors.name
        if (serverFieldErrors.phone) mapped.phone = serverFieldErrors.phone
        if (Object.keys(mapped).length > 0) {
          hasFieldErrors = true
          setFieldErrors(mapped)
        }
      }
      setSaveError(
        hasFieldErrors
          ? 'Please review the highlighted fields and try again.'
          : sanitizeSafeError(err, 'Unable to update your profile right now. Please try again.')
      )
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const normalizedRole = profile?.role ? normalizeRole(profile.role) : 'CUSTOMER'
  const memberSince = formatRegistrationDate(profile?.createdAt)
  const hasCustomerId = profile?.userId !== undefined && profile?.userId !== null
  const hasActiveFlag = typeof profile?.active === 'boolean'

  return (
    <div className="cp-profile-page">
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <h1 className="cp-page-title">My Profile</h1>
          <p className="cp-subtitle">
            View your account details, update your personal information, and manage password
            security.
          </p>
        </div>

        {!loading && !loadError && profile && !editing && (
          <div className="cp-profile-header-actions">
            <Button variant="primary" size="sm" onClick={handleStartEdit}>
              <IconUser size={14} />
              Edit Profile
            </Button>
          </div>
        )}
      </header>

      {saveSuccess && (
        <Alert variant="success">
          <span>{saveSuccess}</span>
        </Alert>
      )}

      {saveError && !editing && (
        <Alert variant="error">
          <span>{saveError}</span>
        </Alert>
      )}

      {loading ? (
        <section className="cp-card" aria-label="Loading profile">
          <div className="cp-profile-card-body">
            <LoadingState label="Loading your profile..." rows={4} />
          </div>
        </section>
      ) : loadError ? (
        <section className="cp-card" aria-label="Profile load error">
          <div className="cp-profile-card-body">
            <ErrorState message={loadError} onRetry={() => loadProfile({ showSpinner: true })} />
          </div>
        </section>
      ) : !profile ? (
        <section className="cp-card" aria-label="Empty profile">
          <div className="cp-profile-card-body">
            <EmptyState
              icon={<IconUser size={20} />}
              title="No profile details available"
              description="We could not retrieve account details for the signed-in session."
              action={
                <Button variant="secondary" size="sm" onClick={() => loadProfile({ showSpinner: true })}>
                  Try again
                </Button>
              }
            />
          </div>
        </section>
      ) : (
        <>
          {/* Profile Summary Banner */}
          <section className="cp-card cp-profile-hero-card" aria-label="Profile summary">
            <div className="cp-profile-hero">
              <div className="cp-profile-hero-avatar">
                <Avatar name={profile.name || profile.email} size="lg" />
              </div>

              <div className="cp-profile-hero-identity">
                <span className="cp-profile-eyebrow">ResolveDesk Customer Account</span>
                <h2 className="cp-profile-hero-name">{profile.name || 'Customer'}</h2>
                <p className="cp-profile-hero-email">{profile.email}</p>
                <p className="cp-profile-avatar-note">
                  Profile photo uploads are not currently supported; your initials are displayed
                  automatically.
                </p>
              </div>

              <div className="cp-profile-hero-badges">
                <span className="cp-profile-role-pill">{normalizedRole}</span>
                {hasActiveFlag && (
                  <span
                    className={`cp-profile-status-pill ${
                      profile.active ? 'is-active' : 'is-inactive'
                    }`}
                  >
                    <span className="cp-profile-status-dot" aria-hidden="true" />
                    {profile.active ? 'Active' : 'Inactive'}
                  </span>
                )}
                {hasCustomerId && (
                  <span className="cp-profile-id-pill">Customer ID #{profile.userId}</span>
                )}
              </div>
            </div>
          </section>

          {/* Main Grid */}
          <div className="cp-profile-grid">
            {/* Personal Information / Edit Profile */}
            <section className="cp-card cp-profile-card" aria-label="Personal information">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon" aria-hidden="true">
                    <IconUser size={17} />
                  </span>
                  <h2 className="cp-card-title">Personal Information</h2>
                </div>
                {!editing && (
                  <button type="button" className="cp-link-btn" onClick={handleStartEdit}>
                    Edit
                  </button>
                )}
              </div>

              <div className="cp-profile-card-body">
                {editing ? (
                  <form className="cp-profile-form" onSubmit={handleSaveProfile} noValidate>
                    {saveError && (
                      <Alert variant="error">
                        <span>{saveError}</span>
                      </Alert>
                    )}

                    <FormField
                      label="Full Name"
                      htmlFor="cp-profile-name-input"
                      required
                      error={fieldErrors.name}
                      helper={`${draftName.length} / ${NAME_MAX} characters`}
                    >
                      <Input
                        ref={nameInputRef}
                        id="cp-profile-name-input"
                        type="text"
                        value={draftName}
                        disabled={saving}
                        invalid={Boolean(fieldErrors.name)}
                        placeholder="Enter your full name"
                        autoComplete="name"
                        onChange={(event) => {
                          setDraftName(event.target.value)
                          if (fieldErrors.name) {
                            setFieldErrors((prev) => ({ ...prev, name: '' }))
                          }
                        }}
                      />
                    </FormField>

                    <FormField
                      label="Phone Number"
                      htmlFor="cp-profile-phone-input"
                      error={fieldErrors.phone}
                      helper="Optional. Use 5–25 digits, spaces, +, -, or parentheses. Leave blank to remove."
                    >
                      <Input
                        id="cp-profile-phone-input"
                        type="tel"
                        value={draftPhone}
                        disabled={saving}
                        invalid={Boolean(fieldErrors.phone)}
                        placeholder="e.g., +1 555-0100"
                        autoComplete="tel"
                        onChange={(event) => {
                          setDraftPhone(event.target.value)
                          if (fieldErrors.phone) {
                            setFieldErrors((prev) => ({ ...prev, phone: '' }))
                          }
                        }}
                      />
                    </FormField>

                    <FormField
                      label="Email Address"
                      htmlFor="cp-profile-email-readonly"
                      helper="Your registered email is read-only and cannot be changed directly here."
                    >
                      <Input
                        id="cp-profile-email-readonly"
                        type="email"
                        value={profile.email || ''}
                        disabled
                        readOnly
                      />
                    </FormField>

                    <div className="cp-profile-form-actions">
                      <Button type="submit" variant="primary" size="sm" disabled={saving}>
                        <IconCheck size={14} />
                        {saving ? 'Saving...' : 'Save Changes'}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving}
                        onClick={handleCancelEdit}
                      >
                        <IconClose size={14} />
                        Cancel
                      </Button>
                    </div>
                  </form>
                ) : (
                  <>
                    <dl className="cp-profile-dl">
                      <div className="cp-profile-dl-row">
                        <dt>Full Name</dt>
                        <dd>{profile.name || 'Not provided'}</dd>
                      </div>
                      <div className="cp-profile-dl-row">
                        <dt>Email Address</dt>
                        <dd>
                          <span>{profile.email || 'Not provided'}</span>
                          <span className="cp-profile-field-hint">
                            Read-only sign-in identifier
                          </span>
                        </dd>
                      </div>
                      <div className="cp-profile-dl-row">
                        <dt>Phone Number</dt>
                        <dd className={profile.phone ? '' : 'is-muted'}>
                          {profile.phone || 'Not provided'}
                        </dd>
                      </div>
                    </dl>

                    <div className="cp-profile-email-note" role="note">
                      <span>
                        Need to update your registered email address? Submit a request to our
                        support team so we can assist securely.
                      </span>
                      {onCreateTicket && (
                        <button
                          type="button"
                          className="cp-profile-inline-link"
                          onClick={() => onCreateTicket()}
                        >
                          <IconPlus size={13} />
                          Create Ticket
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Right Column: Account Info + Password Security */}
            <div className="cp-profile-side-col">
              <section className="cp-card cp-profile-card" aria-label="Account information">
                <div className="cp-card-head">
                  <div className="cp-card-head-title">
                    <span className="cp-head-icon" aria-hidden="true">
                      <IconShield size={17} />
                    </span>
                    <h2 className="cp-card-title">Account Information</h2>
                  </div>
                </div>

                <div className="cp-profile-card-body">
                  <dl className="cp-profile-dl">
                    {hasCustomerId && (
                      <div className="cp-profile-dl-row">
                        <dt>Customer ID</dt>
                        <dd>#{profile.userId}</dd>
                      </div>
                    )}
                    <div className="cp-profile-dl-row">
                      <dt>Account Role</dt>
                      <dd>
                        <span className="cp-profile-role-pill">{normalizedRole}</span>
                        <span className="cp-profile-field-hint">Managed by administrators</span>
                      </dd>
                    </div>
                    {hasActiveFlag && (
                      <div className="cp-profile-dl-row">
                        <dt>Account Status</dt>
                        <dd>
                          <span
                            className={`cp-profile-status-pill ${
                              profile.active ? 'is-active' : 'is-inactive'
                            }`}
                          >
                            <span className="cp-profile-status-dot" aria-hidden="true" />
                            {profile.active ? 'Active' : 'Inactive'}
                          </span>
                        </dd>
                      </div>
                    )}
                    {memberSince && (
                      <div className="cp-profile-dl-row">
                        <dt>Registration Date</dt>
                        <dd>{memberSince}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </section>

              <section className="cp-card cp-profile-card" aria-label="Password and security">
                <div className="cp-card-head">
                  <div className="cp-card-head-title">
                    <span className="cp-head-icon cp-head-icon--orange" aria-hidden="true">
                      <IconLock size={17} />
                    </span>
                    <h2 className="cp-card-title">Password &amp; Security</h2>
                  </div>
                </div>

                <div className="cp-profile-card-body cp-profile-security-body">
                  <p className="cp-profile-security-copy">
                    ResolveDesk uses a verified email recovery flow instead of an inline password
                    change form. Click <strong>Change Password</strong> below to request a
                    single-use reset link for your registered email address. Passwords are never
                    displayed or stored in plain text.
                  </p>
                  <div className="cp-profile-security-actions">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => navigate('/forgot-password')}
                    >
                      <IconLock size={14} />
                      Change Password
                    </Button>
                    {onOpenNotifications && (
                      <Button variant="secondary" size="sm" onClick={() => onOpenNotifications()}>
                        <IconBell size={14} />
                        Notification Center
                      </Button>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
