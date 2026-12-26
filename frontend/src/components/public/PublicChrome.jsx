import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BrandMark, IconClose, IconMenu } from '../ui/Icons'

const COPYRIGHT_YEAR = new Date().getFullYear()

const NAV_LINKS = [
  { id: 'home', label: 'Home', to: '/', hash: '#home' },
  { id: 'features', label: 'Features', to: '/#features', hash: '#features' },
  { id: 'kb', label: 'Knowledge Base', to: '/#knowledge-base', hash: '#knowledge-base' },
  { id: 'how', label: 'How It Works', to: '/#how-it-works', hash: '#how-it-works' },
  { id: 'contact', label: 'Contact', to: '/#contact', hash: '#contact' },
]

export function PublicHeader({ activeSection = 'home' }) {
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const isHome = location.pathname === '/'

  function renderNavLink(item) {
    const isActive = isHome && activeSection === item.id
    if (isHome) {
      return (
        <a
          key={item.id}
          href={item.hash}
          className={isActive ? 'is-active' : undefined}
          onClick={() => setMenuOpen(false)}
        >
          {item.label}
        </a>
      )
    }
    return (
      <Link
        key={item.id}
        to={item.to}
        onClick={() => setMenuOpen(false)}
      >
        {item.label}
      </Link>
    )
  }

  return (
    <header className="public-header">
      <div className="public-header-inner">
        <Link className="public-brand" to="/" aria-label="ResolveDesk home">
          <span className="public-brand-mark" aria-hidden="true">
            <BrandMark size={24} />
          </span>
          <span className="public-brand-copy">
            <strong>ResolveDesk</strong>
            <small>Helping People. Resolving Faster.</small>
          </span>
        </Link>

        <nav className="public-nav" aria-label="Public navigation">
          {NAV_LINKS.map(renderNavLink)}
        </nav>

        <div className="public-header-actions">
          <Link className="public-btn public-btn--outline public-btn--sm" to="/login">
            Login
          </Link>
          <Link className="public-btn public-btn--primary public-btn--sm" to="/register">
            Register
          </Link>
        </div>

        <button
          type="button"
          className="public-mobile-toggle"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="public-mobile-nav-panel"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          {menuOpen ? <IconClose size={20} /> : <IconMenu size={20} />}
        </button>
      </div>

      {menuOpen && (
        <div
          id="public-mobile-nav-panel"
          className="public-mobile-menu is-open"
        >
          <nav aria-label="Mobile menu">
            {NAV_LINKS.map(renderNavLink)}
          </nav>
          <div className="public-mobile-actions">
            <Link
              className="public-btn public-btn--outline public-btn--sm"
              to="/login"
              onClick={() => setMenuOpen(false)}
            >
              Login
            </Link>
            <Link
              className="public-btn public-btn--primary public-btn--sm"
              to="/register"
              onClick={() => setMenuOpen(false)}
            >
              Register
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}

export function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="public-footer-inner">
        <small className="public-footer-copy">
          © {COPYRIGHT_YEAR} ResolveDesk. All rights reserved.
        </small>
      </div>
    </footer>
  )
}
