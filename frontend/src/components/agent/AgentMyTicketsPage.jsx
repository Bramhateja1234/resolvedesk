import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import {
  Alert,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
} from '../ui/Feedback'
import { Input, SearchInput, Select } from '../ui/FormControls'
import {
  IconActivity,
  IconAlert,
  IconCheck,
  IconClose,
  IconRefresh,
  IconTicket,
} from '../ui/Icons'
import { Table } from '../ui/Navigation'
import { Card } from '../ui/Surface'

const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'URGENT']
const PAGE_SIZES = [10, 20, 50]

function formatShortDate(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime())
    ? String(value)
    : dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatFullDateTime(value) {
  if (!value) return ''
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

export function AgentMyTicketsPage({
  categories = [],
  refreshVersion = 0,
  onViewTicket,
  variant = 'my',
  initialCustomerId = null,
  initialCustomerName = '',
  onClearCustomerFilter,
}) {
  const isAssignedView = variant === 'assigned'
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState(false)

  const [draftSearch, setDraftSearch] = useState('')
  const [draftStatus, setDraftStatus] = useState('')
  const [draftPriority, setDraftPriority] = useState('')
  const [draftCategoryId, setDraftCategoryId] = useState('')
  const [draftFromDate, setDraftFromDate] = useState('')
  const [draftToDate, setDraftToDate] = useState('')

  const [applied, setApplied] = useState({
    search: '',
    status: '',
    priority: '',
    categoryId: '',
    customerId: initialCustomerId ? String(initialCustomerId) : '',
    customerName: initialCustomerName || '',
    fromDate: '',
    toDate: '',
    sortBy: 'updatedAt',
    sortDirection: 'desc',
    page: 0,
    size: 10,
  })

  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: 10,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterError, setFilterError] = useState('')
  const [localTick, setLocalTick] = useState(0)
  const reqSeqRef = useRef(0)

  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1024px)').matches
      : false
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia('(max-width: 1024px)')
    const onChange = (event) => setIsCompact(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Debounced server-side search
  useEffect(() => {
    const trimmed = draftSearch.trim()
    if (trimmed === applied.search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setApplied((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [draftSearch, applied.search])

  // Load agent-scoped summary counts from existing GET /api/dashboard/statistics
  useEffect(() => {
    let cancelled = false
    async function loadStats() {
      try {
        const { data } = await api.get('/dashboard/statistics')
        if (cancelled) return
        if (data && typeof data === 'object' && typeof data.totalTickets === 'number') {
          setStats(data)
          setStatsError(false)
        } else {
          setStats(null)
          setStatsError(true)
        }
      } catch {
        if (!cancelled) {
          setStats(null)
          setStatsError(true)
        }
      }
    }
    loadStats()
    return () => {
      cancelled = true
    }
  }, [localTick, refreshVersion])

  // Load paginated tickets from GET /api/tickets/agent/my-tickets
  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadTickets() {
      try {
        const params = {
          page: applied.page,
          size: applied.size,
          sortBy: applied.sortBy,
          sortDirection: applied.sortDirection,
        }
        if (applied.search) params.search = applied.search
        if (applied.status) params.status = applied.status
        if (applied.priority) params.priority = applied.priority
        if (applied.categoryId) params.categoryId = Number(applied.categoryId)
        if (applied.customerId) params.customerId = Number(applied.customerId)
        if (applied.fromDate) params.fromDate = applied.fromDate
        if (applied.toDate) params.toDate = applied.toDate

        const { data } = await api.get('/tickets/agent/my-tickets', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
          setError('')
        } else {
          setPageData({ content: [], page: 0, size: applied.size, totalElements: 0, totalPages: 0, first: true, last: true })
          setError('Unable to parse ticket list response.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load your assigned tickets'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadTickets()
    return () => {
      cancelled = true
    }
  }, [applied, localTick, refreshVersion])

  const triggerRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setLocalTick((t) => t + 1)
  }, [])

  function handleSummaryCardClick(statusValue) {
    setFilterError('')
    setDraftStatus(statusValue)
    setLoading(true)
    setApplied((prev) => ({ ...prev, status: statusValue, page: 0 }))
  }

  function handleApplyFilters(event) {
    event?.preventDefault()
    if (draftFromDate && draftToDate && draftFromDate > draftToDate) {
      setFilterError('From date must be on or before To date.')
      return
    }
    setFilterError('')
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      search: draftSearch.trim(),
      status: draftStatus,
      priority: draftPriority,
      categoryId: draftCategoryId,
      fromDate: draftFromDate,
      toDate: draftToDate,
      page: 0,
    }))
  }

  function handleClearFilters() {
    setDraftSearch('')
    setDraftStatus('')
    setDraftPriority('')
    setDraftCategoryId('')
    setDraftFromDate('')
    setDraftToDate('')
    setFilterError('')
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      search: '',
      status: '',
      priority: '',
      categoryId: '',
      customerId: '',
      customerName: '',
      fromDate: '',
      toDate: '',
      page: 0,
    }))
    onClearCustomerFilter?.()
  }

  function handleToggleSort(field) {
    setLoading(true)
    setApplied((prev) => {
      const nextDir =
        prev.sortBy === field && prev.sortDirection === 'desc' ? 'asc' : 'desc'
      return { ...prev, sortBy: field, sortDirection: nextDir, page: 0 }
    })
  }

  function renderSortIndicator(field) {
    if (applied.sortBy !== field) return <span className="amt-sort-mark" aria-hidden="true">↕</span>
    return (
      <span className="amt-sort-mark is-active" aria-hidden="true">
        {applied.sortDirection === 'asc' ? '↑' : '↓'}
      </span>
    )
  }

  const activeCategoryName = useMemo(() => {
    if (!applied.categoryId) return ''
    const match = categories.find((c) => String(c.categoryId) === String(applied.categoryId))
    return match?.categoryName || `Category #${applied.categoryId}`
  }, [applied.categoryId, categories])

  const activeChips = useMemo(() => {
    const chips = []
    if (applied.search) chips.push(`Search: "${applied.search}"`)
    if (applied.status) chips.push(`Status: ${applied.status}`)
    if (applied.priority) chips.push(`Priority: ${applied.priority}`)
    if (activeCategoryName) chips.push(`Category: ${activeCategoryName}`)
    if (applied.customerId) {
      chips.push(
        applied.customerName
          ? `Customer: ${applied.customerName} (#${applied.customerId})`
          : `Customer: #${applied.customerId}`
      )
    }
    if (applied.fromDate) chips.push(`From: ${applied.fromDate}`)
    if (applied.toDate) chips.push(`To: ${applied.toDate}`)
    return chips
  }, [applied, activeCategoryName])

  const summaryCards = [
    {
      key: 'all',
      statusValue: '',
      label: isAssignedView ? 'Total Assigned' : 'All My Tickets',
      tone: 'blue',
      icon: <IconTicket size={16} />,
      value: statsError ? 'Unavailable' : stats ? String(stats.totalTickets ?? 0) : '…',
      sub: 'Total assigned to you',
    },
    {
      key: 'open',
      statusValue: 'OPEN',
      label: 'Open',
      tone: 'sky',
      icon: <IconAlert size={16} />,
      value: statsError ? 'Unavailable' : stats ? String(stats.openTickets ?? 0) : '…',
      sub: 'Awaiting initial progress',
    },
    {
      key: 'in-progress',
      statusValue: 'IN_PROGRESS',
      label: 'In Progress',
      tone: 'amber',
      icon: <IconActivity size={16} />,
      value: statsError ? 'Unavailable' : stats ? String(stats.inProgressTickets ?? 0) : '…',
      sub: 'Currently being worked',
    },
    {
      key: 'resolved',
      statusValue: 'RESOLVED',
      label: 'Resolved',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: statsError ? 'Unavailable' : stats ? String(stats.resolvedTickets ?? 0) : '…',
      sub: 'Marked resolved',
    },
    ...(isAssignedView
      ? [
          {
            key: 'closed',
            statusValue: 'CLOSED',
            label: 'Closed',
            tone: 'slate',
            icon: <IconCheck size={16} />,
            value: statsError ? 'Unavailable' : stats ? String(stats.closedTickets ?? 0) : '…',
            sub: 'Assigned & closed',
          },
        ]
      : []),
  ]

  const rows = pageData.content || []
  const totalPages = Math.max(1, pageData.totalPages || 0)

  const sortHeader = (field, label) => (
    <button
      type="button"
      className={`amt-sort-btn ${applied.sortBy === field ? 'is-active' : ''}`}
      onClick={() => handleToggleSort(field)}
      aria-label={`Sort by ${label}`}
    >
      <span>{label}</span>
      {renderSortIndicator(field)}
    </button>
  )

  return (
    <div className="amt-root">
      <header className="amt-header">
        <div className="amt-header-copy">
          <h1 className="amt-title">{isAssignedView ? 'Assigned Tickets' : 'My Tickets'}</h1>
          <p className="amt-subtitle">
            {isAssignedView
              ? 'Tickets currently assigned to your signed-in agent account'
              : 'Manage and track the support tickets assigned to you'}
            {typeof stats?.totalTickets === 'number' ? ` · ${stats.totalTickets} total assigned` : ''}.
          </p>
        </div>

        <div className="amt-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      <section
        className={`amt-summary-grid ${isAssignedView ? 'amt-summary-grid--5' : ''}`}
        aria-label={isAssignedView ? 'Assigned ticket summary' : 'Ticket summary filters'}
      >
        {summaryCards.map((card) => {
          const isSelected = applied.status === card.statusValue
          return (
            <button
              key={card.key}
              type="button"
              aria-pressed={isSelected}
              className={`amt-summary-card is-${card.tone} ${isSelected ? 'is-selected' : ''}`}
              onClick={() => handleSummaryCardClick(card.statusValue)}
            >
              <div className="amt-summary-top">
                <span className="amt-summary-label">{card.label}</span>
                <span className={`amt-summary-icon is-${card.tone}`}>{card.icon}</span>
              </div>
              <div className={`amt-summary-value ${statsError ? 'is-muted' : ''}`}>
                {card.value}
              </div>
              <span className="amt-summary-sub">{card.sub}</span>
            </button>
          )
        })}
      </section>

      <Card>
        <form className="amt-filter-panel" onSubmit={handleApplyFilters} noValidate>
          {filterError && <Alert variant="error">{filterError}</Alert>}

          <div className="amt-filter-row">
            <div className="amt-search-wrap">
              <SearchInput
                aria-label="Search tickets"
                placeholder="Search ID, subject, description, or customer..."
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
              />
              {draftSearch && (
                <button
                  type="button"
                  className="amt-search-clear"
                  aria-label="Clear search"
                  onClick={() => setDraftSearch('')}
                >
                  <IconClose size={13} />
                </button>
              )}
            </div>

            <Select
              size="sm"
              className="amt-filter-select"
              aria-label="Filter by status"
              value={draftStatus}
              onChange={(e) => setDraftStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>

            <Select
              size="sm"
              className="amt-filter-select"
              aria-label="Filter by priority"
              value={draftPriority}
              onChange={(e) => setDraftPriority(e.target.value)}
            >
              <option value="">All Priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>

            <Select
              size="sm"
              className="amt-filter-select"
              aria-label="Filter by category"
              value={draftCategoryId}
              onChange={(e) => setDraftCategoryId(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.categoryId} value={c.categoryId}>
                  {c.categoryName}
                </option>
              ))}
            </Select>
          </div>

          <div className="amt-filter-row amt-filter-row--secondary">
            <label className="amt-date-field">
              <span>From Date</span>
              <Input
                size="sm"
                type="date"
                aria-label="From Date"
                value={draftFromDate}
                onChange={(e) => setDraftFromDate(e.target.value)}
              />
            </label>

            <label className="amt-date-field">
              <span>To Date</span>
              <Input
                size="sm"
                type="date"
                aria-label="To Date"
                value={draftToDate}
                onChange={(e) => setDraftToDate(e.target.value)}
              />
            </label>

            <div className="amt-filter-actions">
              <Button type="submit" variant="primary" size="sm">
                Apply Filters
              </Button>
              <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="amt-chips" aria-label="Active filters">
              {activeChips.map((chip) => (
                <span key={chip} className="amt-chip">
                  {chip}
                </span>
              ))}
            </div>
          )}
        </form>

        {loading && rows.length === 0 ? (
          <div className="amt-state-pad">
            <LoadingState label="Loading your tickets..." rows={6} />
          </div>
        ) : error && rows.length === 0 ? (
          <div className="amt-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="amt-state-pad">
            <EmptyState
              icon={<IconTicket size={18} />}
              title={activeChips.length > 0 ? 'No matching tickets' : 'No assigned tickets yet'}
              description={
                activeChips.length > 0
                  ? 'Try clearing or broadening your search, date, or filter criteria.'
                  : 'Tickets assigned to your account will appear here.'
              }
            />
          </div>
        ) : (
          <>
            {!isCompact ? (
              <div className="amt-table-wrap">
                <Table>
                  <thead>
                    <tr>
                      <th aria-sort={applied.sortBy === 'ticketId' ? (applied.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        {sortHeader('ticketId', 'Ticket ID')}
                      </th>
                      <th aria-sort={applied.sortBy === 'subject' ? (applied.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        {sortHeader('subject', 'Subject')}
                      </th>
                      <th>Customer</th>
                      <th>Category</th>
                      <th aria-sort={applied.sortBy === 'priority' ? (applied.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        {sortHeader('priority', 'Priority')}
                      </th>
                      <th aria-sort={applied.sortBy === 'status' ? (applied.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        {sortHeader('status', 'Status')}
                      </th>
                      <th aria-sort={applied.sortBy === 'createdAt' ? (applied.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        {sortHeader('createdAt', 'Created Date')}
                      </th>
                      <th aria-sort={applied.sortBy === 'updatedAt' ? (applied.sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        {sortHeader('updatedAt', 'Last Updated')}
                      </th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((ticket) => (
                      <tr key={ticket.ticketId}>
                        <td className="amt-id">
                          <button
                            type="button"
                            className="amt-id-link"
                            aria-label={`Open ticket #${ticket.ticketId}`}
                            onClick={() => onViewTicket?.(ticket.ticketId)}
                          >
                            #{ticket.ticketId}
                          </button>
                        </td>
                        <td className="amt-subject-cell">
                          <button
                            type="button"
                            className="amt-subject-btn"
                            title={ticket.subject}
                            onClick={() => onViewTicket?.(ticket.ticketId)}
                          >
                            {ticket.subject}
                          </button>
                        </td>
                        <td className="amt-nowrap">{ticket.customerName || 'Customer'}</td>
                        <td className="amt-nowrap">{ticket.categoryName || 'Uncategorized'}</td>
                        <td>
                          <PriorityBadge priority={ticket.priority} />
                        </td>
                        <td>
                          <StatusBadge status={ticket.status} />
                        </td>
                        <td className="amt-muted" title={formatFullDateTime(ticket.createdAt)}>
                          {formatShortDate(ticket.createdAt)}
                        </td>
                        <td className="amt-muted" title={formatFullDateTime(ticket.updatedAt)}>
                          {formatShortDate(ticket.updatedAt)}
                        </td>
                        <td>
                          <Button
                            variant="soft"
                            size="sm"
                            onClick={() => onViewTicket?.(ticket.ticketId)}
                          >
                            View Details
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <div className="amt-mobile-list">
                {rows.map((ticket) => (
                  <div key={ticket.ticketId} className="amt-mobile-card">
                    <div className="amt-mobile-top">
                      <button
                        type="button"
                        className="amt-subject-btn"
                        title={ticket.subject}
                        onClick={() => onViewTicket?.(ticket.ticketId)}
                      >
                        #{ticket.ticketId} {ticket.subject}
                      </button>
                      <StatusBadge status={ticket.status} />
                    </div>
                    <div className="amt-mobile-meta">
                      <span>{ticket.customerName || 'Customer'}</span>
                      <span>{ticket.categoryName || 'Uncategorized'}</span>
                      <PriorityBadge priority={ticket.priority} />
                    </div>
                    <div className="amt-mobile-meta">
                      <span>Created {formatShortDate(ticket.createdAt)}</span>
                      <span>Updated {formatShortDate(ticket.updatedAt)}</span>
                    </div>
                    <div>
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={() => onViewTicket?.(ticket.ticketId)}
                      >
                        View Details
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="amt-pagination">
              <div className="amt-page-info">
                <span>
                  Page <strong>{pageData.page + 1}</strong> of <strong>{totalPages}</strong> ·{' '}
                  {pageData.totalElements} record{pageData.totalElements === 1 ? '' : 's'}
                </span>
                <label className="amt-size-picker">
                  <span>Rows</span>
                  <Select
                    size="sm"
                    aria-label="Rows per page"
                    value={applied.size}
                    onChange={(e) => {
                      setLoading(true)
                      setApplied((prev) => ({
                        ...prev,
                        size: Number(e.target.value),
                        page: 0,
                      }))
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

              <div className="amt-page-btns">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page <= 0}
                  onClick={() => {
                    setLoading(true)
                    setApplied((prev) => ({ ...prev, page: 0 }))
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
                    setApplied((prev) => ({ ...prev, page: Math.max(0, prev.page - 1) }))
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
                    setApplied((prev) => ({ ...prev, page: prev.page + 1 }))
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
                    setApplied((prev) => ({
                      ...prev,
                      page: Math.max(0, (pageData.totalPages || 1) - 1),
                    }))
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
