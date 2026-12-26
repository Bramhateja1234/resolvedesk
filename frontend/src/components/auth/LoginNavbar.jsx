import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { BrandMark, IconClose, IconMenu, IconUser } from '../ui/Icons'

export function LoginNavbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <header className="auth-navbar">
      <div className="auth-navbar-inner">
        <Link to="/" className="auth-brand">
          <span className="auth-brand-icon" aria-hidden="true">
            <BrandMark size={24} />
          </span>
          <span className="auth-brand-text">
            <strong className="auth-brand-name">
              Resolve<span>Desk</span>
            </strong>
            <span className="auth-brand-tagline">Helping People. Resolving Faster.</span>
          </span>
        </Link>

        <nav className="auth-nav-right" aria-label="Public navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `auth-nav-link ${isActive ? 'active' : ''}`}
          >
            Home
          </NavLink>
          <a className="auth-nav-link auth-nav-anchor" href="/#features">Features</a>
          <a className="auth-nav-link auth-nav-anchor" href="/#knowledge-base">Knowledge Base</a>
          <a className="auth-nav-link auth-nav-anchor" href="/#about">About</a>
          <a className="auth-nav-link auth-nav-anchor" href="/#contact">Contact</a>
          <NavLink to="/login" className={({ isActive }) => `auth-nav-link ${isActive ? 'active' : ''}`}>
            Login
          </NavLink>
          <NavLink
            to="/register"
            className={({ isActive }) => `auth-nav-cta ${isActive ? 'active' : ''}`}
          >
            <IconUser size={16} />
            Register
          </NavLink>
        </nav>

        <button
          type="button"
          className="auth-mobile-btn"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((prev) => !prev)}
        >
          {mobileMenuOpen ? <IconClose size={20} /> : <IconMenu size={20} />}
        </button>
      </div>

      {mobileMenuOpen && (
        <nav className="auth-mobile-menu" aria-label="Mobile public navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `auth-nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            Home
          </NavLink>
          <a className="auth-nav-link" href="/#features" onClick={() => setMobileMenuOpen(false)}>Features</a>
          <a className="auth-nav-link" href="/#knowledge-base" onClick={() => setMobileMenuOpen(false)}>Knowledge Base</a>
          <a className="auth-nav-link" href="/#about" onClick={() => setMobileMenuOpen(false)}>About</a>
          <a className="auth-nav-link" href="/#contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
          <NavLink to="/login" className={({ isActive }) => `auth-nav-link ${isActive ? 'active' : ''}`} onClick={() => setMobileMenuOpen(false)}>Login</NavLink>
          <NavLink
            to="/register"
            className={({ isActive }) => `auth-nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            Register
          </NavLink>
        </nav>
      )}
    </header>
  )
}
