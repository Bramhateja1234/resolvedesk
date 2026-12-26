import { useMemo } from 'react'
import { Button } from '../ui/Button'
import { EmptyState, LoadingState } from '../ui/Feedback'
import {
  IconAlert,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconClose,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTicket,
} from '../ui/Icons'

const STATUS_BADGE_MAP = {
  OPEN: { label: 'Open', className: 'cp-mt-status--open' },
  IN_PROGRESS: { label: 'In Progress', className: 'cp-mt-status--progress' },
  RESOLVED: { label: 'Resolved', className: 'cp-mt-status--resolved' },
  CLOSED: { label: 'Closed', className: 'cp-mt-status--closed' },
}

const PRIORITY_BADGE_MAP = {
  LOW: { label: 'Low', className: 'cp-mt-priority--low' },
  MEDIUM: { label: 'Medium', className: 'cp-mt-priority--medium' },
  HIGH: { label: 'High', className: 'cp-mt-priority--high' },
  URGENT: { label: 'Urgent', className: 'cp-mt-priority--urgent' },
  CRITICAL: { label: 'Critical', className: 'cp-mt-priority--urgent' },
}

const PAGE_SIZE_OPTIONS = [5, 10, 20, 50]

function formatShortDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatFullDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('en-US')
}

function getAgentInitials(name) {
  const cleaned = String(name || '').trim()
  if (!cleaned) return 'A'
  const parts = cleaned.split(/\s+/)
  if (parts.length === 1) return parts[0][0].toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function SortHeaderButton({ columnKey, label, sortBy, sortDir, onSort }) {
  const isActive = sortBy === columnKey
  const indicator = isActive ? (sortDir === 'asc' ? '↑' : '↓') : '↕'

  return (
    <button
      type="button"
      className={`cp-sort-btn ${isActive ? 'is-active' : ''}`}
      onClick={() => onSort(columnKey)}
    >
      <span>{label}</span>
      <span className="cp-sort-indicator" aria-hidden="true">
        {indicator}
      </span>
    </button>
  )
}

function getAriaSort(sortBy, sortDir, columnKey) {
  if (sortBy !== columnKey) return 'none'
  return sortDir === 'asc' ? 'ascending' : 'descending'
}

export function CustomerMyTicketsPage({
  stats,
  ticketsPage,
  categories = [],
  filters,
  loading,
  loadError,
  onUpdateFilters,
  onClearFilters,
  onPageChange,
  onPageSizeChange,
  onRetry,
  onCreateTicket,
  onViewTicket,
}) {
  const content = ticketsPage?.content || []
  const page = ticketsPage?.page ?? 0
  const size = filters.size ?? 10
  const totalPages = ticketsPage?.totalPages ?? 0
  const totalElements = ticketsPage?.totalElements ?? 0

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.status ||
      filters.priority ||
      filters.categoryId ||
      (filters.dateRange && filters.dateRange !== 'ALL') ||
      filters.fromDate ||
      filters.toDate
  )

  const kpiCards = useMemo(
    () => [
      {
        id: 'all',
        label: 'All Tickets',
        statusValue: '',
        value: stats?.totalTickets ?? 0,
        helper: 'Total requests',
        tone: 'blue',
        icon: <IconTicket size={20} />,
      },
      {
        id: 'open',
        label: 'Open',
        statusValue: 'OPEN',
        value: stats?.openTickets ?? 0,
        helper: 'Awaiting response',
        tone: 'orange',
        icon: <IconClock size={20} />,
      },
      {
        id: 'progress',
        label: 'In Progress',
        statusValue: 'IN_PROGRESS',
        value: stats?.inProgressTickets ?? 0,
        helper: 'Active review',
        tone: 'purple',
        icon: <IconRefresh size={20} />,
      },
      {
        id: 'resolved',
        label: 'Resolved',
        statusValue: 'RESOLVED',
        value: stats?.resolvedTickets ?? 0,
        helper: 'Completed tickets',
        tone: 'green',
        icon: <IconCheck size={20} />,
      },
    ],
    [stats]
  )

  function handleKpiClick(statusValue) {
    if (!statusValue) {
      onUpdateFilters({ status: '' })
      return
    }
    onUpdateFilters({ status: filters.status === statusValue ? '' : statusValue })
  }

  function handleSortColumn(columnKey) {
    if (filters.sortBy === columnKey) {
      onUpdateFilters({ sortDir: filters.sortDir === 'asc' ? 'desc' : 'asc' })
    } else {
      const defaultDir = columnKey === 'createdAt' || columnKey === 'updatedAt' ? 'desc' : 'asc'
      onUpdateFilters({ sortBy: columnKey, sortDir: defaultDir })
    }
  }

  function handleDatePresetChange(value) {
    if (value === 'CUSTOM') {
      onUpdateFilters({ dateRange: 'CUSTOM' })
      return
    }
    onUpdateFilters({ dateRange: value, fromDate: '', toDate: '' })
  }

  return (
    <div className="cp-mytickets">
      {/* 2. Page Header */}
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <h1 className="cp-page-title">My Tickets</h1>
          <p className="cp-subtitle">Track and manage your support requests in one place.</p>
        </div>
        <button
          type="button"
          className="cp-create-btn"
          onClick={onCreateTicket}
        >
          <IconPlus size={16} aria-hidden="true" />
          <span>Create Ticket</span>
        </button>
      </header>

      {/* 3. Four Interactive Statistic Cards */}
      <section className="cp-kpi-grid" aria-label="Ticket summary statistics">
        {kpiCards.map((card) => {
          const isSelected =
            card.statusValue === ''
              ? filters.status === ''
              : filters.status === card.statusValue
          return (
            <button
              key={card.id}
              type="button"
              aria-label={`${card.label}: ${card.value}`}
              aria-pressed={isSelected}
              className={`cp-kpi-card cp-kpi-card--${card.tone} cp-kpi-btn ${
                isSelected ? 'is-selected' : ''
              }`}
              onClick={() => handleKpiClick(card.statusValue)}
            >
              <span className={`cp-kpi-icon cp-kpi-icon--${card.tone}`} aria-hidden="true">
                {card.icon}
              </span>
              <span className="cp-kpi-body">
                <span className="cp-kpi-label">{card.label}</span>
                <strong className="cp-kpi-value">{card.value}</strong>
                <span className="cp-kpi-helper">{card.helper}</span>
              </span>
            </button>
          )
        })}
      </section>

      {/* 4. Search & Multi-Filter Card */}
      <section className="cp-card cp-filter-card" aria-label="Filter tickets">
        <div className="cp-filter-row">
          <div className="cp-mt-search-wrap">
            <span className="cp-mt-search-icon" aria-hidden="true">
              <IconSearch size={15} />
            </span>
            <input
              type="text"
              className="cp-mt-search-input"
              aria-label="Search tickets by ID or subject"
              placeholder="Search by ticket ID or subject..."
              value={filters.search}
              onChange={(e) => onUpdateFilters({ search: e.target.value })}
            />
            {filters.search && (
              <button
                type="button"
                className="cp-mt-clear-search"
                aria-label="Clear search"
                onClick={() => onUpdateFilters({ search: '' })}
              >
                <IconClose size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            className="cp-filter-select"
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) => onUpdateFilters({ status: e.target.value })}
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>

          <select
            className="cp-filter-select"
            aria-label="Filter by priority"
            value={filters.priority}
            onChange={(e) => onUpdateFilters({ priority: e.target.value })}
          >
            <option value="">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
            <option value="CRITICAL">Critical</option>
          </select>

          <select
            className="cp-filter-select"
            aria-label="Filter by category"
            value={filters.categoryId}
            onChange={(e) => onUpdateFilters({ categoryId: e.target.value })}
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.categoryId} value={cat.categoryId}>
                {cat.categoryName}
              </option>
            ))}
          </select>

          <select
            className="cp-filter-select"
            aria-label="Filter by date range"
            value={filters.dateRange || 'ALL'}
            onChange={(e) => handleDatePresetChange(e.target.value)}
          >
            <option value="ALL">All Time</option>
            <option value="7D">Last 7 Days</option>
            <option value="30D">Last 30 Days</option>
            <option value="90D">Last 90 Days</option>
            <option value="CUSTOM">Custom Range</option>
          </select>
        </div>

        {filters.dateRange === 'CUSTOM' && (
          <div className="cp-custom-dates">
            <label className="cp-date-field">
              <span>From</span>
              <input
                type="date"
                className="cp-date-input"
                aria-label="From date"
                value={filters.fromDate || ''}
                onChange={(e) => onUpdateFilters({ fromDate: e.target.value })}
              />
            </label>
            <label className="cp-date-field">
              <span>To</span>
              <input
                type="date"
                className="cp-date-input"
                aria-label="To date"
                value={filters.toDate || ''}
                onChange={(e) => onUpdateFilters({ toDate: e.target.value })}
              />
            </label>
          </div>
        )}

        <div className="cp-filter-meta">
          <span className="cp-match-count">
            <strong>{totalElements}</strong> matching ticket{totalElements === 1 ? '' : 's'}
          </span>
          <button
            type="button"
            className="cp-clear-filters-btn"
            disabled={!hasActiveFilters}
            onClick={onClearFilters}
          >
            Clear All Filters
          </button>
        </div>
      </section>

      {/* 5, 6, 7, 9. Ticket Table, States & Pagination */}
      <section className="cp-card" aria-label="Support tickets table">
        {loading ? (
          <div style={{ padding: '18px 20px' }}>
            <LoadingState label="Loading tickets..." rows={5} />
          </div>
        ) : loadError && content.length === 0 ? (
          <div className="ui-state-box" role="alert">
            <div className="ui-state-icon ui-state-icon--error">
              <IconAlert size={20} />
            </div>
            <h4>Unable to load tickets</h4>
            <p>{loadError}</p>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              <IconRefresh size={14} />
              Retry
            </Button>
          </div>
        ) : content.length === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              title="No matching tickets found"
              description="Try adjusting your search or filters."
              action={
                <Button variant="secondary" size="sm" onClick={onClearFilters}>
                  Clear Filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="No tickets yet"
              description="You haven't submitted any support requests."
              action={
                <Button variant="primary" size="sm" onClick={onCreateTicket}>
                  <IconPlus size={14} />
                  Create Ticket
                </Button>
              }
            />
          )
        ) : (
          <div className="cp-mt-table-wrap">
            <table className="cp-mt-table">
              <thead>
                <tr>
                  <th aria-sort={getAriaSort(filters.sortBy, filters.sortDir, 'ticketId')}>
                    <SortHeaderButton
                      columnKey="ticketId"
                      label="Ticket ID"
                      sortBy={filters.sortBy}
                      sortDir={filters.sortDir}
                      onSort={handleSortColumn}
                    />
                  </th>
                  <th>Subject</th>
                  <th>Category</th>
                  <th aria-sort={getAriaSort(filters.sortBy, filters.sortDir, 'priority')}>
                    <SortHeaderButton
                      columnKey="priority"
                      label="Priority"
                      sortBy={filters.sortBy}
                      sortDir={filters.sortDir}
                      onSort={handleSortColumn}
                    />
                  </th>
                  <th aria-sort={getAriaSort(filters.sortBy, filters.sortDir, 'status')}>
                    <SortHeaderButton
                      columnKey="status"
                      label="Status"
                      sortBy={filters.sortBy}
                      sortDir={filters.sortDir}
                      onSort={handleSortColumn}
                    />
                  </th>
                  <th>Agent</th>
                  <th aria-sort={getAriaSort(filters.sortBy, filters.sortDir, 'createdAt')}>
                    <SortHeaderButton
                      columnKey="createdAt"
                      label="Created"
                      sortBy={filters.sortBy}
                      sortDir={filters.sortDir}
                      onSort={handleSortColumn}
                    />
                  </th>
                  <th aria-sort={getAriaSort(filters.sortBy, filters.sortDir, 'updatedAt')}>
                    <SortHeaderButton
                      columnKey="updatedAt"
                      label="Updated"
                      sortBy={filters.sortBy}
                      sortDir={filters.sortDir}
                      onSort={handleSortColumn}
                    />
                  </th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {content.map((ticket) => {
                  const statusMeta = STATUS_BADGE_MAP[
                    String(ticket.status || 'OPEN').toUpperCase()
                  ] || { label: ticket.status || 'Open', className: 'cp-mt-status--closed' }
                  const priorityMeta = PRIORITY_BADGE_MAP[
                    String(ticket.priority || 'MEDIUM').toUpperCase()
                  ] || { label: ticket.priority || 'Medium', className: 'cp-mt-priority--low' }

                  return (
                    <tr key={ticket.ticketId}>
                      <td>#{ticket.ticketId}</td>
                      <td>
                        <button
                          type="button"
                          className="cp-mt-subject-btn"
                          title={ticket.subject}
                          onClick={() => onViewTicket(ticket.ticketId)}
                        >
                          {ticket.subject}
                        </button>
                      </td>
                      <td>{ticket.categoryName || 'General'}</td>
                      <td>
                        <span className={`cp-mt-badge ${priorityMeta.className}`}>
                          {priorityMeta.label}
                        </span>
                      </td>
                      <td>
                        <span className={`cp-mt-badge ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td>
                        {ticket.assignedAgentName ? (
                          <span className="cp-mt-agent-cell">
                            <span className="cp-mt-agent-avatar" aria-hidden="true">
                              {getAgentInitials(ticket.assignedAgentName)}
                            </span>
                            <span>{ticket.assignedAgentName}</span>
                          </span>
                        ) : (
                          <span className="cp-mt-unassigned">Unassigned</span>
                        )}
                      </td>
                      <td className="cp-mt-date-cell" title={formatFullDateTime(ticket.createdAt)}>
                        {formatShortDateTime(ticket.createdAt)}
                      </td>
                      <td
                        className="cp-mt-date-cell"
                        title={formatFullDateTime(ticket.updatedAt || ticket.createdAt)}
                      >
                        {formatShortDateTime(ticket.updatedAt || ticket.createdAt)}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="cp-view-details-btn"
                          onClick={() => onViewTicket(ticket.ticketId)}
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="cp-pagination-bar">
          <span className="cp-pagination-summary">
            Page <strong>{page + 1}</strong> of <strong>{Math.max(1, totalPages)}</strong> ·{' '}
            {totalElements} matching ticket{totalElements === 1 ? '' : 's'}
          </span>

          <div className="cp-pagination-controls">
            <label className="cp-page-size-label">
              <span>Rows</span>
              <select
                className="cp-page-size-select"
                aria-label="Rows per page"
                value={size}
                onChange={(e) => onPageSizeChange(Number(e.target.value))}
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            <div className="cp-page-nav-btns">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 0 || loading}
                onClick={() => onPageChange(page - 1)}
              >
                <IconChevronLeft size={14} />
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page + 1 >= totalPages || loading}
                onClick={() => onPageChange(page + 1)}
              >
                Next
                <IconChevronRight size={14} />
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
