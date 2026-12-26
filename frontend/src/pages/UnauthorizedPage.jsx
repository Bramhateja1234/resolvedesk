import { Link } from 'react-router-dom'
import { PublicLayout } from '../components/PublicLayout'
import { Button } from '../components/ui/Button'
import { IconShield } from '../components/ui/Icons'
import { useAuth } from '../context/useAuth'
import { getDefaultRouteForRole } from '../utils/auth'

export function UnauthorizedPage() {
  const { user, logout } = useAuth()
  const homeRoute = user ? getDefaultRouteForRole(user.role) : '/login'

  return (
    <PublicLayout>
      <main className="center-state-page">
        <section className="center-state-card">
          <div className="ui-state-icon ui-state-icon--error" style={{ margin: '0 auto' }}>
            <IconShield size={22} />
          </div>
          <h1 className="ui-page-title">Access Denied</h1>
          <p className="ui-page-subtitle">
            You do not have permission to view this portal. Please return to your assigned workspace.
          </p>
          <div className="action-row" style={{ justifyContent: 'center', marginTop: 8 }}>
            <Link className="ui-btn ui-btn--primary ui-btn--md" to={homeRoute}>
              Return to my workspace
            </Link>
            {user && (
              <Button variant="secondary" onClick={logout}>
                Sign out
              </Button>
            )}
          </div>
        </section>
      </main>
    </PublicLayout>
  )
}
