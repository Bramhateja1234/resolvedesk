import { useEffect, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { TicketKanbanBoard } from '../TicketKanbanBoard'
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
  IconCheck,
  IconClock,
  IconColumns,
  IconDownload,
  IconInbox,
  IconList,
  IconPlus,
  IconRefresh,
  IconTicket,
} from '../ui/Icons'
import { PaginationControls, Table } from '../ui/Navigation'
import { ConfirmDialog } from '../ui/Overlay'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'URGENT']
const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const PAGE_SIZE_OPTIONS = [10, 20, 50]

const SORT_OPTIONS = [
  { value: 'createdAt:desc', label: 'Created (Newest)', sortBy: 'createdAt', sortDir: 'desc' },
  { value: 'createdAt:asc', label: 'Created (Oldest)', sortBy: 'createdAt', sortDir: 'asc' },
  { value: 'updatedAt:desc', label: 'Updated (Newest)', sortBy: 'updatedAt', sortDir: 'desc' },
  { value: 'updatedAt:asc', label: 'Updated (Oldest)', sortBy: 'updatedAt', sortDir: 'asc' },
  { value: 'ticketId:desc', label: 'Ticket ID (High–Low)', sortBy: 'ticketId', sortDir: 'desc' },
  { value: 'ticketId:asc', label: 'Ticket ID (Low–High)', sortBy: 'ticketId', sortDir: 'asc' },
  { value: 'priority:desc', label: 'Priority (Z–A)', sortBy: 'priority', sortDir: 'desc' },
  { value: 'status:asc', label: 'Status (A–Z)', sortBy: 'status', sortDir: 'asc' },
  { value: 'subject:asc', label: 'Subject (A–Z)', sortBy: 'subject', sortDir: 'asc' },
]

function formatShortDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString()
}

export function AdminTicketsPage({
  agents = [],
  categories = [],
  initialSearch = '',
  initialUnassignedOnly = false,
  refreshVersion = 0,
  onSelectTicket,
  onCreateTicket,
  onTicketsChanged,
}) {
  const { showToast } = useToast()

  const [viewMode, setViewMode] = useState('table')
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState(false)

  const [ticketsPage, setTicketsPage] = useState({
    content: [],
    page: 0,
    size: 10,
    totalPages: 0,
    totalElements: 0,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [searchInput, setSearchInput] = useState(initialSearch)
  const [filters, setFilters] = useState({
    search: initialSearch.trim(),
    status: '',
    priority: '',
    categoryId: '',
    assignedAgentId: '',
    unassignedOnly: initialUnassignedOnly,
    fromDate: '',
    toDate: '',
    sort: 'createdAt:desc',
    page: 0,
    size: 10,
  })

  const [localTick, setLocalTick] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmState, setConfirmState] = useState(null)
  const [busy, setBusy] = useState(false)

  // Debounce search text into server-side query param
  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setFilters((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 220)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters.search])

  // Load real KPI counts from GET /api/dashboard/statistics
  useEffect(() => {
    let cancelled = false
    async function loadStats() {
      try {
        const { data } = await api.get('/dashboard/statistics')
        if (!cancelled) {
          if (data && typeof data === 'object' && !Array.isArray(data) && typeof data.totalTickets === 'number') {
            setStats(data)
            setStatsError(false)
          } else {
            setStats(null)
            setStatsError(true)
          }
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

  // Load server-side filtered & paginated tickets
  useEffect(() => {
    let cancelled = false
    async function loadTickets() {
      setLoading(true)
      setLoadError('')
      const sortMeta = SORT_OPTIONS.find((s) => s.value === filters.sort) || SORT_OPTIONS[0]
      const params = {
        page: filters.page,
        size: filters.size,
        sortBy: sortMeta.sortBy,
        sortDir: sortMeta.sortDir,
      }
      if (filters.search) params.search = filters.search
      if (filters.status) params.status = filters.status
      if (filters.priority) params.priority = filters.priority
      if (filters.categoryId) params.categoryId = Number(filters.categoryId)
      if (filters.unassignedOnly) {
        params.unassignedOnly = true
      } else if (filters.assignedAgentId) {
        params.assignedAgentId = Number(filters.assignedAgentId)
      }
      if (filters.fromDate) params.fromDate = filters.fromDate
      if (filters.toDate) params.toDate = filters.toDate

      try {
        const { data } = await api.get('/tickets/paged', { params })
        if (!cancelled) {
          if (data && !Array.isArray(data) && Array.isArray(data.content)) {
            setTicketsPage(data)
          } else {
            setTicketsPage({ content: [], page: 0, size: filters.size, totalPages: 0, totalElements: 0 })
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(getApiError(err, 'Unable to load support tickets'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    loadTickets()
    return () => {
      cancelled = true
    }
  }, [filters, localTick, refreshVersion])

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
    filters.status ||
    filters.priority ||
    filters.categoryId ||
    filters.assignedAgentId ||
    filters.unassignedOnly ||
    filters.fromDate ||
    filters.toDate ||
    filters.sort !== 'createdAt:desc'
  )

  function handleRefresh() {
    setActionError('')
    setLocalTick((t) => t + 1)
  }

  function handleClearFilters() {
    setSearchInput('')
    setFilters((prev) => ({
      ...prev,
      search: '',
      status: '',
      priority: '',
      categoryId: '',
      assignedAgentId: '',
      unassignedOnly: false,
      fromDate: '',
      toDate: '',
      sort: 'createdAt:desc',
      page: 0,
    }))
  }

  async function handleExportCsv() {
    if (exporting) return
    setExporting(true)
    setActionError('')
    try {
      const sortMeta = SORT_OPTIONS.find((s) => s.value === filters.sort) || SORT_OPTIONS[0]
      const params = { sortBy: sortMeta.sortBy, sortDir: sortMeta.sortDir }
      if (filters.search) params.search = filters.search
      if (filters.status) params.status = filters.status
      if (filters.priority) params.priority = filters.priority
      if (filters.categoryId) params.categoryId = Number(filters.categoryId)
      if (filters.unassignedOnly) {
        params.unassignedOnly = true
      } else if (filters.assignedAgentId) {
        params.assignedAgentId = Number(filters.assignedAgentId)
      }
      if (filters.fromDate) params.fromDate = filters.fromDate
      if (filters.toDate) params.toDate = filters.toDate

      const res = await api.get('/tickets/export', { params, responseType: 'blob' })
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'resolvedesk-tickets.csv'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      showToast('Ticket export downloaded.')
    } catch (err) {
      setActionError(getApiError(err, 'Unable to export tickets CSV'))
    } finally {
      setExporting(false)
    }
  }

  function promptAssign(ticket, agentIdValue) {
    if (!agentIdValue) return
    const nextAgentId = Number(agentIdValue)
    if (ticket.assignedAgentId === nextAgentId) return
    const agent = agents.find((a) => a.userId === nextAgentId)
    const isReassign = Boolean(ticket.assignedAgentId)

    setConfirmState({
      title: isReassign ? 'Reassign Ticket' : 'Assign Ticket',
      message: isReassign
        ? `Reassign ticket #${ticket.ticketId} from ${ticket.assignedAgentName || 'current agent'} to ${agent?.name || `Agent #${nextAgentId}`}? The previous assignment record will be marked REASSIGNED.`
        : `Assign ticket #${ticket.ticketId} ("${ticket.subject}") to ${agent?.name || `Agent #${nextAgentId}`}?${
            ticket.status === 'OPEN' ? ' Open tickets automatically move to IN_PROGRESS.' : ''
          }`,
      confirmLabel: isReassign ? 'Confirm Reassign' : 'Confirm Assign',
      danger: false,
      run: async () => {
        await api.post('/assignments', {
          ticketId: Number(ticket.ticketId),
          agentId: nextAgentId,
        })
        const msg = `Ticket #${ticket.ticketId} ${isReassign ? 'reassigned' : 'assigned'} to ${agent?.name || 'agent'}.`
        setNotice(msg)
        showToast(msg)
      },
    })
  }

  function promptPriorityChange(ticket, nextPriority) {
    if (!nextPriority || nextPriority === ticket.priority) return
    setConfirmState({
      title: 'Change Ticket Priority',
      message: `Change priority for ticket #${ticket.ticketId} ("${ticket.subject}") from ${ticket.priority} to ${nextPriority}?`,
      confirmLabel: 'Confirm Priority',
      danger: false,
      run: async () => {
        await api.put(`/tickets/${ticket.ticketId}/priority`, null, {
          params: { priority: nextPriority },
        })
        const msg = `Ticket #${ticket.ticketId} priority updated to ${nextPriority}.`
        setNotice(msg)
        showToast(msg)
      },
    })
  }

  function promptStatusChange(ticket, nextStatus) {
    const current = String(ticket.status || '').toUpperCase()
    if (!nextStatus || nextStatus === current) return
    if (current === 'CLOSED' && nextStatus !== 'OPEN') {
      setActionError('Closed tickets must be reopened to OPEN before moving to another status.')
      return
    }
    setConfirmState({
      title: nextStatus === 'CLOSED' ? 'Close Ticket' : nextStatus === 'OPEN' && current === 'CLOSED' ? 'Reopen Ticket' : 'Change Ticket Status',
      message: `Update ticket #${ticket.ticketId} ("${ticket.subject}") status from ${current} to ${nextStatus}?${
        nextStatus === 'CLOSED'
          ? ' Customers can reopen it later if needed.'
          : nextStatus === 'OPEN' && current === 'CLOSED'
            ? ' Resolved and closed timestamps will be cleared.'
            : ''
      }`,
      confirmLabel: 'Confirm Status',
      danger: nextStatus === 'CLOSED',
      run: async () => {
        await api.put(`/tickets/${ticket.ticketId}/status`, null, {
          params: { status: nextStatus },
        })
        const msg = `Ticket #${ticket.ticketId} status updated to ${nextStatus}.`
        setNotice(msg)
        showToast(msg)
      },
    })
  }

  async function executeConfirmedAction() {
    if (!confirmState || busy) return
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      await confirmState.run()
      setConfirmState(null)
      setLocalTick((t) => t + 1)
      onTicketsChanged?.()
    } catch (err) {
      setActionError(getApiError(err, 'Unable to update ticket'))
      setConfirmState(null)
    } finally {
      setBusy(false)
    }
  }

  const kpiCards = [
    {
      id: 'total',
      label: 'Total Tickets',
      value: stats ? stats.totalTickets : statsError ? 'Unavailable' : '—',
      sub: stats ? 'All platform requests' : 'Count unavailable',
      tone: 'blue',
      icon: <IconTicket size={17} />,
    },
    {
      id: 'open',
      label: 'Open Tickets',
      value: stats ? stats.openTickets : statsError ? 'Unavailable' : '—',
      sub: stats ? 'Awaiting handling' : 'Count unavailable',
      tone: 'violet',
      icon: <IconClock size={17} />,
    },
    {
      id: 'in-progress',
      label: 'In Progress Tickets',
      value: stats ? stats.inProgressTickets : statsError ? 'Unavailable' : '—',
      sub: stats ? 'Actively worked on' : 'Count unavailable',
      tone: 'amber',
      icon: <IconClock size={17} />,
    },
    {
      id: 'resolved',
      label: 'Resolved Tickets',
      value: stats ? stats.resolvedTickets : statsError ? 'Unavailable' : '—',
      sub: stats ? 'Awaiting closure/rating' : 'Count unavailable',
      tone: 'green',
      icon: <IconCheck size={17} />,
    },
    {
      id: 'unassigned',
      label: 'Unassigned Tickets',
      value: stats ? stats.unassignedTickets : statsError ? 'Unavailable' : '—',
      sub: stats ? 'Needs agent assignment' : 'Count unavailable',
      tone: 'red',
      icon: <IconInbox size={17} />,
    },
  ]

  const rows = ticketsPage.content || []

  return (
    <div className="atm-root" aria-label="All Support Tickets">
      {/* Page Header */}
      <header className="atm-header">
        <div className="atm-header-copy">
          <h1 className="atm-title">All Support Tickets</h1>
          <p className="atm-subtitle">Monitor and manage all support requests across the platform.</p>
        </div>
        <div className="atm-header-actions">
          <div className="view-switcher" role="group" aria-label="View mode">
            <button
              type="button"
              className={viewMode === 'table' ? 'active' : ''}
              aria-pressed={viewMode === 'table'}
              onClick={() => setViewMode('table')}
            >
              <IconList size={14} />
              Table
            </button>
            <button
              type="button"
              className={viewMode === 'kanban' ? 'active' : ''}
              aria-pressed={viewMode === 'kanban'}
              onClick={() => setViewMode('kanban')}
            >
              <IconColumns size={14} />
              Kanban
            </button>
          </div>
          <Button variant="secondary" size="sm" onClick={handleRefresh} disabled={loading}>
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button variant="secondary" size="sm" onClick={handleExportCsv} loading={exporting}>
            <IconDownload size={14} />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </Button>
          <Button variant="primary" size="sm" onClick={() => onCreateTicket?.()}>
            <IconPlus size={14} />
            Create Ticket
          </Button>
        </div>
      </header>

      {actionError && <Alert variant="error">{actionError}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {/* 5 KPI Cards (exact DB counts from /api/dashboard/statistics) */}
      <section className="atm-kpi-grid" aria-label="Ticket summary metrics">
        {kpiCards.map((card) => (
          <article key={card.id} className={`atm-kpi-card is-${card.tone}`}>
            <div className="atm-kpi-top">
              <span className="atm-kpi-label">{card.label}</span>
              <span className={`atm-kpi-icon is-${card.tone}`} aria-hidden="true">
                {card.icon}
              </span>
            </div>
            <strong className={`atm-kpi-value ${typeof card.value === 'string' && card.value.length > 3 ? 'is-text' : ''}`}>
              {card.value}
            </strong>
            <span className="atm-kpi-sub">{card.sub}</span>
          </article>
        ))}
      </section>

      {/* Main Tickets Card */}
      <Card>
        {/* Filter Bar */}
        <div className="atm-filter-bar" role="region" aria-label="Ticket filters">
          <div className="atm-filter-row">
            <SearchInput
              className="atm-search"
              aria-label="Search tickets"
              placeholder="Search #ID, subject, customer or agent..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <Select
              size="sm"
              className="atm-select"
              aria-label="Filter by status"
              value={filters.status}
              onChange={(e) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, status: e.target.value, page: 0 }))
              }}
            >
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
            <Select
              size="sm"
              className="atm-select"
              aria-label="Filter by priority"
              value={filters.priority}
              onChange={(e) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, priority: e.target.value, page: 0 }))
              }}
            >
              <option value="">All priorities</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </Select>
            <Select
              size="sm"
              className="atm-select"
              aria-label="Filter by category"
              value={filters.categoryId}
              onChange={(e) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, categoryId: e.target.value, page: 0 }))
              }}
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.categoryId} value={cat.categoryId}>
                  {cat.categoryName}
                </option>
              ))}
            </Select>
          </div>

          <div className="atm-filter-row">
            <Select
              size="sm"
              className="atm-select"
              aria-label="Filter by assigned agent"
              value={filters.unassignedOnly ? 'UNASSIGNED' : filters.assignedAgentId}
              onChange={(e) => {
                const val = e.target.value
                setLoading(true)
                if (val === 'UNASSIGNED') {
                  setFilters((prev) => ({ ...prev, unassignedOnly: true, assignedAgentId: '', page: 0 }))
                } else {
                  setFilters((prev) => ({ ...prev, unassignedOnly: false, assignedAgentId: val, page: 0 }))
                }
              }}
            >
              <option value="">All agents</option>
              <option value="UNASSIGNED">Unassigned only</option>
              {agents.map((a) => (
                <option key={a.userId} value={a.userId}>{a.name}</option>
              ))}
            </Select>
            <Input
              size="sm"
              type="date"
              className="atm-date"
              aria-label="From date"
              value={filters.fromDate}
              onChange={(e) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, fromDate: e.target.value, page: 0 }))
              }}
            />
            <Input
              size="sm"
              type="date"
              className="atm-date"
              aria-label="To date"
              value={filters.toDate}
              onChange={(e) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, toDate: e.target.value, page: 0 }))
              }}
            />
            <Select
              size="sm"
              className="atm-select"
              aria-label="Sort tickets"
              value={filters.sort}
              onChange={(e) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, sort: e.target.value, page: 0 }))
              }}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Sort: {opt.label}
                </option>
              ))}
            </Select>
            <Select
              size="sm"
              className="atm-page-size"
              aria-label="Tickets per page"
              value={filters.size}
              onChange={(e) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, size: Number(e.target.value), page: 0 }))
              }}
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>{n} / page</option>
              ))}
            </Select>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={handleClearFilters}>
                Clear filters
              </Button>
            )}
          </div>
        </div>

        {/* Content States */}
        {loading ? (
          <div className="atm-state-pad">
            <LoadingState label="Loading support tickets..." rows={5} />
          </div>
        ) : loadError ? (
          <div className="atm-state-pad">
            <ErrorState message={loadError} onRetry={handleRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="atm-state-pad">
            <EmptyState
              icon={<IconTicket size={20} />}
              title={hasActiveFilters ? 'No tickets match your filters' : 'No support tickets yet'}
              description={
                hasActiveFilters
                  ? 'Try adjusting search terms, status, priority, agent, or date range filters.'
                  : 'Submitted tickets from customers will appear here.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                    Clear filters
                  </Button>
                ) : null
              }
            />
          </div>
        ) : viewMode === 'kanban' ? (
          <div className="atm-state-pad">
            <TicketKanbanBoard
              tickets={rows}
              showSentiment
              onSelectTicket={(id) => onSelectTicket?.(id)}
            />
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="atm-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Subject</th>
                    <th>Customer</th>
                    <th>Category</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Assigned Agent</th>
                    <th>Created</th>
                    <th>Updated</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((ticket) => {
                    const isClosed = String(ticket.status).toUpperCase() === 'CLOSED'
                    return (
                      <tr key={ticket.ticketId}>
                        <td className="atm-id-cell">#{ticket.ticketId}</td>
                        <td className="atm-subject-cell">
                          <button
                            type="button"
                            className="atm-subject-link"
                            onClick={() => onSelectTicket?.(ticket.ticketId)}
                          >
                            {ticket.subject}
                          </button>
                        </td>
                        <td className="atm-customer-cell">
                          <strong>{ticket.customerName || '—'}</strong>
                          <span>{ticket.customerEmail || ''}</span>
                        </td>
                        <td className="atm-muted-cell">{ticket.categoryName || 'Uncategorized'}</td>
                        <td>
                          <Select
                            size="sm"
                            className="atm-inline-select"
                            aria-label={`Priority for ticket ${ticket.ticketId}`}
                            value={ticket.priority}
                            onChange={(e) => promptPriorityChange(ticket, e.target.value)}
                          >
                            {PRIORITIES.map((p) => (
                              <option key={p} value={p}>{p}</option>
                            ))}
                          </Select>
                        </td>
                        <td>
                          <Select
                            size="sm"
                            className="atm-inline-select"
                            aria-label={`Status for ticket ${ticket.ticketId}`}
                            value={ticket.status}
                            title={isClosed ? 'Closed tickets must be reopened to OPEN first' : undefined}
                            onChange={(e) => promptStatusChange(ticket, e.target.value)}
                          >
                            {STATUSES.map((s) => (
                              <option
                                key={s}
                                value={s}
                                disabled={isClosed && s !== 'CLOSED' && s !== 'OPEN'}
                              >
                                {s}
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td>
                          <Select
                            size="sm"
                            className="atm-agent-select"
                            aria-label={`Assign agent for ticket ${ticket.ticketId}`}
                            value={ticket.assignedAgentId || ''}
                            onChange={(e) => promptAssign(ticket, e.target.value)}
                          >
                            <option value="">Unassigned</option>
                            {agents.map((a) => (
                              <option key={a.userId} value={a.userId}>{a.name}</option>
                            ))}
                          </Select>
                        </td>
                        <td className="atm-muted-cell">{formatShortDate(ticket.createdAt)}</td>
                        <td className="atm-muted-cell">{formatShortDate(ticket.updatedAt)}</td>
                        <td>
                          <div className="atm-row-actions">
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={() => onSelectTicket?.(ticket.ticketId)}
                            >
                              View
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </div>

            {/* Mobile Card List (<= 680px) */}
            <div className="atm-mobile-list" role="list" aria-label="Support tickets list">
              {rows.map((ticket) => (
                <article key={ticket.ticketId} className="atm-mobile-card" role="listitem">
                  <div className="atm-mobile-top">
                    <button
                      type="button"
                      className="atm-subject-link"
                      onClick={() => onSelectTicket?.(ticket.ticketId)}
                    >
                      #{ticket.ticketId} {ticket.subject}
                    </button>
                    <StatusBadge status={ticket.status} />
                  </div>
                  <div className="atm-mobile-meta">
                    <PriorityBadge priority={ticket.priority} />
                    <span>{ticket.categoryName || 'Uncategorized'}</span>
                    <span>{ticket.assignedAgentName || 'Unassigned'}</span>
                  </div>
                  <div className="atm-mobile-sub">
                    <span>{ticket.customerName}</span>
                    <span>Created {formatShortDate(ticket.createdAt)}</span>
                  </div>
                  <div className="atm-mobile-actions">
                    <Button variant="soft" size="sm" onClick={() => onSelectTicket?.(ticket.ticketId)}>
                      View Details
                    </Button>
                  </div>
                </article>
              ))}
            </div>

            <PaginationControls
              page={ticketsPage.page}
              totalPages={ticketsPage.totalPages}
              totalElements={ticketsPage.totalElements}
              onPageChange={(nextPage) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, page: nextPage }))
              }}
            />
          </>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={Boolean(confirmState?.danger)}
        busy={busy}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  )
}
