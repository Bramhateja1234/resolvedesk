import { useEffect, useMemo, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { formatRelativeTime } from '../../utils/notifications'
import { Button } from '../ui/Button'
import {
  Alert,
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
} from '../ui/Feedback'
import { SearchInput, Select } from '../ui/FormControls'
import {
  IconCheckSquare,
  IconInbox,
  IconRefresh,
  IconShield,
  IconUsers,
} from '../ui/Icons'
import { PaginationControls, Table } from '../ui/Navigation'
import { ConfirmDialog } from '../ui/Overlay'
import { Avatar, Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'URGENT']
const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const ASSIGNMENT_STATUSES = ['ASSIGNED', 'IN_PROGRESS', 'REASSIGNED', 'COMPLETED', 'CANCELLED']

const WORKLOAD_SEGMENTS = [
  { key: 'openCount', label: 'Open', color: '#3B82F6' },
  { key: 'inProgressCount', label: 'In Progress', color: '#F59E0B' },
  { key: 'resolvedCount', label: 'Resolved', color: '#10B981' },
  { key: 'closedCount', label: 'Closed', color: '#94A3B8' },
]

function formatShortDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString()
}

function getAssignmentTone(status) {
  switch (String(status || '').toUpperCase()) {
    case 'REASSIGNED':
      return 'warning'
    case 'COMPLETED':
      return 'success'
    case 'CANCELLED':
      return 'neutral'
    default:
      return 'brand'
  }
}

export function AdminAssignmentsPage({
  categories = [],
  onSelectTicket,
  onAssignmentsChanged,
}) {
  const { showToast } = useToast()

  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState(false)
  const [workload, setWorkload] = useState([])
  const [workloadLoading, setWorkloadLoading] = useState(true)
  const [workloadError, setWorkloadError] = useState('')

  // Queue state (Unassigned default, or All/Reassign mode)
  const [queueMode, setQueueMode] = useState('unassigned')
  const [queueSearchInput, setQueueSearchInput] = useState('')
  const [queueFilters, setQueueFilters] = useState({
    search: '',
    status: '',
    priority: '',
    categoryId: '',
    assignedAgentId: '',
    page: 0,
    size: 8,
  })
  const [queuePage, setQueuePage] = useState({
    content: [],
    page: 0,
    size: 8,
    totalPages: 0,
    totalElements: 0,
  })
  const [queueLoading, setQueueLoading] = useState(true)
  const [queueError, setQueueError] = useState('')
  const [pendingAgentByTicket, setPendingAgentByTicket] = useState({})

  // Assignment history state (server-side GET /api/assignments/paged)
  const [histSearchInput, setHistSearchInput] = useState('')
  const [histFilters, setHistFilters] = useState({
    search: '',
    agentId: '',
    assignmentStatus: '',
    ticketStatus: '',
    priority: '',
    categoryId: '',
    page: 0,
    size: 10,
  })
  const [histPage, setHistPage] = useState({
    content: [],
    page: 0,
    size: 10,
    totalPages: 0,
    totalElements: 0,
  })
  const [histLoading, setHistLoading] = useState(true)
  const [histError, setHistError] = useState('')

  const [refreshTick, setRefreshTick] = useState(0)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmState, setConfirmState] = useState(null)
  const [busy, setBusy] = useState(false)

  // Debounce queue search
  useEffect(() => {
    const trimmed = queueSearchInput.trim()
    if (trimmed === queueFilters.search) return undefined
    const t = window.setTimeout(() => {
      setQueueLoading(true)
      setQueueFilters((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 220)
    return () => window.clearTimeout(t)
  }, [queueSearchInput, queueFilters.search])

  // Debounce history search
  useEffect(() => {
    const trimmed = histSearchInput.trim()
    if (trimmed === histFilters.search) return undefined
    const t = window.setTimeout(() => {
      setHistLoading(true)
      setHistFilters((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 220)
    return () => window.clearTimeout(t)
  }, [histSearchInput, histFilters.search])

  // Load KPI stats + agent workload
  useEffect(() => {
    let cancelled = false
    async function loadSummaryAndWorkload() {
      setWorkloadLoading(true)
      setWorkloadError('')
      const [statsRes, workloadRes] = await Promise.allSettled([
        api.get('/dashboard/statistics'),
        api.get('/dashboard/agent-workload'),
      ])
      if (cancelled) return

      if (statsRes.status === 'fulfilled' && statsRes.value.data && !Array.isArray(statsRes.value.data) && typeof statsRes.value.data.totalTickets === 'number') {
        setStats(statsRes.value.data)
        setStatsError(false)
      } else {
        setStats(null)
        setStatsError(true)
      }

      if (workloadRes.status === 'fulfilled' && Array.isArray(workloadRes.value.data)) {
        setWorkload(workloadRes.value.data)
      } else {
        setWorkload([])
        setWorkloadError(
          workloadRes.status === 'rejected'
            ? getApiError(workloadRes.reason, 'Unable to load agent workload')
            : 'Unable to load agent workload'
        )
      }
      setWorkloadLoading(false)
    }
    loadSummaryAndWorkload()
    return () => {
      cancelled = true
    }
  }, [refreshTick])

  // Load server-side ticket assignment queue
  useEffect(() => {
    let cancelled = false
    async function loadQueue() {
      setQueueLoading(true)
      setQueueError('')
      const params = {
        page: queueFilters.page,
        size: queueFilters.size,
        sortBy: 'createdAt',
        sortDir: 'desc',
      }
      if (queueFilters.search) params.search = queueFilters.search
      if (queueFilters.status) params.status = queueFilters.status
      if (queueFilters.priority) params.priority = queueFilters.priority
      if (queueFilters.categoryId) params.categoryId = Number(queueFilters.categoryId)
      if (queueMode === 'unassigned') {
        params.unassignedOnly = true
      } else if (queueFilters.assignedAgentId) {
        params.assignedAgentId = Number(queueFilters.assignedAgentId)
      }

      try {
        const { data } = await api.get('/tickets/paged', { params })
        if (!cancelled) {
          if (data && !Array.isArray(data) && Array.isArray(data.content)) {
            setQueuePage(data)
          } else {
            setQueuePage({ content: [], page: 0, size: queueFilters.size, totalPages: 0, totalElements: 0 })
          }
        }
      } catch (err) {
        if (!cancelled) {
          setQueueError(getApiError(err, 'Unable to load ticket queue'))
        }
      } finally {
        if (!cancelled) setQueueLoading(false)
      }
    }
    loadQueue()
    return () => {
      cancelled = true
    }
  }, [queueMode, queueFilters, refreshTick])

  // Load server-side assignment history
  useEffect(() => {
    let cancelled = false
    async function loadHistory() {
      setHistLoading(true)
      setHistError('')
      const params = {
        page: histFilters.page,
        size: histFilters.size,
      }
      if (histFilters.search) params.search = histFilters.search
      if (histFilters.agentId) params.agentId = Number(histFilters.agentId)
      if (histFilters.assignmentStatus) params.assignmentStatus = histFilters.assignmentStatus
      if (histFilters.ticketStatus) params.ticketStatus = histFilters.ticketStatus
      if (histFilters.priority) params.priority = histFilters.priority
      if (histFilters.categoryId) params.categoryId = Number(histFilters.categoryId)

      try {
        const { data } = await api.get('/assignments/paged', { params })
        if (!cancelled) {
          if (data && !Array.isArray(data) && Array.isArray(data.content)) {
            setHistPage(data)
          } else {
            setHistPage({ content: [], page: 0, size: histFilters.size, totalPages: 0, totalElements: 0 })
          }
        }
      } catch (err) {
        if (!cancelled) {
          setHistError(getApiError(err, 'Unable to load assignment history'))
        }
      } finally {
        if (!cancelled) setHistLoading(false)
      }
    }
    loadHistory()
    return () => {
      cancelled = true
    }
  }, [histFilters, refreshTick])

  const eligibleAgents = useMemo(
    () => workload.filter((a) => a.active),
    [workload]
  )

  const totalActiveLoad = useMemo(
    () => eligibleAgents.reduce((sum, a) => sum + (Number(a.openCount) || 0) + (Number(a.inProgressCount) || 0), 0),
    [eligibleAgents]
  )

  const avgWorkload = eligibleAgents.length > 0
    ? (totalActiveLoad / eligibleAgents.length).toFixed(1)
    : null

  const assignedTicketsCount = stats
    ? Math.max(0, (stats.totalTickets || 0) - (stats.unassignedTickets || 0))
    : null

  const maxWorkloadBar = useMemo(
    () =>
      Math.max(
        1,
        ...workload.map(
          (a) =>
            (Number(a.openCount) || 0) +
            (Number(a.inProgressCount) || 0) +
            (Number(a.resolvedCount) || 0) +
            (Number(a.closedCount) || 0)
        )
      ),
    [workload]
  )

  function handleRefreshAll() {
    setActionError('')
    setRefreshTick((t) => t + 1)
  }

  function promptAssignOrReassign(ticket, targetAgentIdStr) {
    if (!targetAgentIdStr || busy) return
    const targetAgentId = Number(targetAgentIdStr)
    const targetAgent = eligibleAgents.find((a) => a.userId === targetAgentId || a.agentId === targetAgentId)
    if (!targetAgent) {
      setActionError('Selected user is not an active eligible support agent.')
      return
    }
    if (ticket.assignedAgentId === targetAgentId) return

    const activeLoad = (Number(targetAgent.openCount) || 0) + (Number(targetAgent.inProgressCount) || 0)
    const isReassign = Boolean(ticket.assignedAgentId)

    setConfirmState({
      title: isReassign ? 'Confirm Ticket Reassignment' : 'Confirm Ticket Assignment',
      ticketLabel: `#${ticket.ticketId} — ${ticket.subject}`,
      currentAgent: ticket.assignedAgentName || 'Unassigned',
      newAgent: `${targetAgent.agentName} (${activeLoad} active ticket${activeLoad === 1 ? '' : 's'})`,
      isReassign,
      movesToInProgress: String(ticket.status).toUpperCase() === 'OPEN',
      confirmLabel: isReassign ? 'Confirm Reassign' : 'Confirm Assign',
      run: async () => {
        await api.post('/assignments', {
          ticketId: Number(ticket.ticketId),
          agentId: targetAgentId,
        })
        const msg = `Ticket #${ticket.ticketId} ${isReassign ? 'reassigned' : 'assigned'} to ${targetAgent.agentName}.`
        setNotice(msg)
        showToast(msg)
        setPendingAgentByTicket((prev) => {
          const next = { ...prev }
          delete next[ticket.ticketId]
          return next
        })
      },
    })
  }

  async function executeConfirmedAssignment() {
    if (!confirmState || busy) return
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      await confirmState.run()
      setConfirmState(null)
      setRefreshTick((t) => t + 1)
      onAssignmentsChanged?.()
    } catch (err) {
      setActionError(getApiError(err, 'Unable to update ticket assignment'))
      setConfirmState(null)
    } finally {
      setBusy(false)
    }
  }

  const queueHasFilters = Boolean(
    queueSearchInput.trim() || queueFilters.status || queueFilters.priority || queueFilters.categoryId || queueFilters.assignedAgentId
  )
  const histHasFilters = Boolean(
    histSearchInput.trim() || histFilters.agentId || histFilters.assignmentStatus || histFilters.ticketStatus || histFilters.priority || histFilters.categoryId
  )

  const kpiCards = [
    {
      id: 'assigned',
      label: 'Total Assigned Tickets',
      value: assignedTicketsCount !== null ? assignedTicketsCount : statsError ? 'Unavailable' : '—',
      sub: stats ? 'Assigned to agents' : 'Count unavailable',
      tone: 'blue',
      icon: <IconCheckSquare size={17} />,
    },
    {
      id: 'unassigned',
      label: 'Unassigned Tickets',
      value: stats ? stats.unassignedTickets : statsError ? 'Unavailable' : '—',
      sub: stats ? 'Awaiting agent assignment' : 'Count unavailable',
      tone: 'red',
      icon: <IconInbox size={17} />,
    },
    {
      id: 'active-agents',
      label: 'Active Agents',
      value: !workloadLoading && !workloadError ? eligibleAgents.length : workloadError ? 'Unavailable' : '—',
      sub: workloadError ? 'Workload unavailable' : `${workload.length} total agent account${workload.length === 1 ? '' : 's'}`,
      tone: 'green',
      icon: <IconShield size={17} />,
    },
    {
      id: 'avg-load',
      label: 'Average Agent Workload',
      value: workloadError ? 'Unavailable' : avgWorkload !== null ? avgWorkload : '—',
      sub: workloadError ? 'Workload unavailable' : 'Active tickets per active agent',
      tone: 'amber',
      icon: <IconUsers size={17} />,
    },
  ]

  return (
    <div className="aap-root" aria-label="Assignments Management">
      {/* Page Header */}
      <header className="aap-header">
        <div className="aap-header-copy">
          <h1 className="aap-title">Assignments Management</h1>
          <p className="aap-subtitle">
            Balance agent workload, assign open requests, and track assignment history.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleRefreshAll}
          disabled={workloadLoading || queueLoading || histLoading}
        >
          <IconRefresh size={14} />
          Refresh
        </Button>
      </header>

      {actionError && <Alert variant="error">{actionError}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {/* 4 KPI Cards */}
      <section className="aap-kpi-grid" aria-label="Assignment summary metrics">
        {kpiCards.map((card) => (
          <article key={card.id} className={`aap-kpi-card is-${card.tone}`}>
            <div className="aap-kpi-top">
              <span className="aap-kpi-label">{card.label}</span>
              <span className={`aap-kpi-icon is-${card.tone}`} aria-hidden="true">
                {card.icon}
              </span>
            </div>
            <strong className={`aap-kpi-value ${typeof card.value === 'string' && card.value.length > 4 ? 'is-text' : ''}`}>
              {card.value}
            </strong>
            <span className="aap-kpi-sub">{card.sub}</span>
          </article>
        ))}
      </section>

      {/* Agent Workload Section + Rounded Stacked Distribution Chart */}
      <Card>
        <div className="aap-card-head">
          <div>
            <h2>Agent Workload Distribution</h2>
            <p>Account status reflects enabled login state and is never inferred from ticket volume.</p>
          </div>
          <div className="aap-legend" aria-label="Workload legend">
            {WORKLOAD_SEGMENTS.map((seg) => (
              <span key={seg.key}>
                <i style={{ background: seg.color }} aria-hidden="true" />
                {seg.label}
              </span>
            ))}
          </div>
        </div>

        {workloadLoading ? (
          <div className="aap-state-pad"><LoadingState label="Loading agent workload..." rows={3} /></div>
        ) : workloadError ? (
          <div className="aap-state-pad"><ErrorState message={workloadError} onRetry={handleRefreshAll} /></div>
        ) : workload.length === 0 ? (
          <div className="aap-state-pad">
            <EmptyState
              icon={<IconUsers size={20} />}
              title="No support agents configured"
              description="Promote a customer account to AGENT in User Management to enable ticket assignments."
            />
          </div>
        ) : (
          <div className="aap-workload-layout">
            <ul className="aap-bar-list" aria-label="Agent workload chart">
              {workload.map((agent) => {
                const activeLoad = (Number(agent.openCount) || 0) + (Number(agent.inProgressCount) || 0)
                return (
                  <li key={agent.agentId} className="aap-bar-row">
                    <div className="aap-bar-label">
                      <strong>{agent.agentName}</strong>
                      <span>{activeLoad} active</span>
                    </div>
                    <div className="aap-bar-track" role="img" aria-label={`${agent.agentName}: ${agent.openCount} open, ${agent.inProgressCount} in progress, ${agent.resolvedCount} resolved, ${agent.closedCount} closed`}>
                      {WORKLOAD_SEGMENTS.map((seg) => {
                        const val = Number(agent[seg.key]) || 0
                        const pct = val > 0 ? (val / maxWorkloadBar) * 100 : 0
                        return val > 0 ? (
                          <span
                            key={seg.key}
                            className="aap-bar-seg"
                            style={{ width: `${pct}%`, background: seg.color }}
                            title={`${seg.label}: ${val}`}
                          />
                        ) : null
                      })}
                    </div>
                  </li>
                )
              })}
            </ul>

            <div className="aap-table-scroll">
              <Table>
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>Email</th>
                    <th>Account</th>
                    <th>Open</th>
                    <th>In Progress</th>
                    <th>Resolved</th>
                    <th>Active Load</th>
                  </tr>
                </thead>
                <tbody>
                  {workload.map((agent) => {
                    const activeLoad = (Number(agent.openCount) || 0) + (Number(agent.inProgressCount) || 0)
                    return (
                      <tr key={agent.agentId}>
                        <td>
                          <div className="aap-agent-cell">
                            <Avatar name={agent.agentName} size="sm" />
                            <strong>{agent.agentName}</strong>
                          </div>
                        </td>
                        <td className="aap-muted">{agent.agentEmail}</td>
                        <td>
                          <Badge tone={agent.active ? 'success' : 'neutral'} dot>
                            {agent.active ? 'ACTIVE' : 'INACTIVE'}
                          </Badge>
                        </td>
                        <td>{agent.openCount}</td>
                        <td>{agent.inProgressCount}</td>
                        <td>{agent.resolvedCount}</td>
                        <td><strong>{activeLoad}</strong></td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </div>
          </div>
        )}
      </Card>

      {/* Unassigned Queue & Reassign Tickets Card */}
      <Card>
        <div className="aap-card-head">
          <div>
            <h2>{queueMode === 'unassigned' ? 'Unassigned Tickets' : 'Assign & Reassign Tickets'}</h2>
            <p>
              {queueMode === 'unassigned'
                ? 'Tickets waiting for an eligible active agent.'
                : 'Search and reassign existing tickets across active support agents.'}
            </p>
          </div>
          <div className="view-switcher" role="group" aria-label="Ticket queue mode">
            <button
              type="button"
              className={queueMode === 'unassigned' ? 'active' : ''}
              aria-pressed={queueMode === 'unassigned'}
              onClick={() => {
                setQueueMode('unassigned')
                setQueueFilters((prev) => ({ ...prev, assignedAgentId: '', status: '', page: 0 }))
              }}
            >
              Unassigned Only
            </button>
            <button
              type="button"
              className={queueMode === 'all' ? 'active' : ''}
              aria-pressed={queueMode === 'all'}
              onClick={() => {
                setQueueMode('all')
                setQueueFilters((prev) => ({ ...prev, page: 0 }))
              }}
            >
              All / Reassign
            </button>
          </div>
        </div>

        <div className="aap-filter-bar">
          <SearchInput
            className="aap-search"
            aria-label="Search assignment queue"
            placeholder="Search #ID, subject or customer..."
            value={queueSearchInput}
            onChange={(e) => setQueueSearchInput(e.target.value)}
          />
          {queueMode === 'all' && (
            <>
              <Select
                size="sm"
                className="aap-select"
                aria-label="Queue filter by agent"
                value={queueFilters.assignedAgentId}
                onChange={(e) => setQueueFilters((prev) => ({ ...prev, assignedAgentId: e.target.value, page: 0 }))}
              >
                <option value="">All agents</option>
                {workload.map((a) => (
                  <option key={a.agentId} value={a.agentId}>{a.agentName}</option>
                ))}
              </Select>
              <Select
                size="sm"
                className="aap-select"
                aria-label="Queue filter by ticket status"
                value={queueFilters.status}
                onChange={(e) => setQueueFilters((prev) => ({ ...prev, status: e.target.value, page: 0 }))}
              >
                <option value="">All ticket statuses</option>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </Select>
            </>
          )}
          <Select
            size="sm"
            className="aap-select"
            aria-label="Queue filter by priority"
            value={queueFilters.priority}
            onChange={(e) => setQueueFilters((prev) => ({ ...prev, priority: e.target.value, page: 0 }))}
          >
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </Select>
          <Select
            size="sm"
            className="aap-select"
            aria-label="Queue filter by category"
            value={queueFilters.categoryId}
            onChange={(e) => setQueueFilters((prev) => ({ ...prev, categoryId: e.target.value, page: 0 }))}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>
            ))}
          </Select>
          {queueHasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setQueueSearchInput('')
                setQueueFilters((prev) => ({ ...prev, search: '', status: '', priority: '', categoryId: '', assignedAgentId: '', page: 0 }))
              }}
            >
              Clear
            </Button>
          )}
        </div>

        {queueLoading ? (
          <div className="aap-state-pad"><LoadingState label="Loading tickets..." rows={4} /></div>
        ) : queueError ? (
          <div className="aap-state-pad"><ErrorState message={queueError} onRetry={handleRefreshAll} /></div>
        ) : queuePage.content.length === 0 ? (
          <div className="aap-state-pad">
            <EmptyState
              icon={<IconInbox size={20} />}
              title={queueMode === 'unassigned' ? 'No unassigned tickets' : 'No tickets match your filters'}
              description={
                queueMode === 'unassigned'
                  ? 'Every matching support ticket is currently assigned to an agent.'
                  : 'Try clearing or broadening your filter selection.'
              }
            />
          </div>
        ) : (
          <>
            <div className="aap-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Subject</th>
                    <th>Customer</th>
                    <th>Priority</th>
                    <th>Category</th>
                    {queueMode === 'all' && <th>Current Agent</th>}
                    <th>Created</th>
                    <th>{queueMode === 'unassigned' ? 'Assign Agent' : 'Reassign Agent'}</th>
                  </tr>
                </thead>
                <tbody>
                  {queuePage.content.map((ticket) => {
                    const selectedAgent = pendingAgentByTicket[ticket.ticketId] ?? ''
                    return (
                      <tr key={ticket.ticketId}>
                        <td className="aap-id">#{ticket.ticketId}</td>
                        <td>
                          <button
                            type="button"
                            className="aap-ticket-link"
                            onClick={() => onSelectTicket?.(ticket.ticketId)}
                          >
                            {ticket.subject}
                          </button>
                          <div className="aap-sub-status"><StatusBadge status={ticket.status} /></div>
                        </td>
                        <td className="aap-muted">{ticket.customerName}</td>
                        <td><PriorityBadge priority={ticket.priority} /></td>
                        <td className="aap-muted">{ticket.categoryName || 'Uncategorized'}</td>
                        {queueMode === 'all' && (
                          <td className="aap-muted">{ticket.assignedAgentName || 'Unassigned'}</td>
                        )}
                        <td className="aap-muted">{formatShortDate(ticket.createdAt)}</td>
                        <td>
                          <div className="aap-assign-controls">
                            <Select
                              size="sm"
                              className="aap-agent-picker"
                              aria-label={`Select agent for ticket ${ticket.ticketId}`}
                              value={selectedAgent}
                              disabled={eligibleAgents.length === 0 || busy}
                              onChange={(e) =>
                                setPendingAgentByTicket((prev) => ({
                                  ...prev,
                                  [ticket.ticketId]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Select active agent...</option>
                              {eligibleAgents.map((a) => {
                                const load = (Number(a.openCount) || 0) + (Number(a.inProgressCount) || 0)
                                return (
                                  <option key={a.agentId} value={a.agentId}>
                                    {a.agentName} ({load} active)
                                  </option>
                                )
                              })}
                            </Select>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={!selectedAgent || busy || Number(selectedAgent) === ticket.assignedAgentId}
                              onClick={() => promptAssignOrReassign(ticket, selectedAgent)}
                            >
                              {ticket.assignedAgentId ? 'Reassign' : 'Assign'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </div>

            {/* Mobile Queue Card List */}
            <div className="aap-mobile-list" role="list">
              {queuePage.content.map((ticket) => {
                const selectedAgent = pendingAgentByTicket[ticket.ticketId] ?? ''
                return (
                  <article key={ticket.ticketId} className="aap-mobile-card" role="listitem">
                    <div className="aap-mobile-top">
                      <button type="button" className="aap-ticket-link" onClick={() => onSelectTicket?.(ticket.ticketId)}>
                        #{ticket.ticketId} {ticket.subject}
                      </button>
                      <PriorityBadge priority={ticket.priority} />
                    </div>
                    <div className="aap-mobile-meta">
                      <span>{ticket.customerName}</span>
                      <span>{ticket.categoryName || 'Uncategorized'}</span>
                      <span>{formatShortDate(ticket.createdAt)}</span>
                    </div>
                    <div className="aap-mobile-assign">
                      <Select
                        size="sm"
                        aria-label={`Select agent for ticket ${ticket.ticketId}`}
                        value={selectedAgent}
                        onChange={(e) => setPendingAgentByTicket((prev) => ({ ...prev, [ticket.ticketId]: e.target.value }))}
                      >
                        <option value="">Select active agent...</option>
                        {eligibleAgents.map((a) => {
                          const load = (Number(a.openCount) || 0) + (Number(a.inProgressCount) || 0)
                          return (
                            <option key={a.agentId} value={a.agentId}>
                              {a.agentName} ({load} active)
                            </option>
                          )
                        })}
                      </Select>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!selectedAgent || busy}
                        onClick={() => promptAssignOrReassign(ticket, selectedAgent)}
                      >
                        {ticket.assignedAgentId ? 'Reassign' : 'Assign'}
                      </Button>
                    </div>
                  </article>
                )
              })}
            </div>

            <PaginationControls
              page={queuePage.page}
              totalPages={queuePage.totalPages}
              totalElements={queuePage.totalElements}
              onPageChange={(nextPage) => setQueueFilters((prev) => ({ ...prev, page: nextPage }))}
            />
          </>
        )}
      </Card>

      {/* Assignment History Card (server-side GET /api/assignments/paged) */}
      <Card>
        <div className="aap-card-head">
          <div>
            <h2>Assignment History</h2>
            <p>Recorded assignment and reassignment audit entries with derived previous agent.</p>
          </div>
        </div>

        <div className="aap-filter-bar">
          <SearchInput
            className="aap-search"
            aria-label="Search assignment history"
            placeholder="Search #ID, subject, customer or agent..."
            value={histSearchInput}
            onChange={(e) => setHistSearchInput(e.target.value)}
          />
          <Select
            size="sm"
            className="aap-select"
            aria-label="History filter by agent"
            value={histFilters.agentId}
            onChange={(e) => setHistFilters((prev) => ({ ...prev, agentId: e.target.value, page: 0 }))}
          >
            <option value="">All agents</option>
            {workload.map((a) => (
              <option key={a.agentId} value={a.agentId}>{a.agentName}</option>
            ))}
          </Select>
          <Select
            size="sm"
            className="aap-select"
            aria-label="History filter by assignment status"
            value={histFilters.assignmentStatus}
            onChange={(e) => setHistFilters((prev) => ({ ...prev, assignmentStatus: e.target.value, page: 0 }))}
          >
            <option value="">All assignment statuses</option>
            {ASSIGNMENT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select
            size="sm"
            className="aap-select"
            aria-label="History filter by ticket status"
            value={histFilters.ticketStatus}
            onChange={(e) => setHistFilters((prev) => ({ ...prev, ticketStatus: e.target.value, page: 0 }))}
          >
            <option value="">All ticket statuses</option>
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          <Select
            size="sm"
            className="aap-select"
            aria-label="History filter by priority"
            value={histFilters.priority}
            onChange={(e) => setHistFilters((prev) => ({ ...prev, priority: e.target.value, page: 0 }))}
          >
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </Select>
          <Select
            size="sm"
            className="aap-select"
            aria-label="History filter by category"
            value={histFilters.categoryId}
            onChange={(e) => setHistFilters((prev) => ({ ...prev, categoryId: e.target.value, page: 0 }))}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.categoryId} value={c.categoryId}>{c.categoryName}</option>
            ))}
          </Select>
          {histHasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setHistSearchInput('')
                setHistFilters({ search: '', agentId: '', assignmentStatus: '', ticketStatus: '', priority: '', categoryId: '', page: 0, size: 10 })
              }}
            >
              Clear filters
            </Button>
          )}
        </div>

        {histLoading ? (
          <div className="aap-state-pad"><LoadingState label="Loading assignment history..." rows={4} /></div>
        ) : histError ? (
          <div className="aap-state-pad"><ErrorState message={histError} onRetry={handleRefreshAll} /></div>
        ) : histPage.content.length === 0 ? (
          <div className="aap-state-pad">
            <EmptyState
              title="No assignment history found"
              description="Assignment and reassignment records will appear here as tickets are assigned."
            />
          </div>
        ) : (
          <>
            <div className="aap-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Previous Agent</th>
                    <th>New Agent</th>
                    <th>Changed By</th>
                    <th>Status</th>
                    <th>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {histPage.content.map((row) => (
                    <tr key={row.assignmentId}>
                      <td>
                        <button
                          type="button"
                          className="aap-ticket-link"
                          onClick={() => row.ticketId && onSelectTicket?.(row.ticketId)}
                        >
                          #{row.ticketId} {row.ticketSubject}
                        </button>
                      </td>
                      <td className="aap-muted">{row.previousAgentName || 'Unassigned'}</td>
                      <td><strong>{row.agentName}</strong></td>
                      <td className="aap-muted">{row.assignedByName || 'System'}</td>
                      <td><Badge tone={getAssignmentTone(row.assignmentStatus)}>{row.assignmentStatus}</Badge></td>
                      <td className="aap-muted">{formatRelativeTime(row.assignedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <div className="aap-mobile-list" role="list">
              {histPage.content.map((row) => (
                <article key={row.assignmentId} className="aap-mobile-card" role="listitem">
                  <div className="aap-mobile-top">
                    <button type="button" className="aap-ticket-link" onClick={() => row.ticketId && onSelectTicket?.(row.ticketId)}>
                      #{row.ticketId} {row.ticketSubject}
                    </button>
                    <Badge tone={getAssignmentTone(row.assignmentStatus)}>{row.assignmentStatus}</Badge>
                  </div>
                  <div className="aap-mobile-meta">
                    <span>{row.previousAgentName || 'Unassigned'} → <strong>{row.agentName}</strong></span>
                    <span>By {row.assignedByName || 'System'}</span>
                    <span>{formatRelativeTime(row.assignedAt)}</span>
                  </div>
                </article>
              ))}
            </div>

            <PaginationControls
              page={histPage.page}
              totalPages={histPage.totalPages}
              totalElements={histPage.totalElements}
              onPageChange={(nextPage) => setHistFilters((prev) => ({ ...prev, page: nextPage }))}
            />
          </>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={
          confirmState
            ? [
                `Ticket: ${confirmState.ticketLabel}.`,
                `Current agent: ${confirmState.currentAgent}.`,
                `New agent: ${confirmState.newAgent}.`,
                confirmState.isReassign
                  ? 'The previous assignment entry will be marked REASSIGNED in assignment history.'
                  : 'A new ASSIGNED entry will be recorded in assignment history.',
                confirmState.movesToInProgress
                  ? 'Because this ticket is currently OPEN, its status will automatically move to IN_PROGRESS.'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')
            : ''
        }
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        busy={busy}
        onConfirm={executeConfirmedAssignment}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  )
}
