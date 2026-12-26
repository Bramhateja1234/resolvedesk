function WelcomeIllustration({ role }) {
  return (
    <svg className="portal-welcome-art" viewBox="0 0 320 185" aria-hidden="true">
      <circle cx="195" cy="95" r="78" fill="#dceaff" />
      <circle cx="214" cy="70" r="48" fill="#c6ddff" opacity=".8" />
      <path d="M40 152h240" stroke="#9bb9e7" strokeWidth="3" strokeLinecap="round" />
      <path d="M62 151c4-26 16-43 34-51" stroke="#46ad96" strokeWidth="4" strokeLinecap="round" />
      <path
        d="M81 113c-19-4-25-18-19-27 14 2 22 11 19 27Zm11-13c-2-19 7-30 18-31 6 14-1 26-18 31Z"
        fill="#55bea1"
      />
      <rect x="61" y="133" width="31" height="19" rx="4" fill="#d7a985" />
      <path d="M135 125h96l13 27h-121l12-27Z" fill="#6d8fbf" />
      <path d="M148 90c0-17 11-29 27-29s27 12 27 29v23h-54V90Z" fill="#26446f" />
      <circle cx="175" cy="86" r="22" fill="#f3c6a7" />
      <path
        d="M153 83c2-19 12-29 27-29 13 0 23 10 24 25-8-7-17-10-28-9-9 1-16 5-23 13Z"
        fill="#19365d"
      />
      <path
        d="M142 126c8-13 18-19 33-19s29 7 37 19l11 26h-92l11-26Z"
        fill={role === 'admin' ? '#7c68c8' : '#3b82f6'}
      />
      <path d="M114 135h89v8h-89z" fill="#243f68" />
      <path d="M122 133h72l8 24h-89l9-24Z" fill="#f9fcff" stroke="#91acd3" strokeWidth="2" />
      <path d="M136 140h39m-39 6h27" stroke="#9ab4dc" strokeWidth="3" strokeLinecap="round" />
      {role === 'admin' ? (
        <g transform="translate(226 36)">
          <path
            d="m24 0 22 9v18c0 15-10 27-22 33C12 54 2 42 2 27V9L24 0Z"
            fill="#fff"
            stroke="#5688dc"
            strokeWidth="3"
          />
          <path
            d="m14 28 7 7 13-15"
            stroke="#34a98e"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ) : (
        <g transform="translate(224 22)">
          <rect
            x="0"
            y="0"
            width="90"
            height="42"
            rx="12"
            fill="#ffffff"
            stroke="#c6d9f6"
            strokeWidth="1.5"
          />
          <path d="m14 41-5 10 15-10" fill="#ffffff" stroke="#c6d9f6" strokeLinejoin="round" />
          <text x="14" y="18" fontSize="10.5" fontWeight="600" fill="#1e3a8a">
            How can
          </text>
          <text x="14" y="31" fontSize="10.5" fontWeight="600" fill="#1e3a8a">
            we help you?
          </text>
        </g>
      )}
    </svg>
  )
}

const WELCOME_COPY = {
  customer: {
    title: 'Your support, all in one place',
    subtitle: 'Track your tickets, find help, and get support — all in one place.',
  },
  agent: {
    title: 'Ready to help, one ticket at a time',
    subtitle: 'Manage tickets, assist customers, and keep conversations moving.',
  },
  admin: {
    title: 'A clear view of your support operation',
    subtitle: 'Monitor ticket activity, team workload, and the health of your support system.',
  },
}

export function PortalWelcomeBanner({ role = 'customer', name, children }) {
  const copy = WELCOME_COPY[role] || WELCOME_COPY.customer
  const firstName = String(name || '').trim().split(/\s+/)[0]
  const greeting =
    role === 'agent'
      ? 'Hello'
      : role === 'admin'
        ? 'Welcome'
        : 'Welcome back'

  return (
    <section className={`portal-welcome portal-welcome--${role}`} aria-label={`${role} welcome`}>
      <div className="portal-welcome-copy">
        <h2>{firstName ? `${greeting}, ${firstName}!` : copy.title}</h2>
        <p>{copy.subtitle}</p>
        {children && <div className="portal-welcome-actions">{children}</div>}
      </div>
      <WelcomeIllustration role={role} />
    </section>
  )
}
