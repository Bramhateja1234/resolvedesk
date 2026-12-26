function Svg({ size = 18, className = '', children, ...props }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      {children}
    </svg>
  )
}

export function BrandMark({ size = 22 }) {
  return (
    <Svg size={size} strokeWidth="1.8">
      <path d="M5.25 4.5h13.5A2.75 2.75 0 0 1 21.5 7.25v6.5a2.75 2.75 0 0 1-2.75 2.75H13l-4.5 3.25V16.5h-3.25A2.75 2.75 0 0 1 2.5 13.75v-6.5A2.75 2.75 0 0 1 5.25 4.5Z" />
      <path d="M8.25 10a3.75 3.75 0 0 1 7.5 0" stroke="var(--color-teal, #56a6a0)" />
      <rect x="7.5" y="9.5" width="2.2" height="4" rx="1.1" fill="var(--color-teal, #56a6a0)" stroke="none" />
      <rect x="14.3" y="9.5" width="2.2" height="4" rx="1.1" fill="var(--color-teal, #56a6a0)" stroke="none" />
      <path d="m10.35 13.5 1.35 1.35 2.4-2.4" stroke="var(--color-teal, #56a6a0)" strokeWidth="2" />
    </Svg>
  )
}

export function IconMail(p) {
  return (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 5.5L20 7" />
    </Svg>
  )
}

export function IconLock(p) {
  return (
    <Svg {...p}>
      <rect x="4" y="10" width="16" height="11" rx="2.5" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </Svg>
  )
}

export function IconUser(p) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="8" r="4" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </Svg>
  )
}

export function IconPhone(p) {
  return (
    <Svg {...p}>
      <path d="M8 3H5.5C4.4 3 3.5 4 3.7 5.2 4.7 12.6 11.4 19.3 18.8 20.3c1.2.2 2.2-.7 2.2-1.8V16l-4.5-1.1-1.3 1.9c-3.1-1.4-5.6-3.9-7-7L10 8.5 8 3Z" />
    </Svg>
  )
}

export function IconEye(p) {
  return (
    <Svg {...p}>
      <path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </Svg>
  )
}

export function IconEyeOff(p) {
  return (
    <Svg {...p}>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.7A10.7 10.7 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a17.6 17.6 0 0 1-3.3 4.1" />
      <path d="M6.4 6.7C3.7 8.6 2 12 2 12s3.8 6.5 10 6.5c1.4 0 2.7-.3 3.9-.8" />
    </Svg>
  )
}

export function IconDashboard(p) {
  return (
    <Svg {...p}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="10" width="8" height="11" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
    </Svg>
  )
}

export function IconTicket(p) {
  return (
    <Svg {...p}>
      <path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7Z" />
      <path d="M10 9h4M10 15h4" />
    </Svg>
  )
}

export function IconBolt(p) {
  return (
    <Svg {...p}>
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
    </Svg>
  )
}

export function IconLogin(p) {
  return (
    <Svg {...p}>
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <path d="m10 17 5-5-5-5M15 12H3" />
    </Svg>
  )
}

export function IconInbox(p) {
  return (
    <Svg {...p}>
      <path d="M4 5h16l2 8v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5l2-8Z" />
      <path d="M2 13h6l1.5 2.5h5L16 13h6" />
    </Svg>
  )
}

export function IconBook(p) {
  return (
    <Svg {...p}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
    </Svg>
  )
}

export function IconSparkles(p) {
  return (
    <Svg {...p}>
      <path d="m12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3Z" />
      <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
    </Svg>
  )
}

export function IconChart(p) {
  return (
    <Svg {...p}>
      <path d="M4 19h16" />
      <path d="M7 15v-4M12 15V7M17 15v-6" />
    </Svg>
  )
}

export function IconUsers(p) {
  return (
    <Svg {...p}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 19a6 6 0 0 1 12 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.5" />
      <path d="M18 14.5a4.8 4.8 0 0 1 3 4.5" />
    </Svg>
  )
}

export function IconTag(p) {
  return (
    <Svg {...p}>
      <path d="M12 3H5a2 2 0 0 0-2 2v7l8.5 8.5a2 2 0 0 0 2.8 0l6.2-6.2a2 2 0 0 0 0-2.8L12 3Z" />
      <circle cx="7.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function IconSearch(p) {
  return (
    <Svg {...p}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </Svg>
  )
}

export function IconMenu(p) {
  return (
    <Svg {...p}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </Svg>
  )
}

export function IconClose(p) {
  return (
    <Svg {...p}>
      <path d="m6 6 12 12M18 6 6 18" />
    </Svg>
  )
}

export function IconChevronLeft(p) {
  return (
    <Svg {...p}>
      <path d="m15 6-6 6 6 6" />
    </Svg>
  )
}

export function IconChevronRight(p) {
  return (
    <Svg {...p}>
      <path d="m9 6 6 6-6 6" />
    </Svg>
  )
}

export function IconChevronDown(p) {
  return (
    <Svg {...p}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  )
}

export function IconLogout(p) {
  return (
    <Svg {...p}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </Svg>
  )
}

export function IconAlert(p) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v5M12 16.5h.01" />
    </Svg>
  )
}

export function IconCheck(p) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.2 2.3 2.3 4.7-4.8" />
    </Svg>
  )
}

export function IconRefresh(p) {
  return (
    <Svg {...p}>
      <path d="M20 11a8 8 0 0 0-14.5-4.3L3 9.5" />
      <path d="M3 4.5v5h5" />
      <path d="M4 13a8 8 0 0 0 14.5 4.3L21 14.5" />
      <path d="M21 19.5v-5h-5" />
    </Svg>
  )
}

export function IconPlus(p) {
  return (
    <Svg {...p}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  )
}

export function IconShield(p) {
  return (
    <Svg {...p}>
      <path d="M12 3 4 6.5v5.3c0 4.6 3.4 8.7 8 9.7 4.6-1 8-5.1 8-9.7V6.5L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  )
}

export function IconClock(p) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.2 2" />
    </Svg>
  )
}

export function IconColumns(p) {
  return (
    <Svg {...p}>
      <rect x="3" y="4" width="5" height="16" rx="1" />
      <rect x="10" y="4" width="5" height="11" rx="1" />
      <rect x="17" y="4" width="4" height="14" rx="1" />
    </Svg>
  )
}

export function IconList(p) {
  return (
    <Svg {...p}>
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </Svg>
  )
}

export function IconSend(p) {
  return (
    <Svg {...p}>
      <path d="m22 2-7 20-4-9-9-4 20-7Z" />
      <path d="M22 2 11 13" />
    </Svg>
  )
}

export function IconBell(p) {
  return (
    <Svg {...p}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </Svg>
  )
}

export function IconActivity(p) {
  return (
    <Svg {...p}>
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </Svg>
  )
}

export function IconFileText(p) {
  return (
    <Svg {...p}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6" />
      <path d="M16 13H8M16 17H8M10 9H8" />
    </Svg>
  )
}

export function IconDownload(p) {
  return (
    <Svg {...p}>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
      <path d="M12 15V3" />
    </Svg>
  )
}

export function IconArrowRight(p) {
  return (
    <Svg {...p}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </Svg>
  )
}

export function IconStar(p) {
  return (
    <Svg {...p}>
      <path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2Z" />
    </Svg>
  )
}

export function IconCheckSquare(p) {
  return (
    <Svg {...p}>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="m9 12 2 2 4-4" />
    </Svg>
  )
}

export function IconServer(p) {
  return (
    <Svg {...p}>
      <rect x="2" y="3" width="20" height="8" rx="2" />
      <rect x="2" y="13" width="20" height="8" rx="2" />
      <path d="M6 7h.01M6 17h.01" />
    </Svg>
  )
}

export function IconSettings(p) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9c0 .7.4 1.3 1.1 1.5H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1Z" />
    </Svg>
  )
}

export function IconHeadset(p) {
  return (
    <Svg {...p}>
      <path d="M4 13v-2a8 8 0 0 1 16 0v2" />
      <rect x="3" y="13" width="3.5" height="5" rx="1.5" />
      <rect x="17.5" y="13" width="3.5" height="5" rx="1.5" />
      <path d="M19 18v1a3 3 0 0 1-3 3h-3" />
    </Svg>
  )
}

export function IconCalendar(p) {
  return (
    <Svg {...p}>
      <rect x="3" y="4" width="18" height="17" rx="2.5" />
      <path d="M8 2v4M16 2v4M3 9h18" />
    </Svg>
  )
}

export function IconPieChart(p) {
  return (
    <Svg {...p}>
      <path d="M21 12A9 9 0 1 1 12 3v9h9Z" />
      <path d="M15.5 3.6A9 9 0 0 1 20.4 8.5H15.5V3.6Z" />
    </Svg>
  )
}

export function IconRocket(p) {
  return (
    <Svg {...p}>
      <path d="M4.5 16.5c-1.5 1.2-2 4.5-2 4.5s3.3-.5 4.5-2a2.1 2.1 0 0 0-2.5-2.5Z" />
      <path d="M12 15l-3-3a22 22 0 0 1 2-3.9A13 13 0 0 1 21 3a13 13 0 0 1-5.1 10A22 22 0 0 1 12 15Z" />
      <path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5" />
    </Svg>
  )
}

export function IconThumbsUp(p) {
  return (
    <Svg {...p}>
      <path d="M7 10v11H4a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 4 10h3Z" />
      <path d="M7 10 11.2 3.2A1.8 1.8 0 0 1 14 4.5L13 10h5.6a2 2 0 0 1 2 2.4l-1.2 6.8a2 2 0 0 1-2 1.8H7" />
    </Svg>
  )
}
