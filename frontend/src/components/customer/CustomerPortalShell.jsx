import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { NotificationBell } from '../NotificationCenter'
import { IconButton } from '../ui/Button'
import { SearchInput } from '../ui/FormControls'
import {
  BrandMark,
  IconArrowRight,
  IconBell,
  IconBook,
  IconChevronDown,
  IconClose,
  IconDashboard,
  IconHeadset,
  IconLock,
  IconLogout,
  IconMenu,
  IconPlus,
  IconSettings,
  IconSparkles,
  IconTicket,
  IconUser,
} from '../ui/Icons'
import { Breadcrumb } from '../ui/Navigation'
import { Drawer } from '../ui/Overlay'
import { Avatar, Dropdown } from '../ui/Surface'
import '../../styles/customer-portal.css'

const PRIMARY_NAV_ITEMS = [
  { id: 'overview', label: 'Dashboard', icon: <IconDashboard size={17} /> },
  { id: 'tickets', label: 'My Tickets', icon: <IconTicket size={17} /> },
  { id: 'create', label: 'Create Ticket', icon: <IconPlus size={17} /> },
  { id: 'kb', label: 'Knowledge Base', icon: <IconBook size={17} /> },
  { id: 'notifications', label: 'Notifications', icon: <IconBell size={17} /> },
  { id: 'ai', label: 'AI Assistant', icon: <IconSparkles size={17} /> },
]

const SECONDARY_NAV_ITEMS = [
  { id: 'profile', label: 'My Profile', icon: <IconUser size={17} /> },
  { id: 'settings', label: 'Settings', icon: <IconSettings size={17} /> },
]

function CustomerSidebarContent({
  activeTab,
  onSelectTab,
  unreadNotificationCount,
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
      <div className="cp-sidebar-header">
        <div className="cp-brand">
          <span className="cp-brand-icon" aria-hidden="true">
            <BrandMark size={18} />
          </span>
          <span className="cp-brand-name">ResolveDesk</span>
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

      <div className="cp-sidebar-portal-label">Customer Portal</div>

      <nav className="cp-sidebar-nav" aria-label="Customer Portal navigation">
        {PRIMARY_NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id
          const showUnread = item.id === 'notifications' && unreadNotificationCount > 0
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`cp-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => navigateTo(item.id)}
            >
              <span className="cp-nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span className="cp-nav-label">{item.label}</span>
              {showUnread && (
                <span className="cp-nav-badge cp-nav-badge--alert" aria-hidden="true">
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              )}
            </button>
          )
        })}

        <div className="cp-sidebar-divider" aria-hidden="true" />

        {SECONDARY_NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`cp-nav-item ${isActive ? 'active' : ''}`}
              onClick={() => navigateTo(item.id)}
            >
              <span className="cp-nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span className="cp-nav-label">{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="cp-sidebar-footer">
        <button
          type="button"
          aria-current={activeTab === 'contact' ? 'page' : undefined}
          className={`cp-sidebar-contact ${activeTab === 'contact' ? 'active' : ''}`}
          onClick={() => navigateTo('contact')}
        >
          <span className="cp-sidebar-contact-icon" aria-hidden="true">
            <IconHeadset size={15} />
          </span>
          <span className="cp-sidebar-contact-text">
            <span className="cp-sidebar-contact-title">Contact Support</span>
            <span className="cp-sidebar-contact-sub">We&apos;re here to help!</span>
          </span>
          <IconArrowRight size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="cp-sidebar-user"
          aria-label={`Open profile for ${userName}`}
          onClick={() => navigateTo('profile')}
        >
          <Avatar name={userName} size="sm" />
          <span className="cp-sidebar-user-name">{userName}</span>
          <IconChevronDown size={14} aria-hidden="true" />
        </button>

        <button
          type="button"
          className="cp-sidebar-signout"
          onClick={onLogout}
        >
          <span className="cp-nav-icon" aria-hidden="true">
            <IconLogout size={16} />
          </span>
          <span>Sign Out</span>
        </button>
      </div>
    </>
  )
}

export function CustomerPortalShell({
  activeTab,
  breadcrumbItems,
  onTabChange,
  tickets = [],
  notifications = [],
  readNotificationIds = [],
  unreadCountOverride = null,
  onMarkAllNotificationsRead,
  onSelectNotification,
  onViewAllNotifications,
  onOpenTicket,
  onOpenArticle,
  onSearchTickets,
  children,
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [kbMatches, setKbMatches] = useState([])
  const searchWrapRef = useRef(null)

  const userName = user?.name || 'Customer'
  const allNavItems = useMemo(
    () => [
      ...PRIMARY_NAV_ITEMS,
      ...SECONDARY_NAV_ITEMS,
      { id: 'contact', label: 'Contact Support' },
    ],
    []
  )
  const activeItem = allNavItems.find((item) => item.id === activeTab)

  const computedUnreadCount = useMemo(() => {
    const readSet = new Set(readNotificationIds)
    return notifications.filter((item) => !readSet.has(item.id)).length
  }, [notifications, readNotificationIds])
  const unreadCount =
    typeof unreadCountOverride === 'number' ? unreadCountOverride : computedUnreadCount

  const trimmedQuery = searchQuery.trim()

  const ticketMatches = useMemo(() => {
    if (trimmedQuery.length < 2) return []
    const needle = trimmedQuery.toLowerCase()
    return tickets
      .filter((t) => {
        const subject = String(t.subject || '').toLowerCase()
        const idText = `#${t.ticketId}`
        return subject.includes(needle) || idText.includes(needle)
      })
      .slice(0, 4)
  }, [tickets, trimmedQuery])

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

  useEffect(() => {
    if (trimmedQuery.length < 2) {
      return undefined
    }
    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await api.get('/kb', {
          params: { query: trimmedQuery, page: 0, size: 3 },
        })
        if (!cancelled) {
          const items = Array.isArray(data?.content)
            ? data.content
            : Array.isArray(data)
              ? data
              : []
          setKbMatches(items.slice(0, 3))
        }
      } catch {
        if (!cancelled) setKbMatches([])
      }
    }, 180)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [trimmedQuery])

  const visibleKbMatches = trimmedQuery.length >= 2 ? kbMatches : []

  function handleLogout() {
    logout()
    navigate('/login')
  }

  function handleSearchSubmit(event) {
    event.preventDefault()
    if (!trimmedQuery) return
    setSearchFocused(false)
    onSearchTickets?.(trimmedQuery)
  }

  const showPopover =
    searchFocused &&
    trimmedQuery.length >= 2 &&
    (ticketMatches.length > 0 || visibleKbMatches.length > 0)

  return (
    <div className="customer-portal app-shell">
      <aside className="cp-sidebar">
        <CustomerSidebarContent
          activeTab={activeTab}
          onSelectTab={onTabChange}
          unreadNotificationCount={unreadCount}
          userName={userName}
          onLogout={handleLogout}
        />
      </aside>

      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} label="Customer Portal menu">
        <CustomerSidebarContent
          activeTab={activeTab}
          onSelectTab={onTabChange}
          unreadNotificationCount={unreadCount}
          userName={userName}
          onLogout={handleLogout}
          isMobileDrawer
          onCloseDrawer={() => setMobileOpen(false)}
        />
      </Drawer>

      <div className="app-main-column">
        <header className="cp-topbar">
          <div className="cp-topbar-left">
            <IconButton
              className="cp-mobile-menu-btn"
              label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
            >
              <IconMenu size={18} />
            </IconButton>
            <Breadcrumb
              items={
                Array.isArray(breadcrumbItems) && breadcrumbItems.length > 0
                  ? breadcrumbItems
                  : ['Customer Portal', activeItem?.label || 'Dashboard']
              }
            />
          </div>

          <div className="cp-topbar-center" ref={searchWrapRef}>
            <form className="cp-search-form" onSubmit={handleSearchSubmit} role="search">
              <SearchInput
                className="dashboard-global-search"
                aria-label="Search tickets or articles"
                placeholder="Search tickets or articles..."
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchFocused(true)
                }}
              />
            </form>

            {showPopover && (
              <div className="cp-search-popover" role="region" aria-label="Search results">
                {ticketMatches.length > 0 && (
                  <>
                    <div className="cp-search-section-label">Tickets</div>
                    {ticketMatches.map((t) => (
                      <button
                        key={t.ticketId}
                        type="button"
                        className="cp-search-result-btn"
                        onClick={() => {
                          setSearchFocused(false)
                          onOpenTicket?.(t.ticketId)
                        }}
                      >
                        <span className="cp-search-result-title">
                          #{t.ticketId} {t.subject}
                        </span>
                        <span className="cp-search-result-meta">{t.status}</span>
                      </button>
                    ))}
                  </>
                )}

                {visibleKbMatches.length > 0 && (
                  <>
                    <div className="cp-search-section-label">Knowledge Base</div>
                    {visibleKbMatches.map((art) => (
                      <button
                        key={art.articleId}
                        type="button"
                        className="cp-search-result-btn"
                        onClick={() => {
                          setSearchFocused(false)
                          if (onOpenArticle) {
                            onOpenArticle(art.articleId)
                          } else {
                            onTabChange?.('kb')
                          }
                        }}
                      >
                        <span className="cp-search-result-title">{art.title}</span>
                        <span className="cp-search-result-meta">Article</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="cp-topbar-right">
            <NotificationBell
              notifications={notifications}
              readIds={readNotificationIds}
              unreadCountOverride={unreadCountOverride}
              onMarkAllRead={onMarkAllNotificationsRead}
              onSelectNotification={onSelectNotification}
              onViewAll={onViewAllNotifications}
            />

            <span className="cp-role-badge">CUSTOMER</span>

            <Dropdown
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  className="cp-avatar-trigger"
                  aria-expanded={open}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  onClick={toggle}
                >
                  <Avatar name={userName} size="sm" />
                  <IconChevronDown size={14} />
                </button>
              )}
              header={
                <div style={{ display: 'grid', gap: 2 }}>
                  <strong style={{ fontSize: '14px', color: '#102A56' }}>{userName}</strong>
                  <span style={{ fontSize: '12px', color: '#475569' }}>
                    {user?.email || 'CUSTOMER'}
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

        <main className="app-content cp-content" id="main-content" tabIndex="-1">
          {children}
        </main>
      </div>
    </div>
  )
}
