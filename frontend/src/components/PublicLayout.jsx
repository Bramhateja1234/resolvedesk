import { LoginFooter } from './auth/LoginFooter'
import { LoginNavbar } from './auth/LoginNavbar'

export function PublicLayout({ children }) {
  return (
    <div className="auth-page-shell">
      <LoginNavbar />
      {children}
      <LoginFooter />
    </div>
  )
}
