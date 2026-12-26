import { useEffect, useMemo, useRef, useState } from 'react'
import { formatRelativeTime } from '../utils/notifications'
import { Button } from './ui/Button'
import { Badge, EmptyState } from './ui/Feedback'
import {
  IconBell,
  IconCheck,
  IconClock,
  IconMail,
  IconSparkles,
  IconTicket,
} from './ui/Icons'
import { Card, CardHeader } from './ui/Surface'

function NotificationGlyph({ tone }) {
  if (tone === 'success') return <IconCheck size={15} />
  if (tone === 'warning') return <IconClock size={15} />
  if (tone === 'info') return <IconMail size={15} />
  if (tone === 'brand') return <IconSparkles size={15} />
  return <IconTicket size={15} />
}

export function NotificationBell({
  notifications = [],
  readIds = [],
  unreadCountOverride = null,
  onMarkAllRead,
  onSelectNotification,
  onViewAll,
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const readSet = useMemo(() => new Set(readIds), [readIds])
  const computedUnreadCount = useMemo(
    () => notifications.filter((item) => !readSet.has(item.id)).length,
    [notifications, readSet]
  )
  const unreadCount =
    typeof unreadCountOverride === 'number' ? unreadCountOverride : computedUnreadCount

  useEffect(() => {
    if (!open) return undefined
    function handleOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    function handleEsc(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  return (
    <div className="notification-bell-wrap" ref={containerRef}>
      <button
        type="button"
        className="topbar-icon-btn"
        aria-label={`Open notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((prev) => !prev)}
      >
        <IconBell size={18} />
        {unreadCount > 0 && (
          <span className="topbar-bell-badge" aria-hidden="true">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notification-popover" role="region" aria-label="Recent notifications">
          <div className="notification-popover-head">
            <strong>Notifications</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notification-mark-btn"
                onClick={() => onMarkAllRead?.()}
              >
                Mark all as read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="notification-popover-empty">
              <p>You&apos;re all caught up. Ticket and support updates appear here.</p>
            </div>
          ) : (
            <ul className="notification-popover-list">
              {notifications.slice(0, 5).map((item) => {
                const isUnread = !readSet.has(item.id)
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`notification-popover-item ${isUnread ? 'is-unread' : ''}`}
                      onClick={() => {
                        setOpen(false)
                        onSelectNotification?.(item)
                      }}
                    >
                      <span className={`notification-dot-badge notification-dot-badge--${item.tone}`}>
                        <NotificationGlyph tone={item.tone} />
                      </span>
                      <div className="notification-item-copy">
                        <strong>{item.title}</strong>
                        <span>{item.description}</span>
                      </div>
                      <small>{formatRelativeTime(item.timestamp)}</small>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {onViewAll && (
            <button
              type="button"
              className="notification-popover-footer"
              onClick={() => {
                setOpen(false)
                onViewAll()
              }}
            >
              View all notifications →
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export function NotificationsPanel({
  notifications = [],
  readIds = [],
  onMarkAllRead,
  onSelectNotification,
}) {
  const readSet = useMemo(() => new Set(readIds), [readIds])
  const unreadCount = notifications.filter((item) => !readSet.has(item.id)).length

  return (
    <Card>
      <CardHeader
        title="Notifications & Updates"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread support update${unreadCount === 1 ? '' : 's'}`
            : 'All notifications caught up'
        }
        actions={
          unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={onMarkAllRead}>
              <IconCheck size={14} />
              Mark all as read
            </Button>
          )
        }
      />
      {notifications.length === 0 ? (
        <EmptyState
          icon={<IconBell size={20} />}
          title="No notifications yet"
          description="Status updates, ticket assignments, and replies will appear here automatically."
        />
      ) : (
        <ul className="notification-feed-list">
          {notifications.map((item) => {
            const isUnread = !readSet.has(item.id)
            return (
              <li key={item.id} className={isUnread ? 'is-unread' : ''}>
                <span className={`notification-dot-badge notification-dot-badge--${item.tone}`}>
                  <NotificationGlyph tone={item.tone} />
                </span>
                <div className="notification-feed-body">
                  <div className="notification-feed-top">
                    <strong>{item.title}</strong>
                    {isUnread && <Badge tone="brand">New</Badge>}
                    <small>{formatRelativeTime(item.timestamp)}</small>
                  </div>
                  <p>{item.description}</p>
                </div>
                {item.ticketId && (
                  <Button
                    variant="soft"
                    size="sm"
                    onClick={() => onSelectNotification?.(item)}
                  >
                    View Ticket
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
