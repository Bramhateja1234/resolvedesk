import { useEffect, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { normalizeRole } from '../../utils/auth'
import { Button } from '../ui/Button'
import { Alert, Badge, ErrorState, LoadingState } from '../ui/Feedback'
import { FormField, Input } from '../ui/FormControls'
import { IconCheck, IconLock, IconShield, IconUser } from '../ui/Icons'
import { Avatar, Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

function formatDate(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

function validateProfile(name, phone) {
  const trimmedName = String(name || '').trim()
  const trimmedPhone = String(phone || '').trim()
  if (!trimmedName) return 'Full name is required.'
  if (trimmedName.length < 2) return 'Full name must be at least 2 characters.'
  if (trimmedName.length > 100) return 'Full name must be at most 100 characters.'
  if (trimmedPhone && (trimmedPhone.length > 25 || !/^(?=.*\d)[0-9+()\-\s]{5,25}$/.test(trimmedPhone))) {
    return 'Please enter a valid phone number.'
  }
  return ''
}

function checkStrength(pwd) {
  const v = String(pwd || '')
  return {
    length: v.length >= 8 && v.length <= 100,
    upper: /[A-Z]/.test(v),
    lower: /[a-z]/.test(v),
    digit: /\d/.test(v),
  }
}

export function AdminProfilePage({ onNavigateTab }) {
  const { updateAuthUser } = useAuth()
  const { showToast } = useToast()

  const [profile, setProfile] = useState(null)
  const [secInfo, setSecInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retryTick, setRetryTick] = useState(0)

  // Profile edit state
  const [nameInput, setNameInput] = useState('')
  const [phoneInput, setPhoneInput] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')

  // Change password state
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [savingPwd, setSavingPwd] = useState(false)
  const [pwdError, setPwdError] = useState('')
  const [pwdSuccess, setPwdSuccess] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const [meRes, secRes] = await Promise.allSettled([
          api.get('/users/me'),
          api.get('/users/me/security-info'),
        ])
        if (cancelled) return
        if (meRes.status !== 'fulfilled' || !meRes.value.data) {
          setLoadError(
            meRes.status === 'rejected'
              ? getApiError(meRes.reason, 'Unable to load admin profile')
              : 'Unable to load admin profile'
          )
          return
        }
        const me = meRes.value.data
        setProfile(me)
        setNameInput(me.name || '')
        setPhoneInput(me.phone || '')
        setLoadError('')
        if (secRes.status === 'fulfilled' && secRes.value.data && !Array.isArray(secRes.value.data)) {
          setSecInfo(secRes.value.data)
        } else {
          setSecInfo(null)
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

  async function handleSaveProfile(e) {
    e.preventDefault()
    if (savingProfile) return
    setProfileError('')
    setProfileSuccess('')
    const validation = validateProfile(nameInput, phoneInput)
    if (validation) {
      setProfileError(validation)
      return
    }
    setSavingProfile(true)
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
      setProfileSuccess('Profile updated successfully.')
      showToast('Admin profile updated.')
    } catch (err) {
      setProfileError(getApiError(err, 'Unable to update profile'))
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleChangePassword(e) {
    e.preventDefault()
    if (savingPwd) return
    setPwdError('')
    setPwdSuccess('')

    const checks = checkStrength(pwdForm.newPassword)
    if (!pwdForm.currentPassword) {
      setPwdError('Current password is required.')
      return
    }
    if (!checks.length || !checks.upper || !checks.lower || !checks.digit) {
      setPwdError('New password must be 8–100 characters and include uppercase, lowercase, and a number.')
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
      showToast('Password updated.')
    } catch (err) {
      setPwdError(getApiError(err, 'Unable to change password'))
    } finally {
      setSavingPwd(false)
    }
  }

  const strength = checkStrength(pwdForm.newPassword)

  return (
    <div className="apf-root">
      <div className="apf-header">
        <div className="apf-header-copy">
          <h1 className="apf-title">My Profile</h1>
          <p className="apf-subtitle">
            Manage your authenticated administrator profile and sign-in credentials.
          </p>
        </div>
        {onNavigateTab && (
          <Button variant="secondary" size="sm" onClick={() => onNavigateTab('settings')}>
            Open Settings
          </Button>
        )}
      </div>

      {loading ? (
        <Card>
          <div className="apf-state-pad">
            <LoadingState label="Loading admin profile..." rows={4} />
          </div>
        </Card>
      ) : loadError ? (
        <Card>
          <div className="apf-state-pad">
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
      ) : profile ? (
        <>
          <Card>
            <div className="apf-hero">
              <Avatar name={profile.name} size="lg" />
              <div className="apf-hero-copy">
                <div className="apf-hero-badges">
                  <Badge tone="brand">{normalizeRole(profile.role)}</Badge>
                  <Badge tone={profile.active !== false ? 'success' : 'neutral'} dot>
                    {profile.active !== false ? 'ACTIVE' : 'INACTIVE'}
                  </Badge>
                </div>
                <h2 className="apf-hero-name">{profile.name}</h2>
                <p className="apf-hero-email">{profile.email}</p>
                <p className="apf-hero-meta">
                  ID #{profile.userId} • Member since {formatDate(profile.createdAt)} • Last login:{' '}
                  {secInfo?.lastLoginAt ? formatDate(secInfo.lastLoginAt) : 'Not recorded yet'}
                </p>
              </div>
            </div>
            <p className="apf-photo-note">
              <IconUser size={14} /> Profile photo uploads are not supported; ResolveDesk displays initials securely.
            </p>
          </Card>

          <div className="apf-grid">
            <Card>
              <div className="apf-card-head">
                <h2>Personal Information</h2>
                <p>Role, status, and email address remain read-only for security.</p>
              </div>
              <form className="apf-form" onSubmit={handleSaveProfile} noValidate>
                {profileError && <Alert variant="error">{profileError}</Alert>}
                {profileSuccess && <Alert variant="success">{profileSuccess}</Alert>}

                <FormField label="Full Name" htmlFor="apf-name" required>
                  <Input
                    id="apf-name"
                    maxLength={100}
                    required
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                  />
                </FormField>

                <FormField
                  label="Mobile / Phone Number"
                  htmlFor="apf-phone"
                  helper="Optional (5–25 digits/symbols)"
                >
                  <Input
                    id="apf-phone"
                    maxLength={25}
                    placeholder="+1 555 0100"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                  />
                </FormField>

                <FormField
                  label="Email Address (read-only)"
                  htmlFor="apf-email"
                  helper="Email changes require a verified workflow not currently enabled."
                >
                  <Input id="apf-email" value={profile.email || ''} disabled readOnly />
                </FormField>

                <div className="apf-readonly-row">
                  <div>
                    <span className="apf-ro-label">Role</span>
                    <Badge tone="brand">{normalizeRole(profile.role)}</Badge>
                  </div>
                  <div>
                    <span className="apf-ro-label">Account Status</span>
                    <Badge tone={profile.active !== false ? 'success' : 'neutral'} dot>
                      {profile.active !== false ? 'ACTIVE' : 'INACTIVE'}
                    </Badge>
                  </div>
                </div>

                <div className="apf-actions">
                  <Button type="submit" variant="primary" size="sm" loading={savingProfile}>
                    Save Profile
                  </Button>
                </div>
              </form>
            </Card>

            <Card>
              <div className="apf-card-head">
                <h2><IconLock size={16} /> Change Password</h2>
                <p>Verify your current password to set a new BCrypt-protected password.</p>
              </div>
              <form className="apf-form" onSubmit={handleChangePassword} noValidate>
                {pwdError && <Alert variant="error">{pwdError}</Alert>}
                {pwdSuccess && <Alert variant="success">{pwdSuccess}</Alert>}

                <FormField label="Current Password" htmlFor="apf-cur-pwd" required>
                  <Input
                    id="apf-cur-pwd"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={pwdForm.currentPassword}
                    onChange={(e) =>
                      setPwdForm((prev) => ({ ...prev, currentPassword: e.target.value }))
                    }
                  />
                </FormField>

                <FormField label="New Password" htmlFor="apf-new-pwd" required>
                  <Input
                    id="apf-new-pwd"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={pwdForm.newPassword}
                    onChange={(e) =>
                      setPwdForm((prev) => ({ ...prev, newPassword: e.target.value }))
                    }
                  />
                </FormField>

                <ul className="apf-strength" aria-label="Password strength requirements">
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

                <FormField label="Confirm New Password" htmlFor="apf-cfm-pwd" required>
                  <Input
                    id="apf-cfm-pwd"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={pwdForm.confirmPassword}
                    onChange={(e) =>
                      setPwdForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                    }
                  />
                </FormField>

                <div className="apf-actions">
                  <Button type="submit" variant="primary" size="sm" loading={savingPwd}>
                    Update Password
                  </Button>
                </div>
              </form>
            </Card>
          </div>

          <div className="apf-policy-note">
            <IconShield size={15} />
            <span>
              <strong>Ownership &amp; Privacy:</strong> Updates apply strictly to your JWT-authenticated account (<code>PUT /api/users/me</code>, <code>POST /api/users/change-password</code>). Password hashes and reset tokens are never returned or logged.
            </span>
          </div>
        </>
      ) : null}
    </div>
  )
}
