import { useState } from 'react'
import { Button } from '../ui/Button'
import { Alert, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import {
  IconBell,
  IconCheck,
  IconClock,
  IconClose,
  IconMail,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconStar,
  IconTicket,
} from '../ui/Icons'
import { ConfirmDialog } from '../ui/Overlay'

const EVENT_TYPE_META = {
  TICKET_CREATED: {
    label: 'Ticket Created',
    tone: 'blue',
    icon: <IconPlus size={16} />,
  },
  TICKET_ASSIGNED: {
    label: 'Agent Assigned',
    tone: 'purple',
    icon: <IconTicket size={16} />,
  },
  AGENT_REPLIED: {
    label: 'Agent Replied',
    tone: 'blue',
    icon: <IconMail size={16} />,
  },
  STATUS_CHANGED: {
    label: 'Status Updated',
    tone: 'orange',
    icon: <IconClock size={16} />,
  },
  TICKET_RESOLVED: {
    label: 'Ticket Resolved',
    tone: 'green',
    icon: <IconCheck size={16} />,
  },
  TICKET_CLOSED: {
    label: 'Ticket Closed',
    tone: 'neutral',
    icon: <IconClose size={16} />,
  },
  TICKET_REOPENED: {
    label: 'Ticket Reopened',
    tone: 'orange',
    icon: <IconRefresh size={16} />,
  },
  FEEDBACK_SUBMITTED: {
    label: 'Feedback Saved',
    tone: 'green',
    icon: <IconStar size={16} />,
  },
}

const EVENT_FILTER_OPTIONS = [
  { value: '', label: 'All Event Types' },
  { value: 'TICKET_CREATED', label: 'Ticket Created' },
  { value: 'TICKET_ASSIGNED', label: 'Agent Assigned' },
  { value: 'AGENT_REPLIED', label: 'Agent Replied' },
  { value: 'STATUS_CHANGED', label: 'Status Updated' },
  { value: 'TICKET_RESOLVED', label: 'Ticket Resolved' },
  { value: 'TICKET_CLOSED', label: 'Ticket Closed' },
  { value: 'TICKET_REOPENED', label: 'Ticket Reopened' },
  { value: 'FEEDBACK_SUBMITTED', label: 'Feedback Saved' },
]

function formatNotificationTime(value) {
  if (!value) return 'Recently'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function isValidTicketReference(ticketId) {
  if (ticketId === null || ticketId === undefined || ticketId === '') return false
  const num = Number(ticketId)
  return Number.isInteger(num) && num > 0
}

export function CustomerNotificationsPage({
  notificationsPage,
  summary = null,
  filters,
  loading = false,
  loadError = '',
  actionBusyId = null,
  markingAll = false,
  clearingAll = false,
  onUpdateFilters,
  onClearFilters,
  onPageChange,
  onRetry,
  onRefresh,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onClearAll,
  onOpenTicket,
}) {
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [localError, setLocalError] = useState('')
  const [localNotice, setLocalNotice] = useState('')

  const items = notificationsPage?.content || []
  const page = notificationsPage?.page ?? filters.page ?? 0
  const size = notificationsPage?.size ?? 15
  const totalPages = notificationsPage?.totalPages ?? 0
  const totalElements = notificationsPage?.totalElements ?? items.length

  const totalCount = summary?.totalCount ?? null
  const unreadCount = summary?.unreadCount ?? null
  const readCount = summary?.readCount ?? null

  const hasActiveFilters = Boolean(filters.read !== 'ALL' || filters.eventType)
  const startRow = totalElements === 0 ? 0 : page * size + 1
  const endRow = totalElements === 0 ? 0 : Math.min(totalElements, page * size + items.length)

  async function handleMarkOneRead(notification) {
    if (!notification?.notificationId || notification.read || actionBusyId === notification.notificationId) {
      return
    }
    setLocalError('')
    setLocalNotice('')
    try {
      await onMarkRead?.(notification.notificationId)
      setLocalNotice('Notification marked as read.')
    } catch (err) {
      setLocalError(err?.message || 'Unable to mark notification as read.')
    }
  }

  async function handleMarkAll() {
    if (markingAll || !unreadCount) return
    setLocalError('')
    setLocalNotice('')
    try {
      await onMarkAllRead?.()
      setLocalNotice('All notifications marked as read.')
    } catch (err) {
      setLocalError(err?.message || 'Unable to mark all notifications as read.')
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDeleteItem) return
    const targetId = confirmDeleteItem.notificationId
    setLocalError('')
    setLocalNotice('')
    try {
      await onDeleteNotification?.(targetId)
      setConfirmDeleteItem(null)
      setLocalNotice('Notification deleted.')
    } catch (err) {
      setConfirmDeleteItem(null)
      setLocalError(err?.message || 'Unable to delete notification.')
    }
  }

  async function handleConfirmClearAll() {
    setLocalError('')
    setLocalNotice('')
    try {
      await onClearAll?.()
      setConfirmClearOpen(false)
      setLocalNotice('All notifications cleared.')
    } catch (err) {
      setConfirmClearOpen(false)
      setLocalError(err?.message || 'Unable to clear notifications.')
    }
  }

  async function handleOpenRelatedTicket(notification) {
    setLocalError('')
    if (!isValidTicketReference(notification?.ticketId)) {
      setLocalError('This notification does not reference a valid support ticket.')
      return
    }
    if (!notification.read && notification.notificationId) {
      await Promise.resolve(onMarkRead?.(notification.notificationId)).catch(() => null)
    }
    onOpenTicket?.(Number(notification.ticketId))
  }

  return (
    <div className="cp-notif-page">
      {/* 4. Page Header */}
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <div className="cp-notif-title-row">
            <h1 className="cp-page-title">Notifications</h1>
            {typeof unreadCount === 'number' && unreadCount > 0 && (
              <span className="cp-notif-unread-pill">{unreadCount} Unread</span>
            )}
          </div>
          <p className="cp-subtitle">Stay updated on your support requests.</p>
        </div>

        <div className="cp-notif-header-actions">
          <Button
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => {
              setLocalError('')
              setLocalNotice('')
              onRefresh?.()
            }}
          >
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={markingAll}
            disabled={markingAll || loading || !unreadCount}
            onClick={handleMarkAll}
          >
            <IconCheck size={14} />
            Mark All as Read
          </Button>
          {typeof totalCount === 'number' && totalCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              disabled={clearingAll || loading}
              onClick={() => setConfirmClearOpen(true)}
            >
              Clear All
            </Button>
          )}
        </div>
      </header>

      {localError && <Alert variant="error">{localError}</Alert>}
      {localNotice && <Alert variant="success">{localNotice}</Alert>}

      {/* 5. Reliable Server-Scoped Notification Summary */}
      {summary && (
        <section className="cp-kpi-grid cp-kpi-grid--3" aria-label="Notification summary">
          <button
            type="button"
            aria-label={`Total Notifications: ${totalCount}`}
            aria-pressed={filters.read === 'ALL'}
            className={`cp-kpi-card cp-kpi-card--blue cp-kpi-btn ${
              filters.read === 'ALL' ? 'is-selected' : ''
            }`}
            onClick={() => onUpdateFilters?.({ read: 'ALL' })}
          >
            <span className="cp-kpi-icon cp-kpi-icon--blue" aria-hidden="true">
              <IconBell size={20} />
            </span>
            <span className="cp-kpi-body">
              <span className="cp-kpi-label">Total Notifications</span>
              <strong className="cp-kpi-value">{totalCount}</strong>
              <span className="cp-kpi-helper">All recorded updates</span>
            </span>
          </button>

          <button
            type="button"
            aria-label={`Unread: ${unreadCount}`}
            aria-pressed={filters.read === 'UNREAD'}
            className={`cp-kpi-card cp-kpi-card--orange cp-kpi-btn ${
              filters.read === 'UNREAD' ? 'is-selected' : ''
            }`}
            onClick={() =>
              onUpdateFilters?.({ read: filters.read === 'UNREAD' ? 'ALL' : 'UNREAD' })
            }
          >
            <span className="cp-kpi-icon cp-kpi-icon--orange" aria-hidden="true">
              <IconSparkles size={20} />
            </span>
            <span className="cp-kpi-body">
              <span className="cp-kpi-label">Unread</span>
              <strong className="cp-kpi-value">{unreadCount}</strong>
              <span className="cp-kpi-helper">Needs your attention</span>
            </span>
          </button>

          <button
            type="button"
            aria-label={`Read: ${readCount}`}
            aria-pressed={filters.read === 'READ'}
            className={`cp-kpi-card cp-kpi-card--green cp-kpi-btn ${
              filters.read === 'READ' ? 'is-selected' : ''
            }`}
            onClick={() =>
              onUpdateFilters?.({ read: filters.read === 'READ' ? 'ALL' : 'READ' })
            }
          >
            <span className="cp-kpi-icon cp-kpi-icon--green" aria-hidden="true">
              <IconCheck size={20} />
            </span>
            <span className="cp-kpi-body">
              <span className="cp-kpi-label">Read</span>
              <strong className="cp-kpi-value">{readCount}</strong>
              <span className="cp-kpi-helper">Previously reviewed</span>
            </span>
          </button>
        </section>
      )}

      {/* 6. Notification Filters */}
      <section className="cp-card cp-filter-card" aria-label="Filter notifications">
        <div className="cp-notif-filter-row">
          <div className="cp-notif-tabs" role="group" aria-label="Filter by read status">
            {[
              { id: 'ALL', label: 'All Notifications' },
              { id: 'UNREAD', label: 'Unread' },
              { id: 'READ', label: 'Read' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filters.read === tab.id}
                className={`cp-kb-cat-chip ${filters.read === tab.id ? 'is-active' : ''}`}
                onClick={() => onUpdateFilters?.({ read: tab.id })}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="cp-notif-filter-controls">
            <select
              aria-label="Filter by event type"
              className="cp-filter-select cp-notif-type-select"
              value={filters.eventType}
              onChange={(e) => onUpdateFilters?.({ eventType: e.target.value })}
            >
              {EVENT_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                className="cp-clear-filters-btn"
                onClick={onClearFilters}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>

        <div className="cp-filter-meta">
          <span className="cp-match-count">
            Showing <strong>{totalElements}</strong> notification{totalElements === 1 ? '' : 's'}
          </span>
        </div>
      </section>

      {/* 7. Persisted Notification Feed Card */}
      <section className="cp-card cp-notif-list-card" aria-label="Customer notifications list">
        {loading ? (
          <div className="cp-kb-body">
            <LoadingState label="Loading notifications..." rows={5} />
          </div>
        ) : loadError && items.length === 0 ? (
          <div className="cp-kb-body">
            <ErrorState message={loadError} onRetry={onRetry} />
          </div>
        ) : items.length === 0 ? (
          <div className="cp-kb-body">
            {hasActiveFilters ? (
              <EmptyState
                icon={<IconBell size={20} />}
                title="No matching notifications found"
                description="Try switching between Unread/Read or selecting another event type."
                action={
                  <Button variant="secondary" size="sm" onClick={onClearFilters}>
                    Clear Filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<IconBell size={20} />}
                title="No notifications yet"
                description="Ticket updates, agent assignments, and public support replies will appear here."
              />
            )}
          </div>
        ) : (
          <>
            <ul className="cp-notif-list">
              {items.map((item) => {
                const meta = EVENT_TYPE_META[item.eventType] || {
                  label: item.eventType || 'Update',
                  tone: 'blue',
                  icon: <IconBell size={16} />,
                }
                const isBusy = actionBusyId === item.notificationId
                const hasValidTicket = isValidTicketReference(item.ticketId)

                return (
                  <li
                    key={item.notificationId}
                    className={`cp-notif-item ${!item.read ? 'is-unread' : ''}`}
                  >
                    <span
                      className={`cp-notif-icon cp-notif-icon--${meta.tone}`}
                      aria-hidden="true"
                    >
                      {meta.icon}
                    </span>

                    <div className="cp-notif-body">
                      <div className="cp-notif-head-row">
                        <div className="cp-notif-title-wrap">
                          <strong className="cp-notif-title">{item.title}</strong>
                          <span className="cp-notif-event-badge">{meta.label}</span>
                          {hasValidTicket && (
                            <span className="cp-ticket-number-pill">#{item.ticketId}</span>
                          )}
                          {!item.read && <span className="cp-notif-new-pill">Unread</span>}
                        </div>
                        <time className="cp-helper-text" dateTime={item.createdAt || undefined}>
                          {formatNotificationTime(item.createdAt)}
                        </time>
                      </div>

                      <p className="cp-notif-message">{item.message}</p>

                      <div className="cp-notif-actions">
                        {hasValidTicket && (
                          <Button
                            variant="soft"
                            size="sm"
                            onClick={() => handleOpenRelatedTicket(item)}
                          >
                            View Ticket
                          </Button>
                        )}
                        {!item.read && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={isBusy}
                            disabled={isBusy}
                            onClick={() => handleMarkOneRead(item)}
                          >
                            <IconCheck size={13} />
                            Mark as Read
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          aria-label={`Delete notification: ${item.title}`}
                          onClick={() => setConfirmDeleteItem(item)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>

            <div className="cp-pagination-bar">
              <div className="cp-pagination-summary">
                Showing <strong>{startRow}</strong>–<strong>{endRow}</strong> of{' '}
                <strong>{totalElements}</strong> notification{totalElements === 1 ? '' : 's'}
                {totalPages > 0 ? ` · Page ${page + 1} of ${totalPages}` : ''}
              </div>
              <div className="cp-page-nav-btns">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 0 || loading}
                  onClick={() => onPageChange?.(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={totalPages === 0 || page >= totalPages - 1 || loading}
                  onClick={() => onPageChange?.(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(confirmDeleteItem)}
        title="Delete Notification?"
        message={`Remove "${confirmDeleteItem?.title || 'this notification'}" permanently?`}
        confirmLabel="Delete"
        danger
        busy={Boolean(confirmDeleteItem && actionBusyId === confirmDeleteItem.notificationId)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteItem(null)}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Notifications?"
        message="This will permanently delete all of your notifications. Continue?"
        confirmLabel="Clear All"
        danger
        busy={clearingAll}
        onConfirm={handleConfirmClearAll}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  )
}
