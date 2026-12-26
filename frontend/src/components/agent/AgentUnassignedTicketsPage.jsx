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
  IconAlert,
  IconCheck,
  IconClock,
  IconClose,
  IconInbox,
  IconRefresh,
  IconTicket,
} from '../ui/Icons'
import { Table } from '../ui/Navigation'
import { ConfirmDialog } from '../ui/Overlay'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

// Only statuses eligible for claiming under existing backend business rules (CLOSED is excluded)
const CLAIMABLE_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED']
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'URGENT']
const PAGE_SIZES = [10, 20, 50]

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'priority:desc', label: 'Highest priority' },
  { value: 'priority:asc', label: 'Lowest priority' },
]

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

function formatWaitingDuration(createdAt, nowMs) {
  if (!createdAt) return '—'
  const createdMs = Date.parse(createdAt)
  if (Number.isNaN(createdMs)) return '—'
  const diffMins = Math.max(0, Math.floor((nowMs - createdMs) / 60000))
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m`
  const hours = Math.floor(diffMins / 60)
  if (hours < 24) {
    const mins = diffMins % 60
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  }
  const days = Math.floor(hours / 24)
  const remHours = hours % 24
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`
}

export function AgentUnassignedTicketsPage({ categories = [], onPreviewTicket, onViewTicket, onTicketClaimed }) {
  const { showToast } = useToast()

  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(false)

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
    fromDate: '',
    toDate: '',
    sortBy: 'createdAt',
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
  const [nowMs, setNowMs] = useState(() => Date.now())
  const reqSeqRef = useRef(0)

  const [claimTarget, setClaimTarget] = useState(null)
  const [claiming, setClaiming] = useState(false)
  const claimBusyRef = useRef(false)

  const [banner, setBanner] = useState(null)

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

  // Refresh waiting-duration reference clock every 60 seconds
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60000)
    return () => window.clearInterval(id)
  }, [])

  // Debounced server-side search (300ms)
  useEffect(() => {
    const trimmed = draftSearch.trim()
    if (trimmed === applied.search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setApplied((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [draftSearch, applied.search])

  // Load real DB-backed summary counts
  useEffect(() => {
    let cancelled = false
    async function loadSummary() {
      try {
        const { data } = await api.get('/dashboard/agent/unassigned-summary')
        if (cancelled) return
        if (data && typeof data === 'object' && typeof data.totalUnassigned === 'number') {
          setSummary(data)
          setSummaryError(false)
        } else {
          setSummary(null)
          setSummaryError(true)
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
  }, [localTick])

  // Load paginated unassigned tickets from GET /api/tickets/agent/unassigned
  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadQueue() {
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
        if (applied.fromDate) params.fromDate = applied.fromDate
        if (applied.toDate) params.toDate = applied.toDate

        const { data } = await api.get('/tickets/agent/unassigned', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
          setNowMs(Date.now())
          setError('')
        } else {
          setPageData({
            content: [],
            page: 0,
            size: applied.size,
            totalElements: 0,
            totalPages: 0,
            first: true,
            last: true,
          })
          setError('Unable to parse unassigned tickets response.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load unassigned tickets'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadQueue()
    return () => {
      cancelled = true
    }
  }, [applied, localTick])

  const triggerRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setLocalTick((t) => t + 1)
  }, [])

  function handleSummaryCardClick(cardKey) {
    setFilterError('')
    setLoading(true)
    if (cardKey === 'total') {
      setDraftStatus('')
      setDraftPriority('')
      setApplied((prev) => ({ ...prev, status: '', priority: '', page: 0 }))
    } else if (cardKey === 'high') {
      setDraftStatus('')
      setDraftPriority('HIGH')
      setApplied((prev) => ({ ...prev, status: '', priority: 'HIGH', page: 0 }))
    } else if (cardKey === 'urgent') {
      setDraftStatus('')
      setDraftPriority('CRITICAL,URGENT')
      setApplied((prev) => ({ ...prev, status: '', priority: 'CRITICAL,URGENT', page: 0 }))
    } else if (cardKey === 'awaiting') {
      setDraftStatus('OPEN')
      setDraftPriority('')
      setApplied((prev) => ({ ...prev, status: 'OPEN', priority: '', page: 0 }))
    }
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

  function handleClearAll() {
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
      fromDate: '',
      toDate: '',
      sortBy: 'createdAt',
      sortDirection: 'desc',
      page: 0,
    }))
  }

  function handleSortChange(value) {
    const [sortBy, sortDirection] = String(value || 'createdAt:desc').split(':')
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      sortBy: sortBy || 'createdAt',
      sortDirection: sortDirection || 'desc',
      page: 0,
    }))
  }

  async function handleConfirmClaim() {
    if (!claimTarget || claimBusyRef.current || claiming) return
    const target = claimTarget
    claimBusyRef.current = true
    setClaiming(true)
    setBanner(null)
    try {
      const { data } = await api.post(`/tickets/agent/${target.ticketId}/claim`)
      setClaimTarget(null)
      const message =
        data?.message || `Ticket #${target.ticketId} has been successfully assigned to you.`
      setBanner({ type: 'success', message, ticketId: target.ticketId })
      showToast(message)
      setLoading(true)
      setLocalTick((t) => t + 1)
      onTicketClaimed?.(target.ticketId)
    } catch (err) {
      setClaimTarget(null)
      if (err?.response?.status === 409) {
        const conflictMsg =
          'This ticket has already been claimed by another agent. Refreshing the list...'
        setBanner({ type: 'warning', message: conflictMsg, ticketId: null })
        showToast(conflictMsg, 'error')
        setLoading(true)
        setLocalTick((t) => t + 1)
      } else {
        const errMsg = getApiError(err, 'Unable to claim this ticket. Please try again.')
        setBanner({ type: 'error', message: errMsg, ticketId: null })
        showToast(errMsg, 'error')
      }
    } finally {
      claimBusyRef.current = false
      setClaiming(false)
    }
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
    if (applied.priority) {
      chips.push(
        applied.priority === 'CRITICAL,URGENT'
          ? 'Priority: CRITICAL / URGENT'
          : `Priority: ${applied.priority}`
      )
    }
    if (activeCategoryName) chips.push(`Category: ${activeCategoryName}`)
    if (applied.fromDate) chips.push(`From: ${applied.fromDate}`)
    if (applied.toDate) chips.push(`To: ${applied.toDate}`)
    return chips
  }, [applied, activeCategoryName])

  const summaryCards = [
    {
      key: 'total',
      selected: !applied.status && !applied.priority,
      label: 'Total Unassigned',
      tone: 'blue',
      icon: <IconInbox size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.totalUnassigned ?? 0) : '…',
      sub:
        summary && summary.closedUnassigned > 0
          ? `Claimable queue (${summary.closedUnassigned} closed excluded)`
          : 'Eligible tickets awaiting owner',
    },
    {
      key: 'high',
      selected: applied.priority === 'HIGH' && !applied.status,
      label: 'High Priority',
      tone: 'amber',
      icon: <IconAlert size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.highPriority ?? 0) : '…',
      sub: 'Filter High priority unassigned',
    },
    {
      key: 'urgent',
      selected: applied.priority === 'CRITICAL,URGENT' && !applied.status,
      label: 'Critical / Urgent',
      tone: 'red',
      icon: <IconAlert size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.criticalOrUrgent ?? 0) : '…',
      sub: 'Filter Critical & Urgent unassigned',
    },
    {
      key: 'awaiting',
      selected: applied.status === 'OPEN' && !applied.priority,
      label: 'Awaiting Assignment',
      tone: 'green',
      icon: <IconClock size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.awaitingAssignment ?? 0) : '…',
      sub: 'Open unassigned tickets',
    },
  ]

  const rows = pageData.content || []
  const totalPages = Math.max(1, pageData.totalPages || 0)
  const sortValue = `${applied.sortBy}:${applied.sortDirection}`

  return (
    <div className="aut-root">
      <header className="aut-header">
        <div className="aut-header-copy">
          <h1 className="aut-title">Unassigned Tickets</h1>
          <p className="aut-subtitle">
            Find available support tickets and take ownership of the next issue to resolve.
          </p>
        </div>

        <div className="aut-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      {banner && (
        <Alert variant={banner.type}>
          <div className="aut-banner-content">
            <span>{banner.message}</span>
            {banner.ticketId && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onViewTicket?.(banner.ticketId)}
              >
                Open Ticket #{banner.ticketId}
              </Button>
            )}
          </div>
        </Alert>
      )}

      <section className="aut-summary-grid" aria-label="Unassigned ticket summary">
        {summaryCards.map((card) => (
          <button
            key={card.key}
            type="button"
            aria-pressed={card.selected}
            className={`aut-summary-card is-${card.tone} ${card.selected ? 'is-selected' : ''}`}
            onClick={() => handleSummaryCardClick(card.key)}
          >
            <div className="aut-summary-top">
              <span className="aut-summary-label">{card.label}</span>
              <span className={`aut-summary-icon is-${card.tone}`}>{card.icon}</span>
            </div>
            <div className={`aut-summary-value ${summaryError ? 'is-muted' : ''}`}>
              {card.value}
            </div>
            <span className="aut-summary-sub">{card.sub}</span>
          </button>
        ))}
      </section>

      <Card>
        <form className="aut-filter-panel" onSubmit={handleApplyFilters} noValidate>
          {filterError && <Alert variant="error">{filterError}</Alert>}

          <div className="aut-filter-row">
            <div className="aut-search-wrap">
              <SearchInput
                aria-label="Search unassigned tickets"
                placeholder="Search ID, subject, description, or customer..."
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
              />
              {draftSearch && (
                <button
                  type="button"
                  className="aut-search-clear"
                  aria-label="Clear search"
                  onClick={() => setDraftSearch('')}
                >
                  <IconClose size={13} />
                </button>
              )}
            </div>

            <Select
              size="sm"
              className="aut-filter-select"
              aria-label="Filter by status"
              value={draftStatus}
              onChange={(e) => setDraftStatus(e.target.value)}
            >
              <option value="">All Claimable Statuses</option>
              {CLAIMABLE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>

            <Select
              size="sm"
              className="aut-filter-select"
              aria-label="Filter by priority"
              value={draftPriority}
              onChange={(e) => setDraftPriority(e.target.value)}
            >
              <option value="">All Priorities</option>
              <option value="CRITICAL,URGENT">Critical / Urgent</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>

            <Select
              size="sm"
              className="aut-filter-select"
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

          <div className="aut-filter-row aut-filter-row--secondary">
            <label className="aut-date-field">
              <span>From Date</span>
              <Input
                size="sm"
                type="date"
                aria-label="From Date"
                value={draftFromDate}
                onChange={(e) => setDraftFromDate(e.target.value)}
              />
            </label>

            <label className="aut-date-field">
              <span>To Date</span>
              <Input
                size="sm"
                type="date"
                aria-label="To Date"
                value={draftToDate}
                onChange={(e) => setDraftToDate(e.target.value)}
              />
            </label>

            <label className="aut-date-field">
              <span>Sort</span>
              <Select
                size="sm"
                className="aut-filter-select"
                aria-label="Sort tickets"
                value={sortValue}
                onChange={(e) => handleSortChange(e.target.value)}
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>

            <div className="aut-filter-actions">
              <Button type="submit" variant="primary" size="sm">
                Apply Filters
              </Button>
              <Button variant="secondary" size="sm" onClick={handleClearAll}>
                Clear All
              </Button>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="aut-chips" aria-label="Active filters">
              {activeChips.map((chip) => (
                <span key={chip} className="aut-chip">
                  {chip}
                </span>
              ))}
            </div>
          )}
        </form>

        {loading && rows.length === 0 ? (
          <div className="aut-state-pad">
            <LoadingState label="Loading unassigned tickets..." rows={6} />
          </div>
        ) : error && rows.length === 0 ? (
          <div className="aut-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="aut-state-pad">
            <EmptyState
              icon={<IconCheck size={18} />}
              title={activeChips.length > 0 ? 'No matching unassigned tickets' : 'Queue is all clear'}
              description={
                activeChips.length > 0
                  ? 'Try clearing or broadening your search, date, or filter criteria.'
                  : 'All eligible support tickets are currently assigned.'
              }
            />
          </div>
        ) : (
          <>
            {!isCompact ? (
              <div className="aut-table-wrap">
                <Table>
                  <thead>
                    <tr>
                      <th>Ticket ID</th>
                      <th>Subject</th>
                      <th>Customer</th>
                      <th>Category</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Created Date</th>
                      <th>Time Waiting</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((ticket) => (
                      <tr key={ticket.ticketId}>
                        <td className="aut-id">
                          <button
                            type="button"
                            className="aut-id-btn"
                            title="Open read-only preview"
                            onClick={() => (onPreviewTicket || onViewTicket)?.(ticket.ticketId)}
                          >
                            #{ticket.ticketId}
                          </button>
                        </td>
                        <td className="aut-subject-cell">
                          <button
                            type="button"
                            className="aut-subject-btn"
                            title={ticket.subject}
                            onClick={() => (onPreviewTicket || onViewTicket)?.(ticket.ticketId)}
                          >
                            {ticket.subject}
                          </button>
                        </td>
                        <td className="aut-nowrap">
                          <button
                            type="button"
                            className="aut-customer-link"
                            onClick={() => (onPreviewTicket || onViewTicket)?.(ticket.ticketId)}
                          >
                            {ticket.customerName || 'Customer'}
                          </button>
                        </td>
                        <td className="aut-nowrap">{ticket.categoryName || 'Uncategorized'}</td>
                        <td>
                          <PriorityBadge priority={ticket.priority} />
                        </td>
                        <td>
                          <StatusBadge status={ticket.status} />
                        </td>
                        <td className="aut-muted" title={formatFullDateTime(ticket.createdAt)}>
                          {formatShortDate(ticket.createdAt)}
                        </td>
                        <td className="aut-wait">{formatWaitingDuration(ticket.createdAt, nowMs)}</td>
                        <td className="aut-actions-cell">
                          <div className="aut-row-actions">
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={() => (onPreviewTicket || onViewTicket)?.(ticket.ticketId)}
                            >
                              View Details
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={claiming}
                              onClick={() => setClaimTarget(ticket)}
                            >
                              Claim Ticket
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <div className="aut-mobile-list">
                {rows.map((ticket) => (
                  <div key={ticket.ticketId} className="aut-mobile-card">
                    <div className="aut-mobile-top">
                      <button
                        type="button"
                        className="aut-subject-btn"
                        title={ticket.subject}
                        onClick={() => (onPreviewTicket || onViewTicket)?.(ticket.ticketId)}
                      >
                        #{ticket.ticketId} {ticket.subject}
                      </button>
                      <StatusBadge status={ticket.status} />
                    </div>
                    <div className="aut-mobile-meta">
                      <span>{ticket.customerName || 'Customer'}</span>
                      <span>{ticket.categoryName || 'Uncategorized'}</span>
                      <PriorityBadge priority={ticket.priority} />
                    </div>
                    <div className="aut-mobile-meta">
                      <span>Created {formatShortDate(ticket.createdAt)}</span>
                      <span className="aut-wait">
                        Waiting {formatWaitingDuration(ticket.createdAt, nowMs)}
                      </span>
                    </div>
                    <div className="aut-row-actions">
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={() => (onPreviewTicket || onViewTicket)?.(ticket.ticketId)}
                      >
                        View Details
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={claiming}
                        onClick={() => setClaimTarget(ticket)}
                      >
                        Claim Ticket
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="aut-pagination">
              <div className="aut-page-info">
                <span>
                  Page <strong>{pageData.page + 1}</strong> of <strong>{totalPages}</strong> ·{' '}
                  {pageData.totalElements} record{pageData.totalElements === 1 ? '' : 's'}
                </span>
                <label className="aut-size-picker">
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

              <div className="aut-page-btns">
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

      <div className="aut-hint-bar">
        <IconTicket size={14} aria-hidden="true" />
        <span>
          View Details opens a restricted read-only preview. Claiming assigns the ticket to your account
          immediately (OPEN tickets move to IN_PROGRESS) and unlocks full workspace access.
        </span>
      </div>

      <ConfirmDialog
        open={Boolean(claimTarget)}
        title="Claim Support Ticket"
        message={
          claimTarget
            ? `Claim Ticket #${claimTarget.ticketId} ("${claimTarget.subject}")? This will assign the ticket to your account${
                String(claimTarget.status || '').toUpperCase() === 'OPEN'
                  ? ' and move its status from OPEN to IN_PROGRESS'
                  : ''
              }.`
            : ''
        }
        confirmLabel="Confirm Claim"
        busy={claiming}
        onCancel={() => {
          if (!claiming) setClaimTarget(null)
        }}
        onConfirm={handleConfirmClaim}
      />
    </div>
  )
}
