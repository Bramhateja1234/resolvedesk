import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { NotificationBell } from '../NotificationCenter'
import { IconButton } from '../ui/Button'
import { SearchInput } from '../ui/FormControls'
import {
  BrandMark,
  IconBell,
  IconBook,
  IconChart,
  IconCheckSquare,
  IconChevronDown,
  IconClose,
  IconDashboard,
  IconFileText,
  IconLock,
  IconLogout,
  IconMenu,
  IconServer,
  IconSettings,
  IconShield,
  IconSparkles,
  IconTag,
  IconTicket,
  IconUser,
  IconUsers,
} from '../ui/Icons'
import { Breadcrumb } from '../ui/Navigation'
import { Drawer } from '../ui/Overlay'
import { Avatar, Dropdown } from '../ui/Surface'

const ADMIN_NAV_GROUPS = [
  {
    label: 'WORKSPACE',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: <IconDashboard size={17} /> },
      { id: 'users', label: 'Users', icon: <IconUsers size={17} /> },
      { id: 'tickets', label: 'All Tickets', icon: <IconTicket size={17} /> },
      { id: 'assignments', label: 'Assignments', icon: <IconCheckSquare size={17} /> },
      { id: 'analytics', label: 'Analytics', icon: <IconChart size={17} /> },
      { id: 'reports', label: 'Reports', icon: <IconFileText size={17} /> },
    ],
  },
  {
    label: 'MANAGEMENT',
    items: [
      { id: 'kb', label: 'Knowledge Base', icon: <IconBook size={17} /> },
      { id: 'categories', label: 'Categories', icon: <IconTag size={17} /> },
      { id: 'notifications', label: 'Notifications', icon: <IconBell size={17} /> },
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      { id: 'health', label: 'System Health', icon: <IconServer size={17} /> },
      { id: 'audit', label: 'Audit Logs', icon: <IconShield size={17} /> },
    ],
  },
  {
    label: 'ACCOUNT',
    items: [
      { id: 'profile', label: 'My Profile', icon: <IconUser size={17} /> },
      { id: 'settings', label: 'Settings', icon: <IconSettings size={17} /> },
    ],
  },
]

const REPORT_LINKS = [
  { id: 'reports', label: 'Operational Reports & Exports', meta: 'Reports' },
  { id: 'analytics', label: 'Agent Workload Analytics', meta: 'Analytics' },
  { id: 'health', label: 'System Health & Diagnostics', meta: 'System' },
  { id: 'audit', label: 'Audit Logs & Activity', meta: 'System' },
]

function AdminSidebarContent({
  activeTab,
  onSelectTab,
  unreadNotificationCount,
  ticketCount,
  userCount,
  userName,
  onLogout,
  isMobileDrawer = false,
  onCloseDrawer,
}) {
  function navigateTo(tabId) {
    onSelectTab?.(tabId)
    onCloseDrawer?.()
  }

  return (
    <>
      <div className="ap-sidebar-header">
        <div className="ap-brand">
          <span className="ap-brand-icon" aria-hidden="true">
            <BrandMark size={18} />
          </span>
          <span className="ap-brand-name">ResolveDesk</span>
        </div>
        {isMobileDrawer && (
          <IconButton
            size="sm"
            variant="ghost"
            label="Close navigation menu"
            onClick={onCloseDrawer}
          >
            <IconClose size={17} />
          </IconButton>
        )}
      </div>

      <div className="ap-sidebar-portal-label">Admin Portal</div>

      <nav className="ap-sidebar-nav" aria-label="Admin Portal navigation">
        {ADMIN_NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label} className="ap-nav-group">
            {groupIndex > 0 && <div className="ap-sidebar-divider" aria-hidden="true" />}
            <div className="ap-sidebar-group-label">{group.label}</div>
            {group.items.map((item) => {
              const isActive = activeTab === item.id
              const showAlertBadge =
                item.id === 'notifications' && unreadNotificationCount > 0
              const countBadge =
                item.id === 'tickets' && typeof ticketCount === 'number' && ticketCount > 0
                  ? ticketCount
                  : item.id === 'users' && typeof userCount === 'number' && userCount > 0
                    ? userCount
                    : null

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`ap-nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => navigateTo(item.id)}
                >
                  <span className="ap-nav-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="ap-nav-label">{item.label}</span>
                  {showAlertBadge ? (
                    <span className="ap-nav-badge ap-nav-badge--alert" aria-hidden="true">
                      {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                    </span>
                  ) : countBadge != null ? (
                    <span className="ap-nav-badge" aria-hidden="true">
                      {countBadge}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="ap-sidebar-footer">
        <button
          type="button"
          className="ap-sidebar-user"
          aria-label={`Open profile for ${userName}`}
          onClick={() => navigateTo('profile')}
        >
          <Avatar name={userName} size="sm" />
          <span className="ap-sidebar-user-name">{userName}</span>
          <IconChevronDown size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="ap-sidebar-signout"
          aria-label="Sign Out"
          onClick={onLogout}
        >
          <span className="ap-nav-icon" aria-hidden="true">
            <IconLogout size={16} />
          </span>
          <span>Sign Out</span>
        </button>
      </div>
    </>
  )
}

export function AdminPortalShell({
  activeTab,
  onTabChange,
  density = 'standard',
  searchValue = '',
  onSearchChange,
  tickets = [],
  users = [],
  ticketCount = null,
  userCount = null,
  notifications = [],
  readNotificationIds = [],
  onMarkAllNotificationsRead,
  onSelectNotification,
  onViewAllNotifications,
  onOpenTicket,
  children,
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchFocused, setSearchFocused] = useState(false)
  const searchWrapRef = useRef(null)

  const userName = user?.name || 'Admin'
  const allNavItems = useMemo(
    () => [
      ...ADMIN_NAV_GROUPS.flatMap((group) => group.items),
      { id: 'ai', label: 'AI Assistant' },
    ],
    []
  )
  const activeItem = allNavItems.find((item) => item.id === activeTab)

  const unreadCount = useMemo(() => {
    const readSet = new Set(readNotificationIds)
    return notifications.filter((item) => !readSet.has(item.id)).length
  }, [notifications, readNotificationIds])

  const trimmedQuery = searchValue.trim()
  const needle = trimmedQuery.toLowerCase()

  const ticketMatches = useMemo(() => {
    if (needle.length < 2) return []
    return tickets
      .filter((t) => {
        const subject = String(t.subject || '').toLowerCase()
        const idText = `#${t.ticketId}`
        return subject.includes(needle) || idText.includes(needle)
      })
      .slice(0, 4)
  }, [tickets, needle])

  const userMatches = useMemo(() => {
    if (needle.length < 2) return []
    return users
      .filter((u) => {
        const name = String(u.name || '').toLowerCase()
        const email = String(u.email || '').toLowerCase()
        return name.includes(needle) || email.includes(needle)
      })
      .slice(0, 3)
  }, [users, needle])

  const reportMatches = useMemo(() => {
    if (needle.length < 2) return []
    return REPORT_LINKS.filter((item) => item.label.toLowerCase().includes(needle)).slice(0, 3)
  }, [needle])

  useEffect(() => {
    function handleKeyShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        const searchEl = document.querySelector(
          'input.dashboard-global-search, .dashboard-global-search input'
        )
        if (searchEl) {
          event.preventDefault()
          searchEl.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyShortcut)
    return () => window.removeEventListener('keydown', handleKeyShortcut)
  }, [])

  useEffect(() => {
    if (!searchFocused) return undefined
    function handleClickOutside(event) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target)) {
        setSearchFocused(false)
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setSearchFocused(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [searchFocused])

  function handleLogout() {
    logout()
    navigate('/login')
  }

  function handleSearchSubmit(event) {
    event.preventDefault()
    if (!trimmedQuery) return
    setSearchFocused(false)
    if (activeTab !== 'tickets' && activeTab !== 'dashboard') {
      onTabChange?.('tickets')
    }
  }

  const showPopover =
    searchFocused &&
    needle.length >= 2 &&
    (ticketMatches.length > 0 || userMatches.length > 0 || reportMatches.length > 0)

  return (
    <div
      className="admin-portal app-shell"
      data-admin-density={density === 'COMPACT' ? 'compact' : 'standard'}
    >
      <aside className="ap-sidebar">
        <AdminSidebarContent
          activeTab={activeTab}
          onSelectTab={onTabChange}
          unreadNotificationCount={unreadCount}
          ticketCount={ticketCount}
          userCount={userCount}
          userName={userName}
          onLogout={handleLogout}
        />
      </aside>

      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} label="Admin Portal menu">
        <AdminSidebarContent
          activeTab={activeTab}
          onSelectTab={onTabChange}
          unreadNotificationCount={unreadCount}
          ticketCount={ticketCount}
          userCount={userCount}
          userName={userName}
          onLogout={handleLogout}
          isMobileDrawer
          onCloseDrawer={() => setMobileOpen(false)}
        />
      </Drawer>

      <div className="app-main-column">
        <header className="ap-topbar">
          <div className="ap-topbar-left">
            <IconButton
              className="ap-mobile-menu-btn"
              label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <IconMenu size={18} />
            </IconButton>
            <Breadcrumb items={['Admin Portal', activeItem?.label || 'Dashboard']} />
          </div>

          <div className="ap-topbar-center" ref={searchWrapRef}>
            <form className="ap-search-form" onSubmit={handleSearchSubmit} role="search">
              <SearchInput
                className="dashboard-global-search"
                aria-label="Search tickets, users or reports"
                placeholder="Search tickets, users or reports..."
                value={searchValue}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  onSearchChange?.(e.target.value)
                  setSearchFocused(true)
                }}
              />
            </form>

            {showPopover && (
              <div className="ap-search-popover" role="region" aria-label="Search results">
                {ticketMatches.length > 0 && (
                  <>
                    <div className="ap-search-section-label">Tickets</div>
                    {ticketMatches.map((t) => (
                      <button
                        key={t.ticketId}
                        type="button"
                        className="ap-search-result-btn"
                        onClick={() => {
                          setSearchFocused(false)
                          onOpenTicket?.(t.ticketId)
                        }}
                      >
                        <span className="ap-search-result-title">
                          #{t.ticketId} {t.subject}
                        </span>
                        <span className="ap-search-result-meta">{t.status}</span>
                      </button>
                    ))}
                  </>
                )}

                {userMatches.length > 0 && (
                  <>
                    <div className="ap-search-section-label">Users</div>
                    {userMatches.map((u) => (
                      <button
                        key={u.userId}
                        type="button"
                        className="ap-search-result-btn"
                        onClick={() => {
                          setSearchFocused(false)
                          onTabChange?.('users')
                        }}
                      >
                        <span className="ap-search-result-title">{u.name}</span>
                        <span className="ap-search-result-meta">{u.role}</span>
                      </button>
                    ))}
                  </>
                )}

                {reportMatches.length > 0 && (
                  <>
                    <div className="ap-search-section-label">Pages &amp; Reports</div>
                    {reportMatches.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className="ap-search-result-btn"
                        onClick={() => {
                          setSearchFocused(false)
                          onTabChange?.(r.id)
                        }}
                      >
                        <span className="ap-search-result-title">{r.label}</span>
                        <span className="ap-search-result-meta">{r.meta}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="ap-topbar-right">
            <NotificationBell
              notifications={notifications}
              readIds={readNotificationIds}
              onMarkAllRead={onMarkAllNotificationsRead}
              onSelectNotification={onSelectNotification}
              onViewAll={onViewAllNotifications}
            />

            <span className="ap-role-badge">ADMIN</span>

            <Dropdown
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  className="ap-avatar-trigger"
                  aria-expanded={open}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  onClick={toggle}
                >
                  <Avatar name={userName} size="sm" />
                  <span className="ap-avatar-name">{userName}</span>
                  <IconChevronDown size={14} />
                </button>
              )}
              header={
                <div style={{ display: 'grid', gap: 2 }}>
                  <strong style={{ fontSize: '14px', color: '#102A56' }}>{userName}</strong>
                  <span style={{ fontSize: '12px', color: '#475569' }}>
                    {user?.email || 'ADMIN'}
                  </span>
                </div>
              }
              items={[
                {
                  id: 'profile',
                  label: 'My Profile',
                  icon: <IconUser size={15} />,
                  onClick: () => onTabChange?.('profile'),
                },
                {
                  id: 'settings',
                  label: 'Settings',
                  icon: <IconSettings size={15} />,
                  onClick: () => onTabChange?.('settings'),
                },
                {
                  id: 'ai',
                  label: 'AI Assistant',
                  icon: <IconSparkles size={15} />,
                  onClick: () => onTabChange?.('ai'),
                },
                {
                  id: 'password',
                  label: 'Change Password',
                  icon: <IconLock size={15} />,
                  onClick: () => navigate('/forgot-password'),
                },
                {
                  id: 'signout',
                  label: 'Sign Out',
                  icon: <IconLogout size={15} />,
                  danger: true,
                  onClick: handleLogout,
                },
              ]}
            />
          </div>
        </header>

        <main className="app-content ap-content" id="main-content" tabIndex="-1">
          {children}
        </main>
      </div>
    </div>
  )
}
