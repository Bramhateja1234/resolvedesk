import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { formatRelativeTime } from '../../utils/notifications'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { SearchInput, Select } from '../ui/FormControls'
import {
  IconBell,
  IconCheck,
  IconClock,
  IconMail,
  IconRefresh,
  IconServer,
} from '../ui/Icons'
import { PaginationControls, Table } from '../ui/Navigation'
import { ConfirmDialog, Modal } from '../ui/Overlay'
import { Avatar, Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const EVENT_TYPE_OPTIONS = [
  { value: 'TICKET_CREATED', label: 'Ticket Created' },
  { value: 'TICKET_ASSIGNED', label: 'Ticket Assigned' },
  { value: 'AGENT_REPLIED', label: 'Agent Replied' },
  { value: 'STATUS_CHANGED', label: 'Status Changed' },
  { value: 'TICKET_RESOLVED', label: 'Ticket Resolved' },
  { value: 'TICKET_CLOSED', label: 'Ticket Closed' },
  { value: 'TICKET_REOPENED', label: 'Ticket Reopened' },
  { value: 'FEEDBACK_SUBMITTED', label: 'Feedback Submitted' },
]

const ROLE_OPTIONS = ['CUSTOMER', 'AGENT', 'ADMIN']

function formatEventType(type) {
  const found = EVENT_TYPE_OPTIONS.find((opt) => opt.value === type)
  if (found) return found.label
  return String(type || 'Unknown')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function getEventTone(type) {
  switch (type) {
    case 'TICKET_RESOLVED':
    case 'FEEDBACK_SUBMITTED':
      return 'success'
    case 'TICKET_ASSIGNED':
    case 'TICKET_CREATED':
      return 'brand'
    case 'TICKET_REOPENED':
    case 'STATUS_CHANGED':
      return 'warning'
    case 'AGENT_REPLIED':
      return 'info'
    default:
      return 'neutral'
  }
}

function getRoleTone(role) {
  switch (String(role || '').toUpperCase()) {
    case 'ADMIN':
      return 'brand'
    case 'AGENT':
      return 'info'
    default:
      return 'neutral'
  }
}

function validateDateRange(fromDate, toDate) {
  if (!fromDate || !toDate) return ''
  if (fromDate > toDate) return 'Start date must be on or before end date.'
  const startMs = new Date(`${fromDate}T00:00:00`).getTime()
  const endMs = new Date(`${toDate}T00:00:00`).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 'Enter valid calendar dates.'
  if (Math.floor((endMs - startMs) / 86400000) + 1 > 366) {
    return 'Date range cannot exceed 366 days.'
  }
  return ''
}

function formatDateTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

function truncateText(value, maxLen = 88) {
  const str = String(value || '')
  return str.length <= maxLen ? str : `${str.slice(0, maxLen - 3)}...`
}

export function AdminNotificationsPage({ onSelectTicket }) {
  const { showToast } = useToast()

  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(false)

  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({
    search: '',
    read: '',
    eventType: '',
    recipientRole: '',
    fromDate: '',
    toDate: '',
    sortDir: 'desc',
    page: 0,
    size: 12,
  })
  const dateError = useMemo(
    () => validateDateRange(filters.fromDate, filters.toDate),
    [filters.fromDate, filters.toDate]
  )

  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: 12,
    totalPages: 0,
    totalElements: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionBusyId, setActionBusyId] = useState(null)
  const [markingAll, setMarkingAll] = useState(false)
  const [selectedNotification, setSelectedNotification] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const reqSeqRef = useRef(0)

  // Debounce search input
  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setFilters((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 240)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters.search])

  // Load summary cards
  useEffect(() => {
    let cancelled = false
    async function loadSummary() {
      try {
        const { data } = await api.get('/notifications/admin/summary')
        if (!cancelled) {
          if (data && typeof data.totalNotifications === 'number') {
            setSummary(data)
            setSummaryError(false)
          } else {
            setSummary(null)
            setSummaryError(true)
          }
        }
      } catch {
        if (!cancelled) {
          setSummary(null)
          setSummaryError(true)
        }
      }
    }
    loadSummary()
    return () => {
      cancelled = true
    }
  }, [refreshTick])

  // Load paginated notification records
  useEffect(() => {
    if (dateError) return undefined
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadPage() {
      try {
        const params = {
          page: filters.page,
          size: filters.size,
          sortDir: filters.sortDir,
        }
        if (filters.search) params.search = filters.search
        if (filters.read !== '') params.read = filters.read === 'true'
        if (filters.eventType) params.eventType = filters.eventType
        if (filters.recipientRole) params.recipientRole = filters.recipientRole
        if (filters.fromDate) params.fromDate = filters.fromDate
        if (filters.toDate) params.toDate = filters.toDate

        const { data } = await api.get('/notifications/admin/paged', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
          setError('')
        } else {
          setPageData({ content: [], page: 0, size: filters.size, totalPages: 0, totalElements: 0 })
          setError('Unable to parse notifications response from server.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load notifications'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadPage()
    return () => {
      cancelled = true
    }
  }, [filters, dateError, refreshTick])

  const triggerRefresh = useCallback(() => {
    if (!dateError) {
      setLoading(true)
      setError('')
    }
    setRefreshTick((t) => t + 1)
  }, [dateError])

  function updateFilter(patch) {
    const nextFrom = 'fromDate' in patch ? patch.fromDate : filters.fromDate
    const nextTo = 'toDate' in patch ? patch.toDate : filters.toDate
    if (!validateDateRange(nextFrom, nextTo)) {
      setLoading(true)
      setError('')
    }
    setFilters((prev) => ({ ...prev, ...patch, page: 0 }))
  }

  function clearFilters() {
    setSearchInput('')
    setLoading(true)
    setError('')
    setFilters({
      search: '',
      read: '',
      eventType: '',
      recipientRole: '',
      fromDate: '',
      toDate: '',
      sortDir: 'desc',
      page: 0,
      size: filters.size,
    })
  }

  async function handleMarkAsRead(item) {
    if (!item?.ownedByCurrentUser || item.read || actionBusyId !== null) return
    setActionBusyId(item.notificationId)
    try {
      await api.patch(`/notifications/${item.notificationId}/read`)
      showToast('Notification marked as read.')
      if (selectedNotification?.notificationId === item.notificationId) {
        setSelectedNotification((prev) =>
          prev ? { ...prev, read: true, readAt: new Date().toISOString() } : prev
        )
      }
      triggerRefresh()
    } catch (err) {
      showToast(getApiError(err, 'Unable to mark notification as read'), 'error')
    } finally {
      setActionBusyId(null)
    }
  }

  async function handleMarkAllMineRead() {
    if (markingAll || !summary?.myUnreadNotifications) return
    setMarkingAll(true)
    try {
      await api.patch('/notifications/read-all')
      showToast('Your unread administrator notifications were marked as read.')
      triggerRefresh()
    } catch (err) {
      showToast(getApiError(err, 'Unable to mark administrator notifications as read'), 'error')
    } finally {
      setMarkingAll(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget?.ownedByCurrentUser || actionBusyId !== null) return
    const targetId = deleteTarget.notificationId
    setActionBusyId(targetId)
    try {
      await api.delete(`/notifications/${targetId}`)
      showToast('Notification deleted.')
      if (selectedNotification?.notificationId === targetId) {
        setSelectedNotification(null)
      }
      setDeleteTarget(null)
      triggerRefresh()
    } catch (err) {
      showToast(getApiError(err, 'Unable to delete notification'), 'error')
    } finally {
      setActionBusyId(null)
    }
  }

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      filters.read !== '' ||
      filters.eventType ||
      filters.recipientRole ||
      filters.fromDate ||
      filters.toDate ||
      filters.sortDir !== 'desc'
  )

  const kpiCards = [
    {
      key: 'total',
      label: 'Total Notifications',
      tone: 'blue',
      icon: <IconBell size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.totalNotifications) : '…',
      isText: summaryError,
      sub: 'All persisted ticket lifecycle notifications',
    },
    {
      key: 'unread',
      label: 'Unread Notifications',
      tone: 'amber',
      icon: <IconClock size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.unreadNotifications) : '…',
      isText: summaryError,
      sub: 'Across all user accounts',
    },
    {
      key: 'read',
      label: 'Read Notifications',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.readNotifications) : '…',
      isText: summaryError,
      sub: 'Acknowledged by recipients',
    },
    {
      key: 'system',
      label: 'System Notifications',
      tone: 'slate',
      icon: <IconServer size={16} />,
      value:
        summaryError || !summary?.systemNotificationsSupported || summary?.systemNotifications == null
          ? 'Unavailable'
          : String(summary.systemNotifications),
      isText:
        summaryError || !summary?.systemNotificationsSupported || summary?.systemNotifications == null,
      sub: 'No system-alert event type in current schema',
    },
  ]

  const rows = pageData.content || []

  return (
    <div className="anot-root">
      <div className="anot-header">
        <div className="anot-header-copy">
          <h1 className="anot-title">Notifications Management</h1>
          <p className="anot-subtitle">
            Monitor platform notification records and manage your administrator notifications.
          </p>
        </div>

        <div className="anot-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={markingAll}
            disabled={!summary?.myUnreadNotifications || markingAll}
            onClick={handleMarkAllMineRead}
          >
            <IconCheck size={14} />
            Mark My Unread Read
            {summary?.myUnreadNotifications ? ` (${summary.myUnreadNotifications})` : ''}
          </Button>
        </div>
      </div>

      <div className="anot-kpi-grid">
        {kpiCards.map((card) => (
          <div key={card.key} className={`anot-kpi-card is-${card.tone}`}>
            <div className="anot-kpi-top">
              <span className="anot-kpi-label">{card.label}</span>
              <span className={`anot-kpi-icon is-${card.tone}`}>{card.icon}</span>
            </div>
            <div className={`anot-kpi-value ${card.isText ? 'is-text' : ''}`}>{card.value}</div>
            <span className="anot-kpi-sub">{card.sub}</span>
          </div>
        ))}
      </div>

      {dateError && <Alert variant="warning">{dateError}</Alert>}

      <Card>
        <div className="anot-filter-bar" role="group" aria-label="Notification filters">
          <div className="anot-search">
            <SearchInput
              placeholder="Search title or message..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <Select
            size="sm"
            className="anot-select"
            aria-label="Filter by read status"
            value={filters.read}
            onChange={(e) => updateFilter({ read: e.target.value })}
          >
            <option value="">All statuses</option>
            <option value="false">Unread</option>
            <option value="true">Read</option>
          </Select>

          <Select
            size="sm"
            className="anot-select"
            aria-label="Filter by notification type"
            value={filters.eventType}
            onChange={(e) => updateFilter({ eventType: e.target.value })}
          >
            <option value="">All types</option>
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            size="sm"
            className="anot-select"
            aria-label="Filter by recipient role"
            value={filters.recipientRole}
            onChange={(e) => updateFilter({ recipientRole: e.target.value })}
          >
            <option value="">All roles</option>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </Select>

          <input
            type="date"
            aria-label="From date"
            className="ui-control ui-control--sm anot-date"
            value={filters.fromDate}
            max={filters.toDate || undefined}
            onChange={(e) => updateFilter({ fromDate: e.target.value })}
          />

          <input
            type="date"
            aria-label="To date"
            className="ui-control ui-control--sm anot-date"
            value={filters.toDate}
            min={filters.fromDate || undefined}
            onChange={(e) => updateFilter({ toDate: e.target.value })}
          />

          <Select
            size="sm"
            className="anot-select"
            aria-label="Sort by creation date"
            value={filters.sortDir}
            onChange={(e) => updateFilter({ sortDir: e.target.value })}
          >
            <option value="desc">Newest first</option>
            <option value="asc">Oldest first</option>
          </Select>

          {hasActiveFilters && (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </div>

        {loading && rows.length === 0 ? (
          <div className="anot-state-pad">
            <LoadingState label="Loading notifications..." rows={5} />
          </div>
        ) : error && rows.length === 0 ? (
          <div className="anot-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="anot-state-pad">
            <EmptyState
              icon={<IconBell size={18} />}
              title={hasActiveFilters ? 'No matching notifications' : 'No notifications recorded'}
              description={
                hasActiveFilters
                  ? 'Try clearing or broadening your search and filter criteria.'
                  : 'Ticket lifecycle notifications will appear here once events are triggered.'
              }
            />
          </div>
        ) : (
          <>
            <div className="anot-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>Notification</th>
                    <th>Recipient</th>
                    <th>Role</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((item) => (
                    <tr key={item.notificationId} className={!item.read ? 'anot-row-unread' : ''}>
                      <td>
                        <div className="anot-title-cell">
                          <button
                            type="button"
                            className="anot-title-btn"
                            onClick={() => setSelectedNotification(item)}
                          >
                            {item.title}
                          </button>
                          <span className="anot-msg-preview">{truncateText(item.message)}</span>
                        </div>
                      </td>
                      <td>
                        <div className="anot-recipient-cell">
                          <Avatar name={item.recipientName} size="sm" />
                          <span>{item.recipientName}</span>
                        </div>
                      </td>
                      <td>
                        <Badge tone={getRoleTone(item.recipientRole)}>{item.recipientRole}</Badge>
                      </td>
                      <td>
                        <Badge tone={getEventTone(item.eventType)}>
                          {formatEventType(item.eventType)}
                        </Badge>
                      </td>
                      <td>
                        <Badge tone={item.read ? 'success' : 'warning'} dot>
                          {item.read ? 'Read' : 'Unread'}
                        </Badge>
                      </td>
                      <td className="anot-date-cell" title={formatDateTime(item.createdAt)}>
                        {formatRelativeTime(item.createdAt)}
                      </td>
                      <td>
                        <div className="anot-actions-cell">
                          <Button
                            variant="soft"
                            size="sm"
                            onClick={() => setSelectedNotification(item)}
                          >
                            Details
                          </Button>
                          {item.ownedByCurrentUser ? (
                            <>
                              {!item.read && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  loading={actionBusyId === item.notificationId}
                                  disabled={actionBusyId !== null}
                                  onClick={() => handleMarkAsRead(item)}
                                >
                                  Mark Read
                                </Button>
                              )}
                              <Button
                                variant="link-danger"
                                size="sm"
                                disabled={actionBusyId !== null}
                                onClick={() => setDeleteTarget(item)}
                              >
                                Delete
                              </Button>
                            </>
                          ) : (
                            <span className="anot-readonly-tag">Read-only</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <div className="anot-mobile-list">
              {rows.map((item) => (
                <div
                  key={`m-${item.notificationId}`}
                  className={`anot-mobile-card ${!item.read ? 'is-unread' : ''}`}
                >
                  <div className="anot-mobile-top">
                    <button
                      type="button"
                      className="anot-title-btn"
                      onClick={() => setSelectedNotification(item)}
                    >
                      {item.title}
                    </button>
                    <Badge tone={item.read ? 'success' : 'warning'} dot>
                      {item.read ? 'Read' : 'Unread'}
                    </Badge>
                  </div>
                  <p className="anot-mobile-msg">{item.message}</p>
                  <div className="anot-mobile-meta">
                    <span>{item.recipientName}</span>
                    <Badge tone={getRoleTone(item.recipientRole)}>{item.recipientRole}</Badge>
                    <Badge tone={getEventTone(item.eventType)}>
                      {formatEventType(item.eventType)}
                    </Badge>
                    <span>{formatRelativeTime(item.createdAt)}</span>
                  </div>
                  <div className="anot-mobile-actions">
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => setSelectedNotification(item)}
                    >
                      Details
                    </Button>
                    {item.ownedByCurrentUser ? (
                      <>
                        {!item.read && (
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={actionBusyId === item.notificationId}
                            disabled={actionBusyId !== null}
                            onClick={() => handleMarkAsRead(item)}
                          >
                            Mark Read
                          </Button>
                        )}
                        <Button
                          variant="link-danger"
                          size="sm"
                          disabled={actionBusyId !== null}
                          onClick={() => setDeleteTarget(item)}
                        >
                          Delete
                        </Button>
                      </>
                    ) : (
                      <span className="anot-readonly-tag">Read-only (other user)</span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <PaginationControls
              page={pageData.page}
              totalPages={pageData.totalPages}
              totalElements={pageData.totalElements}
              onPageChange={(nextPage) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, page: nextPage }))
              }}
            />
          </>
        )}
      </Card>

      <div className="anot-policy-note">
        <IconMail size={15} />
        <span>
          <strong>Supported Actions Policy:</strong> Recipient email addresses and phone numbers are never exposed in this view. Administrators can inspect platform notification records read-only and may mark read or delete only notifications addressed to their own account. Mark-as-unread and broadcast/system alerts are not supported by the current notification service.
        </span>
      </div>

      <Modal
        open={Boolean(selectedNotification)}
        size="md"
        title={selectedNotification?.title || 'Notification Details'}
        subtitle={
          selectedNotification
            ? `Record #${selectedNotification.notificationId} • ${formatEventType(selectedNotification.eventType)}`
            : ''
        }
        titleId="admin-notif-detail-title"
        onClose={() => setSelectedNotification(null)}
      >
        {selectedNotification && (
          <div className="anot-detail-body">
            <div className="anot-detail-badges">
              <Badge tone={getEventTone(selectedNotification.eventType)}>
                {formatEventType(selectedNotification.eventType)}
              </Badge>
              <Badge tone={getRoleTone(selectedNotification.recipientRole)}>
                {selectedNotification.recipientRole}
              </Badge>
              <Badge tone={selectedNotification.read ? 'success' : 'warning'} dot>
                {selectedNotification.read ? 'Read' : 'Unread'}
              </Badge>
              {!selectedNotification.ownedByCurrentUser && (
                <Badge tone="neutral">Other user (read-only)</Badge>
              )}
            </div>

            <div className="anot-detail-msg">{selectedNotification.message}</div>

            <dl className="anot-detail-dl">
              <div>
                <dt>Recipient</dt>
                <dd>{selectedNotification.recipientName}</dd>
              </div>
              <div>
                <dt>Recipient Role</dt>
                <dd>{selectedNotification.recipientRole}</dd>
              </div>
              <div>
                <dt>Created At</dt>
                <dd>{formatDateTime(selectedNotification.createdAt)}</dd>
              </div>
              <div>
                <dt>Read At</dt>
                <dd>{selectedNotification.readAt ? formatDateTime(selectedNotification.readAt) : 'Not read yet'}</dd>
              </div>
              <div>
                <dt>Ticket Reference</dt>
                <dd>
                  {selectedNotification.ticketId ? (
                    <span>
                      #{selectedNotification.ticketId}
                      {selectedNotification.ticketSubject
                        ? ` — ${selectedNotification.ticketSubject}`
                        : ''}
                    </span>
                  ) : (
                    'None'
                  )}
                </dd>
              </div>
            </dl>

            <div className="anot-detail-footer">
              {selectedNotification.ticketId && onSelectTicket && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const tid = selectedNotification.ticketId
                    setSelectedNotification(null)
                    onSelectTicket(tid)
                  }}
                >
                  Open Ticket #{selectedNotification.ticketId}
                </Button>
              )}
              {selectedNotification.ownedByCurrentUser && !selectedNotification.read && (
                <Button
                  variant="primary"
                  size="sm"
                  loading={actionBusyId === selectedNotification.notificationId}
                  onClick={() => handleMarkAsRead(selectedNotification)}
                >
                  Mark Read
                </Button>
              )}
              {selectedNotification.ownedByCurrentUser && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteTarget(selectedNotification)}
                >
                  Delete
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => setSelectedNotification(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Notification"
        message={`Permanently delete your notification "${deleteTarget?.title || ''}"? This action cannot be undone.`}
        confirmLabel="Delete Notification"
        danger
        busy={actionBusyId !== null}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
