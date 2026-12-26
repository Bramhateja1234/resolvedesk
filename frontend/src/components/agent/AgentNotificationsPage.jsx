import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { formatRelativeTime } from '../../utils/notifications'
import { Button } from '../ui/Button'
import { Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { SearchInput, Select } from '../ui/FormControls'
import {
  IconArrowRight,
  IconBell,
  IconCheck,
  IconCheckSquare,
  IconClock,
  IconClose,
  IconMail,
  IconRefresh,
  IconStar,
  IconTicket,
} from '../ui/Icons'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const PAGE_SIZES = [10, 20, 50]

const STATUS_TABS = [
  { key: 'ALL', label: 'All' },
  { key: 'UNREAD', label: 'Unread' },
  { key: 'READ', label: 'Read' },
]

const EVENT_TYPE_OPTIONS = [
  { value: '', label: 'All Event Types' },
  { value: 'TICKET_ASSIGNED', label: 'Ticket Assigned' },
  { value: 'CUSTOMER_REPLIED', label: 'Customer Replied' },
  { value: 'PRIORITY_CHANGED', label: 'Priority Changed' },
  { value: 'STATUS_CHANGED', label: 'Status Changed' },
  { value: 'TICKET_RESOLVED', label: 'Ticket Resolved' },
  { value: 'TICKET_CLOSED', label: 'Ticket Closed' },
  { value: 'TICKET_REOPENED', label: 'Ticket Reopened' },
  { value: 'FEEDBACK_SUBMITTED', label: 'Feedback Submitted' },
]

function getEventMeta(eventType) {
  switch (String(eventType || '').toUpperCase()) {
    case 'TICKET_ASSIGNED':
      return { label: 'Assigned', tone: 'info', icon: <IconTicket size={15} /> }
    case 'CUSTOMER_REPLIED':
      return { label: 'Customer Reply', tone: 'brand', icon: <IconMail size={15} /> }
    case 'PRIORITY_CHANGED':
      return { label: 'Priority', tone: 'warning', icon: <IconClock size={15} /> }
    case 'TICKET_RESOLVED':
      return { label: 'Resolved', tone: 'success', icon: <IconCheck size={15} /> }
    case 'TICKET_CLOSED':
      return { label: 'Closed', tone: 'neutral', icon: <IconCheckSquare size={15} /> }
    case 'TICKET_REOPENED':
      return { label: 'Reopened', tone: 'warning', icon: <IconRefresh size={15} /> }
    case 'FEEDBACK_SUBMITTED':
      return { label: 'Feedback', tone: 'success', icon: <IconStar size={15} /> }
    case 'STATUS_CHANGED':
    default:
      return { label: 'Status Update', tone: 'info', icon: <IconBell size={15} /> }
  }
}

function formatFullDateTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return String(value)
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AgentNotificationsPage({
  refreshVersion = 0,
  onOpenTicket,
  onUnreadCountChange,
}) {
  const { showToast } = useToast()

  const [readFilter, setReadFilter] = useState('ALL')
  const [eventType, setEventType] = useState('')
  const [draftSearch, setDraftSearch] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)

  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: 10,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
  })
  const [summary, setSummary] = useState({ totalCount: 0, unreadCount: 0, readCount: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [localTick, setLocalTick] = useState(0)
  const [busyIds, setBusyIds] = useState(() => new Set())
  const [markingAll, setMarkingAll] = useState(false)
  const reqSeqRef = useRef(0)

  // Debounced search (300ms)
  useEffect(() => {
    const trimmed = draftSearch.trim()
    if (trimmed === search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setSearch(trimmed)
      setPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [draftSearch, search])

  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadNotifications() {
      try {
        const params = { page, size }
        if (readFilter === 'UNREAD') params.read = false
        if (readFilter === 'READ') params.read = true
        if (eventType) params.eventType = eventType
        if (search) params.search = search

        const [listRes, sumRes] = await Promise.all([
          api.get('/notifications/agent', { params }),
          api.get('/notifications/agent/unread-count'),
        ])
        if (cancelled || seq !== reqSeqRef.current) return

        if (listRes?.data && Array.isArray(listRes.data.content)) {
          setPageData(listRes.data)
          setError('')
        } else {
          setError('Unable to parse notifications response.')
        }

        if (sumRes?.data && typeof sumRes.data.unreadCount === 'number') {
          setSummary(sumRes.data)
          onUnreadCountChange?.(sumRes.data.unreadCount)
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load your notifications'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadNotifications()
    return () => {
      cancelled = true
    }
  }, [readFilter, eventType, search, page, size, localTick, refreshVersion, onUnreadCountChange])

  const triggerRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setLocalTick((t) => t + 1)
  }, [])

  function handleClearFilters() {
    setReadFilter('ALL')
    setEventType('')
    setDraftSearch('')
    setSearch('')
    setPage(0)
    setLoading(true)
  }

  async function handleMarkRead(notification) {
    const id = notification?.notificationId
    if (!id || notification.read || busyIds.has(id)) return

    setBusyIds((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
    try {
      const { data } = await api.patch(`/notifications/agent/${id}/read`)
      setPageData((prev) => {
        const updated = (prev.content || []).map((item) =>
          item.notificationId === id ? { ...item, ...data, read: true } : item
        )
        const filtered = readFilter === 'UNREAD' ? updated.filter((item) => !item.read) : updated
        return {
          ...prev,
          content: filtered,
          totalElements:
            readFilter === 'UNREAD' ? Math.max(0, (prev.totalElements || 1) - 1) : prev.totalElements,
        }
      })
      const nextUnread = Math.max(0, summary.unreadCount - 1)
      setSummary((prev) => ({
        ...prev,
        unreadCount: Math.max(0, prev.unreadCount - 1),
        readCount: prev.readCount + 1,
      }))
      onUnreadCountChange?.(nextUnread)
    } catch (err) {
      showToast(getApiError(err, 'Unable to mark notification as read'), 'error')
    } finally {
      setBusyIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  async function handleMarkAllRead() {
    if (markingAll || summary.unreadCount === 0) return
    setMarkingAll(true)
    try {
      const { data } = await api.patch('/notifications/agent/read-all')
      const nextSummary =
        data && typeof data.unreadCount === 'number'
          ? data
          : { ...summary, unreadCount: 0, readCount: summary.totalCount }
      setSummary(nextSummary)
      onUnreadCountChange?.(nextSummary.unreadCount)
      setPageData((prev) => {
        if (readFilter === 'UNREAD') {
          return { ...prev, content: [], totalElements: 0, totalPages: 0 }
        }
        return {
          ...prev,
          content: (prev.content || []).map((item) => ({ ...item, read: true })),
        }
      })
      showToast('All notifications marked as read.', 'success')
    } catch (err) {
      showToast(getApiError(err, 'Unable to mark all notifications as read'), 'error')
    } finally {
      setMarkingAll(false)
    }
  }

  const items = pageData.content || []
  const totalPages = Math.max(1, pageData.totalPages || 0)
  const hasFilters = readFilter !== 'ALL' || Boolean(eventType) || Boolean(search)

  return (
    <div className="anotif-root">
      <header className="anotif-header">
        <div className="anotif-header-copy">
          <h1 className="anotif-title">Notifications</h1>
          <p className="anotif-subtitle">
            Updates for tickets assigned to your account
            {` · ${summary.unreadCount} unread of ${summary.totalCount} total`}.
          </p>
        </div>

        <div className="anotif-header-actions">
          <Button
            variant="primary"
            size="sm"
            loading={markingAll}
            disabled={markingAll || summary.unreadCount === 0}
            onClick={handleMarkAllRead}
          >
            <IconCheck size={14} />
            Mark all as read
          </Button>
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      <Card>
        <div className="anotif-toolbar">
          <div className="anotif-tabs" role="tablist" aria-label="Filter notifications by read status">
            {STATUS_TABS.map((tab) => {
              const active = readFilter === tab.key
              const count =
                tab.key === 'ALL'
                  ? summary.totalCount
                  : tab.key === 'UNREAD'
                    ? summary.unreadCount
                    : summary.readCount
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`anotif-tab ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    if (tab.key === readFilter) return
                    setLoading(true)
                    setReadFilter(tab.key)
                    setPage(0)
                  }}
                >
                  {tab.label}
                  <span className="anotif-tab-count">{count}</span>
                </button>
              )
            })}
          </div>

          <div className="anotif-controls">
            <div className="anotif-search-wrap">
              <SearchInput
                aria-label="Search notifications"
                placeholder="Search title or message..."
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
              />
              {draftSearch && (
                <button
                  type="button"
                  className="anotif-search-clear"
                  aria-label="Clear search"
                  onClick={() => setDraftSearch('')}
                >
                  <IconClose size={13} />
                </button>
              )}
            </div>

            <Select
              size="sm"
              className="anotif-event-select"
              aria-label="Filter by event type"
              value={eventType}
              onChange={(e) => {
                setLoading(true)
                setEventType(e.target.value)
                setPage(0)
              }}
            >
              {EVENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value || 'ALL'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            {hasFilters && (
              <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            )}
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="anotif-state-pad">
            <LoadingState label="Loading your notifications..." rows={5} />
          </div>
        ) : error && items.length === 0 ? (
          <div className="anotif-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : items.length === 0 ? (
          <div className="anotif-state-pad">
            <EmptyState
              icon={<IconBell size={18} />}
              title={
                readFilter === 'UNREAD'
                  ? "You're all caught up"
                  : hasFilters
                    ? 'No matching notifications'
                    : 'No notifications yet'
              }
              description={
                readFilter === 'UNREAD'
                  ? 'You have no unread notifications right now.'
                  : hasFilters
                    ? 'Try adjusting or clearing your search and filters.'
                    : 'Assignments, customer replies, priority updates, and status changes will appear here.'
              }
            />
          </div>
        ) : (
          <>
            <ul className="anotif-list" aria-label="Agent notifications list">
              {items.map((item) => {
                const meta = getEventMeta(item.eventType)
                const isUnread = !item.read
                const isBusy = busyIds.has(item.notificationId)
                return (
                  <li
                    key={item.notificationId}
                    className={`anotif-item ${isUnread ? 'is-unread' : 'is-read'}`}
                  >
                    <span className={`anotif-icon is-${meta.tone}`} aria-hidden="true">
                      {meta.icon}
                    </span>

                    <div className="anotif-body">
                      <div className="anotif-body-top">
                        <div className="anotif-title-row">
                          {isUnread && (
                            <span className="anotif-unread-dot" aria-label="Unread notification" />
                          )}
                          <h2 className="anotif-item-title">{item.title}</h2>
                        </div>
                        <div className="anotif-badges">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <Badge tone={isUnread ? 'brand' : 'neutral'}>
                            {isUnread ? 'Unread' : 'Read'}
                          </Badge>
                        </div>
                      </div>

                      <p className="anotif-message">{item.message}</p>

                      <div className="anotif-meta-row">
                        <span className="anotif-time" title={formatFullDateTime(item.createdAt)}>
                          <IconClock size={12} aria-hidden="true" />
                          {item.createdAt ? formatRelativeTime(item.createdAt) : '—'}
                          {' · '}
                          {formatFullDateTime(item.createdAt)}
                        </span>

                        <div className="anotif-item-actions">
                          {item.ticketId && (
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={() => onOpenTicket?.(item.ticketId)}
                            >
                              Ticket #{item.ticketId}
                              <IconArrowRight size={13} />
                            </Button>
                          )}
                          {isUnread && (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={isBusy}
                              disabled={isBusy}
                              onClick={() => handleMarkRead(item)}
                            >
                              <IconCheck size={13} />
                              Mark as read
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>

            <div className="anotif-pagination">
              <div className="anotif-page-info">
                <span>
                  Page <strong>{pageData.page + 1}</strong> of <strong>{totalPages}</strong> ·{' '}
                  {pageData.totalElements} notification{pageData.totalElements === 1 ? '' : 's'}
                </span>
                <label className="anotif-size-picker">
                  <span>Rows</span>
                  <Select
                    size="sm"
                    aria-label="Rows per page"
                    value={size}
                    onChange={(e) => {
                      setLoading(true)
                      setSize(Number(e.target.value))
                      setPage(0)
                    }}
                  >
                    {PAGE_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>

              <div className="anotif-page-btns">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page <= 0}
                  onClick={() => {
                    setLoading(true)
                    setPage(0)
                  }}
                >
                  First
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page <= 0}
                  onClick={() => {
                    setLoading(true)
                    setPage((p) => Math.max(0, p - 1))
                  }}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page + 1 >= pageData.totalPages}
                  onClick={() => {
                    setLoading(true)
                    setPage((p) => p + 1)
                  }}
                >
                  Next
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page + 1 >= pageData.totalPages}
                  onClick={() => {
                    setLoading(true)
                    setPage(Math.max(0, (pageData.totalPages || 1) - 1))
                  }}
                >
                  Last
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}
