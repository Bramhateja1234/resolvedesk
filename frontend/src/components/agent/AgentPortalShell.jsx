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
  IconCheckSquare,
  IconChevronDown,
  IconClose,
  IconDashboard,
  IconFileText,
  IconInbox,
  IconLogout,
  IconMenu,
  IconRefresh,
  IconSettings,
  IconTicket,
  IconUser,
  IconUsers,
} from '../ui/Icons'
import { Breadcrumb } from '../ui/Navigation'
import { Drawer } from '../ui/Overlay'
import { Avatar, Dropdown } from '../ui/Surface'
import { useToast } from '../ui/useToast'
import '../../styles/agent-portal.css'

// Exact navigation order mandated for ResolveDesk Agent Portal.
// All 10 ResolveDesk Agent Portal navigation items (Phases 1–11) are live.
const AGENT_NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: <IconDashboard size={17} />, ready: true },
  { id: 'my-tickets', label: 'My Tickets', icon: <IconTicket size={17} />, ready: true },
  { id: 'assigned-tickets', label: 'Assigned Tickets', icon: <IconCheckSquare size={17} />, ready: true },
  { id: 'unassigned-tickets', label: 'Unassigned Tickets', icon: <IconInbox size={17} />, ready: true },
  { id: 'customers', label: 'Customers', icon: <IconUsers size={17} />, ready: true },
  { id: 'kb', label: 'Knowledge Base', icon: <IconBook size={17} />, ready: true },
  { id: 'reports', label: 'Reports', icon: <IconFileText size={17} />, ready: true },
  { id: 'notifications', label: 'Notifications', icon: <IconBell size={17} />, ready: true },
  { id: 'profile', label: 'My Profile', icon: <IconUser size={17} />, ready: true },
  { id: 'settings', label: 'Settings', icon: <IconSettings size={17} />, ready: true },
]

function AgentSidebarContent({
  activeTab,
  onSelectItem,
  unreadNotificationCount,
  userName,
  onLogout,
  isMobileDrawer = false,
  onCloseDrawer,
}) {
  function handleClick(item) {
    onSelectItem?.(item)
    onCloseDrawer?.()
  }

  return (
    <>
      <div className="ag-sidebar-header">
        <div className="ag-brand">
          <span className="ag-brand-icon" aria-hidden="true">
            <BrandMark size={18} />
          </span>
          <span className="ag-brand-name">ResolveDesk</span>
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

      <div className="ag-sidebar-portal-label">Agent Portal</div>

      <nav className="ag-sidebar-nav" aria-label="Agent Portal navigation">
        {AGENT_NAV_ITEMS.map((item, idx) => {
          const isActive = activeTab === item.id
          const showUnread = item.id === 'notifications' && unreadNotificationCount > 0
          return (
            <div key={item.id}>
              {idx === 8 && <div className="ag-sidebar-divider" aria-hidden="true" />}
              <button
                type="button"
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                aria-disabled={!item.ready ? 'true' : undefined}
                title={!item.ready ? `${item.label} will be implemented in a future Agent Portal phase` : undefined}
                className={`ag-nav-item ${isActive ? 'active' : ''} ${!item.ready ? 'is-planned' : ''}`}
                onClick={() => handleClick(item)}
              >
                <span className="ag-nav-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="ag-nav-label">{item.label}</span>
                {showUnread && (
                  <span className="ag-nav-badge ag-nav-badge--alert" aria-hidden="true">
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </span>
                )}
              </button>
            </div>
          )
        })}
      </nav>

      <div className="ag-sidebar-footer">
        <button
          type="button"
          className="ag-sidebar-user"
          aria-label={`Agent account ${userName}`}
          onClick={() => handleClick(AGENT_NAV_ITEMS.find((i) => i.id === 'profile'))}
        >
          <Avatar name={userName} size="sm" />
          <span className="ag-sidebar-user-name">{userName}</span>
          <IconChevronDown size={14} aria-hidden="true" />
        </button>

        <button type="button" className="ag-sidebar-signout" onClick={onLogout}>
          <span className="ag-nav-icon" aria-hidden="true">
            <IconLogout size={16} />
          </span>
          <span>Sign Out</span>
        </button>
      </div>
    </>
  )
}

export function AgentPortalShell({
  activeTab = 'dashboard',
  onTabChange,
  breadcrumbItems,
  searchableTickets = [],
  notifications = [],
  readNotificationIds = [],
  unreadNotificationCount = 0,
  onMarkAllNotificationsRead,
  onSelectNotification,
  onViewAllNotifications,
  onQuickRefresh,
  refreshing = false,
  onOpenTicket,
  compact = false,
  children,
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const searchWrapRef = useRef(null)

  const userName = user?.name || 'Support Agent'
  const activeItem = AGENT_NAV_ITEMS.find((i) => i.id === activeTab) || AGENT_NAV_ITEMS[0]

  const trimmedQuery = searchQuery.trim()
  const ticketMatches = useMemo(() => {
    if (trimmedQuery.length < 2) return []
    const needle = trimmedQuery.toLowerCase()
    return searchableTickets
      .filter((t) => {
        const subject = String(t.subject || '').toLowerCase()
        const idText = `#${t.ticketId}`
        const cust = String(t.customerName || '').toLowerCase()
        return subject.includes(needle) || idText.includes(needle) || cust.includes(needle)
      })
      .slice(0, 5)
  }, [searchableTickets, trimmedQuery])

  useEffect(() => {
    function handleKeyShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        const el = document.querySelector(
          'input.dashboard-global-search, .dashboard-global-search input'
        )
        if (el) {
          event.preventDefault()
          el.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyShortcut)
    return () => window.removeEventListener('keydown', handleKeyShortcut)
  }, [])

  useEffect(() => {
    if (!searchFocused) return undefined
    function onOutside(e) {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchFocused(false)
      }
    }
    function onEscape(e) {
      if (e.key === 'Escape') setSearchFocused(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEscape)
    }
  }, [searchFocused])

  function handleSelectNavItem(item) {
    if (!item) return
    if (!item.ready) {
      showToast(`${item.label} will be implemented in a future Agent Portal phase.`, 'info')
      return
    }
    onTabChange?.(item.id)
  }

  function handleLogout() {
    logout()
    navigate('/login')
  }

  const showPopover = searchFocused && trimmedQuery.length >= 2 && ticketMatches.length > 0

  return (
    <div className={`agent-portal app-shell ${compact ? 'is-compact' : ''}`}>
      <aside className="ag-sidebar">
        <AgentSidebarContent
          activeTab={activeTab}
          onSelectItem={handleSelectNavItem}
          unreadNotificationCount={unreadNotificationCount}
          userName={userName}
          onLogout={handleLogout}
        />
      </aside>

      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} label="Agent Portal menu">
        <AgentSidebarContent
          activeTab={activeTab}
          onSelectItem={handleSelectNavItem}
          unreadNotificationCount={unreadNotificationCount}
          userName={userName}
          onLogout={handleLogout}
          isMobileDrawer
          onCloseDrawer={() => setMobileOpen(false)}
        />
      </Drawer>

      <div className="app-main-column">
        <header className="ag-topbar">
          <div className="ag-topbar-left">
            <IconButton
              className="ag-mobile-menu-btn"
              label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <IconMenu size={18} />
            </IconButton>
            <Breadcrumb
              items={
                Array.isArray(breadcrumbItems) && breadcrumbItems.length > 0
                  ? breadcrumbItems
                  : activeTab === 'my-tickets'
                    ? ['Agent', 'My Tickets']
                    : activeTab === 'assigned-tickets'
                      ? ['Agent', 'Assigned Tickets']
                      : activeTab === 'unassigned-tickets'
                        ? ['Agent', 'Unassigned Tickets']
                        : activeTab === 'customers'
                          ? ['Agent', 'Customers']
                          : activeTab === 'kb'
                            ? ['Agent', 'Knowledge Base']
                            : activeTab === 'reports'
                              ? ['Agent', 'Reports']
                              : activeTab === 'notifications'
                                ? ['Agent', 'Notifications']
                                : activeTab === 'profile'
                                  ? ['Agent', 'My Profile']
                                  : activeTab === 'settings'
                                    ? ['Agent', 'Settings']
                                    : ['Agent Portal', activeItem.label]
              }
            />
          </div>

          <div className="ag-topbar-center" ref={searchWrapRef}>
            <form
              className="ag-search-form"
              role="search"
              onSubmit={(e) => {
                e.preventDefault()
                if (ticketMatches.length > 0) {
                  setSearchFocused(false)
                  onOpenTicket?.(ticketMatches[0].ticketId)
                }
              }}
            >
              <SearchInput
                className="dashboard-global-search"
                aria-label="Search assigned tickets"
                placeholder="Search tickets..."
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchFocused(true)
                }}
              />
            </form>

            {showPopover && (
              <div className="ag-search-popover" role="region" aria-label="Search results">
                <div className="ag-search-section-label">Your Recent Tickets</div>
                {ticketMatches.map((t) => (
                  <button
                    key={t.ticketId}
                    type="button"
                    className="ag-search-result-btn"
                    onClick={() => {
                      setSearchFocused(false)
                      onOpenTicket?.(t.ticketId)
                    }}
                  >
                    <span className="ag-search-result-title">
                      #{t.ticketId} {t.subject}
                    </span>
                    <span className="ag-search-result-meta">{t.status}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="ag-topbar-right">
            {onQuickRefresh && (
              <button
                type="button"
                className="ag-quick-btn"
                aria-label="Quick refresh dashboard"
                title="Refresh dashboard"
                disabled={refreshing}
                onClick={onQuickRefresh}
              >
                <IconRefresh size={16} />
              </button>
            )}

            <NotificationBell
              notifications={notifications}
              readIds={readNotificationIds}
              unreadCountOverride={unreadNotificationCount}
              onMarkAllRead={onMarkAllNotificationsRead}
              onSelectNotification={onSelectNotification}
              onViewAll={onViewAllNotifications}
            />

            <span className="ag-role-badge">AGENT</span>

            <Dropdown
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  className="ag-avatar-trigger"
                  aria-expanded={open}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  onClick={toggle}
                >
                  <Avatar name={userName} size="sm" />
                  <span className="ag-avatar-name">{userName}</span>
                  <IconChevronDown size={14} />
                </button>
              )}
              header={
                <div style={{ display: 'grid', gap: 2 }}>
                  <strong style={{ fontSize: '14px', color: '#102A56' }}>{userName}</strong>
                  <span style={{ fontSize: '12px', color: '#475569' }}>
                    {user?.email || 'AGENT'}
                  </span>
                </div>
              }
              items={[
                {
                  id: 'dashboard',
                  label: 'Dashboard',
                  icon: <IconDashboard size={15} />,
                  onClick: () => onTabChange?.('dashboard'),
                },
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

        <main className="app-content ag-content" id="main-content" tabIndex="-1">
          {children}
        </main>
      </div>
    </div>
  )
}
