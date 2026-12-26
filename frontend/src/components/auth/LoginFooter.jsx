const CURRENT_YEAR = new Date().getFullYear()

export function LoginFooter() {
  return (
    <footer className="auth-footer">
      <div className="auth-footer-inner">
        <small className="auth-footer-copy">
          © {CURRENT_YEAR} ResolveDesk. All rights reserved.
        </small>
      </div>
    </footer>
  )
}
