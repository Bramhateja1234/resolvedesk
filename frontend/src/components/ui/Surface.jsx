import { useEffect, useRef, useState } from 'react'

export function Card({ interactive = false, className = '', children }) {
  return (
    <section
      className={`ui-card ${interactive ? 'ui-card--interactive' : ''} ${className}`.trim()}
    >
      {children}
    </section>
  )
}

export function CardHeader({ title, subtitle, actions, className = '' }) {
  return (
    <div className={`ui-card-header ${className}`.trim()}>
      <div className="ui-card-title-group">
        {title && <h2 className="ui-card-title">{title}</h2>}
        {subtitle && <p className="ui-card-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="action-row">{actions}</div>}
    </div>
  )
}

export function CardBody({ compact = false, className = '', children }) {
  return (
    <div className={`ui-card-body ${compact ? 'ui-card-body--compact' : ''} ${className}`.trim()}>
      {children}
    </div>
  )
}

export function StatCard({ label, value, meta, delta, icon, tone = 'brand' }) {
  const strokeColors = {
    brand: '#3b82f6',
    info: '#3b82f6',
    success: '#10b981',
    warning: '#f59e0b',
    violet: '#8b5cf6',
    error: '#ef4444',
    neutral: '#64748b',
  }
  const waveColor = strokeColors[tone] || strokeColors.brand

  return (
    <article className={`ui-stat-card ui-stat-card--${tone}`}>
      <div className="ui-stat-main">
        {icon && <span className={`ui-stat-icon ui-stat-icon--${tone}`}>{icon}</span>}
        <div className="ui-stat-content">
          <div className="ui-stat-top">
            <span className="ui-stat-label">{label}</span>
          </div>
          <div className="ui-stat-value-row">
            <strong className="ui-stat-value">{value}</strong>
            {delta && <span className={`ui-stat-delta ui-stat-delta--${tone}`}>{delta}</span>}
          </div>
          {meta && <span className="ui-stat-meta">{meta}</span>}
        </div>
      </div>
      <svg
        className="ui-stat-wave"
        viewBox="0 0 220 28"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 22 C 35 18, 55 8, 92 14 C 128 20, 152 6, 184 11 C 202 14, 212 10, 220 7 L 220 28 L 0 28 Z"
          fill={waveColor}
          fillOpacity="0.11"
        />
        <path
          d="M0 22 C 35 18, 55 8, 92 14 C 128 20, 152 6, 184 11 C 202 14, 212 10, 220 7"
          fill="none"
          stroke={waveColor}
          strokeOpacity="0.38"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </article>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="ui-page-header">
      <div>
        <h2 className="ui-page-title">{title}</h2>
        {subtitle && <p className="ui-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="action-row">{actions}</div>}
    </div>
  )
}

export function SectionHeader({ title, right }) {
  return (
    <div className="ui-section-header">
      <h3>{title}</h3>
      {right}
    </div>
  )
}

export function Avatar({ name = 'User', size = 'md' }) {
  const displayName = String(name || 'User').trim() || 'User'
  const parts = displayName.split(/\s+/)
  const initials =
    parts.length > 1
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : displayName[0].toUpperCase()
  const colorIndex = Array.from(displayName).reduce(
    (hash, character) => (hash * 31 + character.codePointAt(0)) % 4,
    0
  )

  return (
    <span className={`ui-avatar ui-avatar--${size} ui-avatar--tone-${colorIndex}`} aria-hidden="true">
      {initials}
    </span>
  )
}

export function Tooltip({ text, children }) {
  return (
    <span className="ui-tooltip-wrap">
      {children}
      {text && (
        <span className="ui-tooltip-bubble" role="tooltip">
          {text}
        </span>
      )}
    </span>
  )
}

export function Dropdown({ trigger, header, items = [] }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    function handleOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    function handleEsc(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    if (open) {
      document.addEventListener('mousedown', handleOutside)
      document.addEventListener('keydown', handleEsc)
      const frame = window.requestAnimationFrame(() => {
        containerRef.current?.querySelector('[role="menuitem"]')?.focus()
      })
      return () => {
        window.cancelAnimationFrame(frame)
        document.removeEventListener('mousedown', handleOutside)
        document.removeEventListener('keydown', handleEsc)
      }
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  return (
    <div className="ui-dropdown" ref={containerRef}>
      <span ref={triggerRef}>
        {trigger({ open, toggle: () => setOpen((p) => !p) })}
      </span>
      {open && (
        <div
          className="ui-dropdown-menu"
          role="menu"
          onKeyDown={(event) => {
            const menuItems = Array.from(
              event.currentTarget.querySelectorAll('[role="menuitem"]:not(:disabled)')
            )
            const currentIndex = menuItems.indexOf(document.activeElement)
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              menuItems[(currentIndex + 1) % menuItems.length]?.focus()
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              menuItems[(currentIndex - 1 + menuItems.length) % menuItems.length]?.focus()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setOpen(false)
              triggerRef.current?.querySelector('button')?.focus()
            }
          }}
        >
          {header && <div className="ui-dropdown-header">{header}</div>}
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className={`ui-dropdown-item ${item.danger ? 'ui-dropdown-item--danger' : ''}`}
              onClick={() => {
                setOpen(false)
                item.onClick?.()
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
