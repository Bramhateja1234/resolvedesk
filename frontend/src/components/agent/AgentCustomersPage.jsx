import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { SearchInput, Select } from '../ui/FormControls'
import {
  IconActivity,
  IconAlert,
  IconCheck,
  IconClose,
  IconRefresh,
  IconUsers,
} from '../ui/Icons'
import { Table } from '../ui/Navigation'
import { Avatar, Card } from '../ui/Surface'

const STATUS_OPTIONS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const PAGE_SIZES = [10, 20, 50]

const SORT_OPTIONS = [
  { value: 'latestActivity:desc', label: 'Latest activity' },
  { value: 'name:asc', label: 'Customer name (A–Z)' },
  { value: 'name:desc', label: 'Customer name (Z–A)' },
  { value: 'customerId:desc', label: 'Customer ID (Newest)' },
  { value: 'customerId:asc', label: 'Customer ID (Oldest)' },
  { value: 'totalTickets:desc', label: 'Most tickets' },
]

function formatShortDateTime(value) {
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

export function AgentCustomersPage({ refreshVersion = 0, onViewCustomerTickets }) {
  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(false)

  const [draftSearch, setDraftSearch] = useState('')
  const [draftStatus, setDraftStatus] = useState('')

  const [applied, setApplied] = useState({
    search: '',
    status: '',
    sortBy: 'latestActivity',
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

  // Load agent-scoped customer summary
  useEffect(() => {
    let cancelled = false
    async function loadSummary() {
      try {
        const { data } = await api.get('/customers/agent/summary')
        if (cancelled) return
        if (data && typeof data === 'object' && typeof data.totalCustomers === 'number') {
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
  }, [localTick, refreshVersion])

  // Load paginated agent-scoped customers
  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadCustomers() {
      try {
        const params = {
          page: applied.page,
          size: applied.size,
          sortBy: applied.sortBy,
          sortDirection: applied.sortDirection,
        }
        if (applied.search) params.search = applied.search
        if (applied.status) params.status = applied.status

        const { data } = await api.get('/customers/agent', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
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
          setError('Unable to parse customer directory response.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load customers'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadCustomers()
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
    setDraftStatus(statusValue)
    setLoading(true)
    setApplied((prev) => ({ ...prev, status: statusValue, page: 0 }))
  }

  function handleApplyFilters(event) {
    event?.preventDefault()
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      search: draftSearch.trim(),
      status: draftStatus,
      page: 0,
    }))
  }

  function handleClearFilters() {
    setDraftSearch('')
    setDraftStatus('')
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      search: '',
      status: '',
      sortBy: 'latestActivity',
      sortDirection: 'desc',
      page: 0,
    }))
  }

  function handleSortChange(value) {
    const [sortBy, sortDirection] = String(value || 'latestActivity:desc').split(':')
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      sortBy: sortBy || 'latestActivity',
      sortDirection: sortDirection || 'desc',
      page: 0,
    }))
  }

  const activeChips = useMemo(() => {
    const chips = []
    if (applied.search) chips.push(`Search: "${applied.search}"`)
    if (applied.status) chips.push(`Status: ${applied.status}`)
    return chips
  }, [applied])

  const summaryCards = [
    {
      key: 'total',
      statusValue: '',
      label: 'Total Customers',
      tone: 'blue',
      icon: <IconUsers size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.totalCustomers ?? 0) : '…',
      sub: 'With current assignments',
    },
    {
      key: 'open',
      statusValue: 'OPEN',
      label: 'With Open Tickets',
      tone: 'sky',
      icon: <IconAlert size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.customersWithOpenTickets ?? 0) : '…',
      sub: 'At least one Open ticket',
    },
    {
      key: 'in-progress',
      statusValue: 'IN_PROGRESS',
      label: 'With In-Progress',
      tone: 'amber',
      icon: <IconActivity size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.customersWithInProgressTickets ?? 0) : '…',
      sub: 'Actively being worked',
    },
    {
      key: 'resolved',
      statusValue: 'RESOLVED',
      label: 'With Resolved',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.customersWithResolvedTickets ?? 0) : '…',
      sub: 'At least one Resolved ticket',
    },
  ]

  const rows = pageData.content || []
  const totalPages = Math.max(1, pageData.totalPages || 0)
  const sortValue = `${applied.sortBy}:${applied.sortDirection}`

  return (
    <div className="acust-root">
      <header className="acust-header">
        <div className="acust-header-copy">
          <h1 className="acust-title">Customers</h1>
          <p className="acust-subtitle">
            Customers associated with tickets currently assigned to your signed-in account.
          </p>
        </div>

        <div className="acust-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      <section className="acust-summary-grid" aria-label="Customer directory summary">
        {summaryCards.map((card) => {
          const isSelected = applied.status === card.statusValue
          return (
            <button
              key={card.key}
              type="button"
              aria-pressed={isSelected}
              className={`acust-summary-card is-${card.tone} ${isSelected ? 'is-selected' : ''}`}
              onClick={() => handleSummaryCardClick(card.statusValue)}
            >
              <div className="acust-summary-top">
                <span className="acust-summary-label">{card.label}</span>
                <span className={`acust-summary-icon is-${card.tone}`}>{card.icon}</span>
              </div>
              <div className={`acust-summary-value ${summaryError ? 'is-muted' : ''}`}>
                {card.value}
              </div>
              <span className="acust-summary-sub">{card.sub}</span>
            </button>
          )
        })}
      </section>

      <Alert variant="info">
        Privacy protection: Only customer display names and ticket metrics for your current
        assignments are shown here. Email addresses, phone numbers, and internal notes are hidden.
      </Alert>

      <Card>
        <form className="acust-filter-panel" onSubmit={handleApplyFilters} noValidate>
          <div className="acust-filter-row">
            <div className="acust-search-wrap">
              <SearchInput
                aria-label="Search customers"
                placeholder="Search customer name or ID..."
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
              />
              {draftSearch && (
                <button
                  type="button"
                  className="acust-search-clear"
                  aria-label="Clear search"
                  onClick={() => setDraftSearch('')}
                >
                  <IconClose size={13} />
                </button>
              )}
            </div>

            <Select
              size="sm"
              className="acust-filter-select"
              aria-label="Filter by ticket status"
              value={draftStatus}
              onChange={(e) => setDraftStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>

            <Select
              size="sm"
              className="acust-filter-select"
              aria-label="Sort customers"
              value={sortValue}
              onChange={(e) => handleSortChange(e.target.value)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <div className="acust-filter-actions">
              <Button type="submit" variant="primary" size="sm">
                Apply Filters
              </Button>
              <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="acust-chips" aria-label="Active filters">
              {activeChips.map((chip) => (
                <span key={chip} className="acust-chip">
                  {chip}
                </span>
              ))}
            </div>
          )}
        </form>

        {loading && rows.length === 0 ? (
          <div className="acust-state-pad">
            <LoadingState label="Loading customers..." rows={6} />
          </div>
        ) : error && rows.length === 0 ? (
          <div className="acust-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="acust-state-pad">
            <EmptyState
              icon={<IconUsers size={18} />}
              title={activeChips.length > 0 ? 'No matching customers' : 'No assigned customers yet'}
              description={
                activeChips.length > 0
                  ? 'Try clearing or broadening your search or ticket status filter.'
                  : 'Customers appear here once their tickets are assigned to your account.'
              }
            />
          </div>
        ) : (
          <>
            {!isCompact ? (
              <div className="acust-table-wrap">
                <Table>
                  <thead>
                    <tr>
                      <th>Customer ID</th>
                      <th>Customer Name</th>
                      <th>Total Tickets</th>
                      <th>Open</th>
                      <th>In Progress</th>
                      <th>Resolved</th>
                      <th>Latest Activity</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((cust) => (
                      <tr key={cust.customerId}>
                        <td className="acust-id">#{cust.customerId}</td>
                        <td>
                          <div className="acust-name-cell">
                            <Avatar name={cust.customerName || 'Customer'} size="sm" />
                            <span className="acust-name">{cust.customerName || 'Customer'}</span>
                          </div>
                        </td>
                        <td className="acust-num">{cust.totalTickets}</td>
                        <td className="acust-num is-sky">{cust.openTickets}</td>
                        <td className="acust-num is-amber">{cust.inProgressTickets}</td>
                        <td className="acust-num is-green">{cust.resolvedTickets}</td>
                        <td className="acust-muted" title={formatFullDateTime(cust.latestActivity)}>
                          {formatShortDateTime(cust.latestActivity)}
                        </td>
                        <td>
                          <Button
                            variant="soft"
                            size="sm"
                            onClick={() => onViewCustomerTickets?.(cust)}
                          >
                            View Tickets
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <div className="acust-mobile-list">
                {rows.map((cust) => (
                  <div key={cust.customerId} className="acust-mobile-card">
                    <div className="acust-mobile-top">
                      <div className="acust-name-cell">
                        <Avatar name={cust.customerName || 'Customer'} size="sm" />
                        <div>
                          <div className="acust-name">{cust.customerName || 'Customer'}</div>
                          <div className="acust-muted">Customer #{cust.customerId}</div>
                        </div>
                      </div>
                      <span className="acust-muted">
                        {formatShortDateTime(cust.latestActivity)}
                      </span>
                    </div>
                    <div className="acust-mobile-stats">
                      <span>Total: <strong>{cust.totalTickets}</strong></span>
                      <span>Open: <strong>{cust.openTickets}</strong></span>
                      <span>In Progress: <strong>{cust.inProgressTickets}</strong></span>
                      <span>Resolved: <strong>{cust.resolvedTickets}</strong></span>
                    </div>
                    <div>
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={() => onViewCustomerTickets?.(cust)}
                      >
                        View Tickets
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="acust-pagination">
              <div className="acust-page-info">
                <span>
                  Page <strong>{pageData.page + 1}</strong> of <strong>{totalPages}</strong> ·{' '}
                  {pageData.totalElements} customer{pageData.totalElements === 1 ? '' : 's'}
                </span>
                <label className="acust-size-picker">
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

              <div className="acust-page-btns">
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
