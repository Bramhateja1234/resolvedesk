import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, getApiError } from '../api/client'
import { Button } from './ui/Button'
import { Badge, ErrorState, LoadingState } from './ui/Feedback'
import { IconLock } from './ui/Icons'
import { Card, CardBody, CardHeader, PageHeader, Avatar } from './ui/Surface'
import { normalizeRole } from '../utils/auth'

function formatMemberDate(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

export function ProfilePage() {
  const navigate = useNavigate()
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function loadProfile() {
      setLoading(true)
      setError('')
      try {
        const { data } = await api.get('/users/me')
        if (!cancelled) setProfile(data)
      } catch (requestError) {
        if (!cancelled) {
          setError(getApiError(requestError, 'Unable to load your account details'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadProfile()
    return () => {
      cancelled = true
    }
  }, [retryCount])

  return (
    <div className="profile-page">
      <PageHeader
        title="My profile"
        subtitle="Review your account details and access information."
      />

      {loading ? (
        <Card>
          <CardBody>
            <LoadingState label="Loading account details..." rows={3} />
          </CardBody>
        </Card>
      ) : error ? (
        <Card>
          <ErrorState
            message={error}
            onRetry={() => setRetryCount((count) => count + 1)}
          />
        </Card>
      ) : (
        <>
          <Card className="profile-overview-card">
            <CardBody>
              <div className="profile-overview">
                <Avatar name={profile.name} size="lg" />
                <div className="profile-overview-identity">
                  <span className="profile-eyebrow">Account overview</span>
                  <h2>{profile.name}</h2>
                  <p>{profile.email}</p>
                </div>
                <div className="profile-overview-badges">
                  <Badge tone="brand">{normalizeRole(profile.role)}</Badge>
                  {typeof profile.active === 'boolean' && (
                    <Badge tone={profile.active ? 'success' : 'neutral'} dot>
                      {profile.active ? 'ACTIVE' : 'INACTIVE'}
                    </Badge>
                  )}
                </div>
              </div>
            </CardBody>
          </Card>

          <div className="profile-details-grid">
            <Card>
              <CardHeader
                title="Personal information"
                subtitle="Details associated with your ResolveDesk account."
              />
              <CardBody>
                <dl className="profile-details">
                  <div>
                    <dt>Full name</dt>
                    <dd>{profile.name || 'Not provided'}</dd>
                  </div>
                  <div>
                    <dt>Email address</dt>
                    <dd>{profile.email || 'Not provided'}</dd>
                  </div>
                  {profile.phone && (
                    <div>
                      <dt>Phone</dt>
                      <dd>{profile.phone}</dd>
                    </div>
                  )}
                  {profile.createdAt && (
                    <div>
                      <dt>Member since</dt>
                      <dd>{formatMemberDate(profile.createdAt)}</dd>
                    </div>
                  )}
                </dl>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Account security"
                subtitle="Keep your sign-in credentials up to date."
              />
              <CardBody className="profile-security">
                <p>
                  Password changes use the verified email recovery process. We never display or
                  store your password in this profile.
                </p>
                <Button variant="secondary" onClick={() => navigate('/forgot-password')}>
                  <IconLock size={16} />
                  Change password
                </Button>
              </CardBody>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
