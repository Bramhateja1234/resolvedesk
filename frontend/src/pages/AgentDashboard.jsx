import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, getApiError } from '../api/client'
import { AgentAssignedTicketsPage } from '../components/agent/AgentAssignedTicketsPage'
import { AgentCustomersPage } from '../components/agent/AgentCustomersPage'
import { AgentKbArticlePage } from '../components/agent/AgentKbArticlePage'
import { AgentKnowledgeBasePage } from '../components/agent/AgentKnowledgeBasePage'
import { AgentMyTicketsPage } from '../components/agent/AgentMyTicketsPage'
import { AgentNotificationsPage } from '../components/agent/AgentNotificationsPage'
import { AgentPortalShell } from '../components/agent/AgentPortalShell'
import { AgentProfilePage } from '../components/agent/AgentProfilePage'
import { AgentReportsPage } from '../components/agent/AgentReportsPage'
import { AgentSettingsPage } from '../components/agent/AgentSettingsPage'
import { AgentTicketDetailsPage } from '../components/agent/AgentTicketDetailsPage'
import { AgentUnassignedTicketPreviewPage } from '../components/agent/AgentUnassignedTicketPreviewPage'
import { AgentUnassignedTicketsPage } from '../components/agent/AgentUnassignedTicketsPage'
import { TicketDetailModal } from '../components/TicketDetailModal'
import { Button } from '../components/ui/Button'
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
} from '../components/ui/Feedback'
import {
  IconActivity,
  IconAlert,
  IconCalendar,
  IconCheck,
  IconCheckSquare,
  IconClock,
  IconRefresh,
  IconStar,
  IconTicket,
} from '../components/ui/Icons'
import { Table } from '../components/ui/Navigation'
import { Card } from '../components/ui/Surface'
import { useAuth } from '../context/useAuth'
import { formatRelativeTime } from '../utils/notifications'

const STATUS_META = {
  OPEN: { label: 'Open', color: '#3B82F6' },
  IN_PROGRESS: { label: 'In Progress', color: '#D97706' },
  RESOLVED: { label: 'Resolved', color: '#16A34A' },
  CLOSED: { label: 'Closed', color: '#64748B' },
}

function getLocalGreeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatDurationHours(hours) {
  if (typeof hours !== 'number' || Number.isNaN(hours) || hours < 0) return 'Unavailable'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours >= 48) return `${(hours / 24).toFixed(1)} days`
  return `${hours.toFixed(1)} hrs`
}

function formatDate(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

function buildSplinePath(points) {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
  }
  return d
}

function WeeklyTrendChart({ trend = [] }) {
  const [hoverIdx, setHoverIdx] = useState(null)
  const hasActivity = trend.some((pt) => pt.assignedCount > 0 || pt.resolvedCount > 0)

  if (!hasActivity) {
    return (
      <EmptyState
        icon={<IconActivity size={18} />}
        title="No activity in the last 7 days"
        description="Assigned and resolved ticket trends will appear here once events occur."
      />
    )
  }

  const width = 460
  const height = 190
  const padL = 32
  const padR = 16
  const padT = 16
  const padB = 28
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const maxVal = Math.max(
    4,
    ...trend.map((pt) => Math.max(pt.assignedCount || 0, pt.resolvedCount || 0))
  )
  const stepX = trend.length > 1 ? plotW / (trend.length - 1) : 0
  const yOf = (val) => padT + plotH - (val / maxVal) * plotH

  const assignedPts = trend.map((pt, i) => ({ x: padL + i * stepX, y: yOf(pt.assignedCount || 0) }))
  const resolvedPts = trend.map((pt, i) => ({ x: padL + i * stepX, y: yOf(pt.resolvedCount || 0) }))

  const activePoint = hoverIdx != null ? trend[hoverIdx] : null

  return (
    <div className="agd-trend-wrap">
      <svg
        className="agd-trend-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Personal ticket activity trend over the last 7 days"
      >
        {[0, 0.5, 1].map((frac) => {
          const y = padT + plotH * (1 - frac)
          const tick = Math.round(maxVal * frac)
          return (
            <g key={frac}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} stroke="#E2E8F0" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#475569">
                {tick}
              </text>
            </g>
          )
        })}

        <path
          d={buildSplinePath(assignedPts)}
          fill="none"
          stroke="#3B82F6"
          strokeWidth="2.4"
          strokeLinecap="round"
          pathLength="1"
          className="agd-spline"
        />
        <path
          d={buildSplinePath(resolvedPts)}
          fill="none"
          stroke="#16A34A"
          strokeWidth="2.4"
          strokeLinecap="round"
          pathLength="1"
          className="agd-spline"
        />

        {trend.map((pt, i) => {
          const x = padL + i * stepX
          return (
            <g
              key={pt.date}
              tabIndex="0"
              role="button"
              aria-label={`${pt.label}: ${pt.assignedCount} assigned, ${pt.resolvedCount} resolved`}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onFocus={() => setHoverIdx(i)}
              onBlur={() => setHoverIdx(null)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <rect x={x - 16} y={padT} width={32} height={plotH + padB} fill="transparent" />
              <circle
                cx={assignedPts[i].x}
                cy={assignedPts[i].y}
                r={hoverIdx === i ? 5 : 3.5}
                fill="#3B82F6"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle
                cx={resolvedPts[i].x}
                cy={resolvedPts[i].y}
                r={hoverIdx === i ? 5 : 3.5}
                fill="#16A34A"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <text x={x} y={height - 8} textAnchor="middle" fontSize="11" fill="#475569">
                {pt.label}
              </text>
            </g>
          )
        })}
      </svg>

      {activePoint && (
        <div className="agd-tooltip" role="status">
          <strong>{activePoint.label}</strong>
          <span>Assigned: {activePoint.assignedCount}</span>
          <span>Resolved: {activePoint.resolvedCount}</span>
        </div>
      )}

      <div className="agd-legend">
        <span className="agd-legend-item">
          <span className="agd-legend-dot" style={{ background: '#3B82F6' }} />
          Assigned events
        </span>
        <span className="agd-legend-item">
          <span className="agd-legend-dot" style={{ background: '#16A34A' }} />
          Resolved tickets
        </span>
      </div>
    </div>
  )
}

function resolveAgentRoute(pathname) {
  const path = String(pathname || '')
  const ticketMatch = path.match(/^\/agent\/tickets\/([^/]+)\/?$/i)
  if (ticketMatch) {
    const rawId = ticketMatch[1]
    const valid = /^\d+$/.test(rawId) && Number(rawId) > 0
    return {
      tab: 'my-tickets',
      view: 'ticket-details',
      ticketId: valid ? Number(rawId) : null,
      invalidTicketId: !valid,
    }
  }
  const unassignedPreviewMatch = path.match(/^\/agent\/unassigned-tickets\/([^/]+)\/?$/i)
  if (unassignedPreviewMatch) {
    const rawId = unassignedPreviewMatch[1]
    const valid = /^\d+$/.test(rawId) && Number(rawId) > 0
    return {
      tab: 'unassigned-tickets',
      view: 'unassigned-preview',
      ticketId: valid ? Number(rawId) : null,
      invalidTicketId: !valid,
    }
  }
  if (path.toLowerCase().endsWith('/unassigned-tickets')) {
    return { tab: 'unassigned-tickets', view: 'unassigned-tickets', ticketId: null, invalidTicketId: false }
  }
  const kbArticleMatch = path.match(/^\/agent\/knowledge-base\/([^/]+)\/?$/i)
  if (kbArticleMatch) {
    const rawId = kbArticleMatch[1]
    const valid = /^\d+$/.test(rawId) && Number(rawId) > 0
    return {
      tab: 'kb',
      view: 'kb-article',
      articleId: valid ? Number(rawId) : null,
      invalidArticleId: !valid,
      ticketId: null,
      invalidTicketId: false,
    }
  }
  if (path.toLowerCase().endsWith('/knowledge-base')) {
    return { tab: 'kb', view: 'kb', ticketId: null, invalidTicketId: false }
  }
  if (path.toLowerCase().endsWith('/reports')) {
    return { tab: 'reports', view: 'reports', ticketId: null, invalidTicketId: false }
  }
  if (path.toLowerCase().endsWith('/notifications')) {
    return { tab: 'notifications', view: 'notifications', ticketId: null, invalidTicketId: false }
  }
  if (path.toLowerCase().endsWith('/profile')) {
    return { tab: 'profile', view: 'profile', ticketId: null, invalidTicketId: false }
  }
  if (path.toLowerCase().endsWith('/settings')) {
    return { tab: 'settings', view: 'settings', ticketId: null, invalidTicketId: false }
  }
  if (path.toLowerCase().endsWith('/customers')) {
    return { tab: 'customers', view: 'customers', ticketId: null, invalidTicketId: false }
  }
  if (path.toLowerCase().endsWith('/assigned-tickets')) {
    return { tab: 'assigned-tickets', view: 'assigned-tickets', ticketId: null, invalidTicketId: false }
  }
  if (path.toLowerCase().endsWith('/my-tickets')) {
    return { tab: 'my-tickets', view: 'my-tickets', ticketId: null, invalidTicketId: false }
  }
  return { tab: 'dashboard', view: 'dashboard', ticketId: null, invalidTicketId: false }
}

export function AgentDashboard() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const route = resolveAgentRoute(location.pathname)
  const activeTab = route.tab
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search])
  const customerFilterIdRaw = searchParams.get('customerId') || ''
  const customerFilterId = /^\d+$/.test(customerFilterIdRaw) && Number(customerFilterIdRaw) > 0
    ? Number(customerFilterIdRaw)
    : null
  const customerFilterName = searchParams.get('customerName') || ''
  const [myTicketsRefreshVersion, setMyTicketsRefreshVersion] = useState(0)

  const [dashboard, setDashboard] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)
  const inFlightRef = useRef(false)

  // Persisted notifications for topbar bell (same API contract as Customer Portal)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)

  // Optional ticket detail modal when inspecting a ticket from Dashboard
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

  const [selectedTicketId, setSelectedTicketId] = useState(null)
  const [agents, setAgents] = useState([])
  const [categories, setCategories] = useState([])
  const [portalTheme, setPortalTheme] = useState('LIGHT')

  const agentName = user?.name || 'Agent'
  const firstName = String(agentName).trim().split(/\s+/)[0] || 'Agent'
  const [todayLabel] = useState(() =>
    new Date().toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  )

  useEffect(() => {
    let cancelled = false
    async function loadDashboard() {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const [dashRes, notifRes, sumRes, agRes, catRes] = await Promise.allSettled([
          api.get('/dashboard/agent'),
          api.get('/notifications/agent', { params: { page: 0, size: 5 } }),
          api.get('/notifications/agent/unread-count'),
          api.get('/users/agents'),
          api.get('/categories'),
        ])
        if (cancelled) return

        if (dashRes.status === 'fulfilled' && dashRes.value.data?.kpi) {
          setDashboard(dashRes.value.data)
          setError('')
        } else {
          setError(
            dashRes.status === 'rejected'
              ? getApiError(dashRes.reason, 'Unable to load agent dashboard')
              : 'Unable to parse agent dashboard data.'
          )
        }

        if (notifRes.status === 'fulfilled' && Array.isArray(notifRes.value.data?.content)) {
          setNotifications(
            notifRes.value.data.content.map((n) => ({
              id: `notif-${n.notificationId}`,
              notificationId: n.notificationId,
              ticketId: n.ticketId,
              title: n.title || 'Ticket update',
              description: n.message || '',
              timestamp: n.createdAt,
              tone:
                n.eventType === 'TICKET_RESOLVED' || n.eventType === 'FEEDBACK_SUBMITTED'
                  ? 'success'
                  : n.eventType === 'TICKET_ASSIGNED'
                    ? 'info'
                    : 'brand',
              read: Boolean(n.read),
            }))
          )
        }
        if (sumRes.status === 'fulfilled' && typeof sumRes.value.data?.unreadCount === 'number') {
          setUnreadCount(sumRes.value.data.unreadCount)
        }
        if (agRes.status === 'fulfilled' && Array.isArray(agRes.value.data)) {
          setAgents(agRes.value.data)
        }
        if (catRes.status === 'fulfilled' && Array.isArray(catRes.value.data)) {
          setCategories(catRes.value.data)
        }
      } finally {
        inFlightRef.current = false
        if (!cancelled) setLoading(false)
      }
    }
    loadDashboard()
    return () => {
      cancelled = true
    }
  }, [refreshTick])

  const handleRefresh = useCallback(() => {
    if (inFlightRef.current) return
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
    setMyTicketsRefreshVersion((v) => v + 1)
  }, [])

  const handleTabChange = useCallback(
    (nextTab) => {
      if (nextTab === 'my-tickets') {
        navigate('/agent/my-tickets')
      } else if (nextTab === 'assigned-tickets') {
        navigate('/agent/assigned-tickets')
      } else if (nextTab === 'unassigned-tickets') {
        navigate('/agent/unassigned-tickets')
      } else if (nextTab === 'customers') {
        navigate('/agent/customers')
      } else if (nextTab === 'kb') {
        navigate('/agent/knowledge-base')
      } else if (nextTab === 'reports') {
        navigate('/agent/reports')
      } else if (nextTab === 'notifications') {
        navigate('/agent/notifications')
      } else if (nextTab === 'profile') {
        navigate('/agent/profile')
      } else if (nextTab === 'settings') {
        navigate('/agent/settings')
      } else if (nextTab === 'dashboard') {
        navigate('/agent')
      }
    },
    [navigate]
  )

  async function handleSelectNotification(item) {
    if (item?.notificationId && !item.read) {
      try {
        await api.patch(`/notifications/agent/${item.notificationId}/read`)
        setNotifications((prev) =>
          prev.map((n) => (n.notificationId === item.notificationId ? { ...n, read: true } : n))
        )
        setUnreadCount((c) => Math.max(0, c - 1))
      } catch {
        // Non-blocking bell read error
      }
    }
    if (item?.ticketId) {
      navigate(`/agent/tickets/${item.ticketId}`)
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.patch('/notifications/agent/read-all')
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      setUnreadCount(0)
    } catch {
      // Non-blocking
    }
  }

  const kpi = dashboard?.kpi
  const kpiCards = [
    {
      key: 'assigned',
      label: 'My Assigned Tickets',
      tone: 'blue',
      icon: <IconTicket size={16} />,
      value: kpi ? String(kpi.assignedTickets) : '—',
      sub: 'Total currently assigned to you',
    },
    {
      key: 'open',
      label: 'Open Tickets',
      tone: 'sky',
      icon: <IconAlert size={16} />,
      value: kpi ? String(kpi.openTickets) : '—',
      sub: 'Awaiting initial progress',
    },
    {
      key: 'in-progress',
      label: 'In-Progress Tickets',
      tone: 'amber',
      icon: <IconActivity size={16} />,
      value: kpi ? String(kpi.inProgressTickets) : '—',
      sub: 'Actively being handled',
    },
    {
      key: 'resolved',
      label: 'Resolved Tickets',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: kpi ? String(kpi.resolvedTickets) : '—',
      sub: 'Marked resolved by support',
    },
    {
      key: 'overdue',
      label: 'Overdue Tickets',
      tone: 'red',
      icon: <IconClock size={16} />,
      value: kpi?.overdueSupported && kpi.overdueTickets != null ? String(kpi.overdueTickets) : 'Unavailable',
      muted: !kpi?.overdueSupported,
      sub: kpi?.overdueSupported ? 'Past configured SLA due date' : 'No SLA/due-date field in schema',
    },
    {
      key: 'response-time',
      label: 'Average Response Time',
      tone: 'purple',
      icon: <IconClock size={16} />,
      value: kpi?.avgResponseHours != null ? formatDurationHours(kpi.avgResponseHours) : 'Unavailable',
      muted: kpi?.avgResponseHours == null,
      sub:
        kpi?.responseSampleCount > 0
          ? `Public agent replies (${kpi.responseSampleCount} tickets)`
          : 'No public agent replies recorded',
    },
    {
      key: 'resolution-time',
      label: 'Average Resolution Time',
      tone: 'blue',
      icon: <IconCheckSquare size={16} />,
      value: kpi?.avgResolutionHours != null ? formatDurationHours(kpi.avgResolutionHours) : 'Unavailable',
      muted: kpi?.avgResolutionHours == null,
      sub:
        kpi?.resolutionSampleCount > 0
          ? `Mean resolve duration (${kpi.resolutionSampleCount} tickets)`
          : 'No valid resolution timestamps yet',
    },
    {
      key: 'csat',
      label: 'Customer Satisfaction',
      tone: 'green',
      icon: <IconStar size={16} />,
      value:
        kpi?.customerSatisfactionRating != null
          ? `${kpi.customerSatisfactionRating} / 5`
          : 'No ratings yet',
      muted: kpi?.customerSatisfactionRating == null,
      sub:
        kpi?.customerRatingCount > 0
          ? `Based on ${kpi.customerRatingCount} customer rating${kpi.customerRatingCount === 1 ? '' : 's'}`
          : 'No feedback submitted yet',
    },
  ]

  const searchableTickets = useMemo(() => {
    const map = new Map()
    for (const t of dashboard?.recentTickets || []) map.set(t.ticketId, t)
    for (const t of dashboard?.attentionTickets || []) map.set(t.ticketId, t)
    return Array.from(map.values())
  }, [dashboard])

  const statusTotal = (dashboard?.statusDistribution || []).reduce((sum, b) => sum + (b.count || 0), 0)

  const readNotificationIds = useMemo(
    () => notifications.filter((n) => n.read).map((n) => n.id),
    [notifications]
  )

  return (
    <AgentPortalShell
      activeTab={activeTab}
      onTabChange={handleTabChange}
      breadcrumbItems={
        route.view === 'ticket-details'
          ? ['Agent', 'My Tickets', route.ticketId ? `Ticket #${route.ticketId}` : 'Ticket Details']
          : route.view === 'unassigned-preview'
            ? ['Agent', 'Unassigned Tickets', route.ticketId ? `Ticket #${route.ticketId} (Preview)` : 'Preview']
            : route.view === 'kb-article'
              ? ['Agent', 'Knowledge Base', route.articleId ? `Article #${route.articleId}` : 'Article']
              : undefined
      }
      searchableTickets={searchableTickets}
      notifications={notifications}
      readNotificationIds={readNotificationIds}
      unreadNotificationCount={unreadCount}
      onMarkAllNotificationsRead={handleMarkAllRead}
      onSelectNotification={handleSelectNotification}
      onViewAllNotifications={() => navigate('/agent/notifications')}
      onQuickRefresh={handleRefresh}
      refreshing={loading}
      compact={portalTheme === 'COMPACT'}
      onOpenTicket={(id) => navigate(`/agent/tickets/${id}`)}
    >
      {route.view === 'ticket-details' ? (
        <AgentTicketDetailsPage
          key={route.ticketId ? `ticket-${route.ticketId}` : 'ticket-invalid'}
          ticketId={route.ticketId}
          invalidTicketId={route.invalidTicketId}
          onBack={() => navigate('/agent/my-tickets')}
          onOpenTicket={(id) => navigate(`/agent/tickets/${id}`)}
        />
      ) : route.view === 'unassigned-preview' ? (
        <AgentUnassignedTicketPreviewPage
          key={route.ticketId ? `preview-${route.ticketId}` : 'preview-invalid'}
          ticketId={route.ticketId}
          invalidTicketId={route.invalidTicketId}
          onBack={() => navigate('/agent/unassigned-tickets')}
          onClaimSuccess={(claimedId) => {
            setRefreshTick((t) => t + 1)
            setMyTicketsRefreshVersion((v) => v + 1)
            navigate(`/agent/tickets/${claimedId}`)
          }}
        />
      ) : route.view === 'unassigned-tickets' ? (
        <AgentUnassignedTicketsPage
          categories={categories}
          onPreviewTicket={(id) => navigate(`/agent/unassigned-tickets/${id}`)}
          onViewTicket={(id) => navigate(`/agent/tickets/${id}`)}
          onTicketClaimed={() => {
            setRefreshTick((t) => t + 1)
            setMyTicketsRefreshVersion((v) => v + 1)
          }}
        />
      ) : route.view === 'kb-article' ? (
        <AgentKbArticlePage
          key={route.articleId ? `kb-${route.articleId}` : 'kb-invalid'}
          articleId={route.articleId}
          invalidArticleId={route.invalidArticleId}
          onBack={() => navigate('/agent/knowledge-base')}
        />
      ) : route.view === 'kb' ? (
        <AgentKnowledgeBasePage
          categories={categories}
          onOpenArticle={(id) => navigate(`/agent/knowledge-base/${id}`)}
        />
      ) : route.view === 'reports' ? (
        <AgentReportsPage refreshVersion={myTicketsRefreshVersion} />
      ) : route.view === 'notifications' ? (
        <AgentNotificationsPage
          refreshVersion={myTicketsRefreshVersion}
          onOpenTicket={(id) => navigate(`/agent/tickets/${id}`)}
          onUnreadCountChange={setUnreadCount}
        />
      ) : route.view === 'profile' ? (
        <AgentProfilePage refreshVersion={myTicketsRefreshVersion} />
      ) : route.view === 'settings' ? (
        <AgentSettingsPage
          onNavigateNotifications={() => navigate('/agent/notifications')}
          onThemeChange={setPortalTheme}
        />
      ) : route.view === 'customers' ? (
        <AgentCustomersPage
          refreshVersion={myTicketsRefreshVersion}
          onViewCustomerTickets={(cust) => {
            const params = new URLSearchParams({ customerId: String(cust.customerId) })
            if (cust.customerName) params.set('customerName', cust.customerName)
            navigate(`/agent/assigned-tickets?${params.toString()}`)
          }}
        />
      ) : route.view === 'assigned-tickets' ? (
        <AgentAssignedTicketsPage
          key={`assigned-${customerFilterId || 'all'}`}
          categories={categories}
          refreshVersion={myTicketsRefreshVersion}
          initialCustomerId={customerFilterId}
          initialCustomerName={customerFilterName}
          onClearCustomerFilter={() => navigate('/agent/assigned-tickets', { replace: true })}
          onViewTicket={(id) => navigate(`/agent/tickets/${id}`)}
        />
      ) : route.view === 'my-tickets' ? (
        <AgentMyTicketsPage
          categories={categories}
          refreshVersion={myTicketsRefreshVersion}
          onViewTicket={(id) => navigate(`/agent/tickets/${id}`)}
        />
      ) : (
      <div className="agd-root">
        <header className="agd-header">
          <div className="agd-header-copy">
            <h1 className="agd-title">
              {getLocalGreeting()}, {firstName}
            </h1>
            <p className="agd-subtitle">Here&apos;s an overview of your support workload.</p>
          </div>

          <div className="agd-header-actions">
            <span className="agd-date-pill">
              <IconCalendar size={14} aria-hidden="true" />
              {todayLabel}
            </span>
            <Button variant="primary" size="sm" loading={loading} onClick={handleRefresh}>
              <IconRefresh size={14} />
              Refresh Dashboard
            </Button>
          </div>
        </header>

        {loading && !dashboard ? (
          <Card>
            <div className="agd-state-pad">
              <LoadingState label="Loading your dashboard..." rows={6} />
            </div>
          </Card>
        ) : error && !dashboard ? (
          <Card>
            <div className="agd-state-pad">
              <ErrorState message={error} onRetry={handleRefresh} />
            </div>
          </Card>
        ) : (
          <>
            <section className="agd-kpi-grid" aria-label="Agent workload statistics">
              {kpiCards.map((card) => (
                <div key={card.key} className={`agd-kpi-card is-${card.tone}`}>
                  <div className="agd-kpi-top">
                    <span className="agd-kpi-label">{card.label}</span>
                    <span className={`agd-kpi-icon is-${card.tone}`}>{card.icon}</span>
                  </div>
                  <div className={`agd-kpi-value ${card.muted ? 'is-muted' : ''}`}>
                    {card.value}
                  </div>
                  <span className="agd-kpi-sub">{card.sub}</span>
                </div>
              ))}
            </section>

            <section className="agd-main-grid">
              <Card>
                <div className="agd-card-head">
                  <div>
                    <h2>My Recent Tickets</h2>
                    <p>Latest tickets assigned strictly to your account (up to 5).</p>
                  </div>
                  <Badge tone="brand">{dashboard?.recentTickets?.length || 0} shown</Badge>
                </div>

                {!dashboard?.recentTickets?.length ? (
                  <div className="agd-state-pad">
                    <EmptyState
                      icon={<IconTicket size={18} />}
                      title="No tickets assigned yet"
                      description="Tickets assigned to you will appear here automatically."
                    />
                  </div>
                ) : !isCompact ? (
                  <div className="agd-table-wrap">
                    <Table>
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Subject</th>
                          <th>Customer</th>
                          <th>Priority</th>
                          <th>Status</th>
                          <th>Updated</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.recentTickets.map((t) => (
                          <tr key={t.ticketId}>
                            <td className="agd-muted">#{t.ticketId}</td>
                            <td>
                              <button
                                type="button"
                                className="agd-ticket-link"
                                onClick={() => setSelectedTicketId(t.ticketId)}
                              >
                                {t.subject}
                              </button>
                            </td>
                            <td className="agd-customer-cell">{t.customerName}</td>
                            <td>
                              <PriorityBadge priority={t.priority} />
                            </td>
                            <td>
                              <StatusBadge status={t.status} />
                            </td>
                            <td className="agd-muted" title={formatDate(t.updatedAt)}>
                              {t.updatedAt ? formatRelativeTime(t.updatedAt) : '—'}
                            </td>
                            <td>
                              <Button
                                variant="soft"
                                size="sm"
                                onClick={() => setSelectedTicketId(t.ticketId)}
                              >
                                Open
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </div>
                ) : (
                  <div className="agd-recent-cards">
                    {dashboard.recentTickets.map((t) => (
                      <div key={t.ticketId} className="agd-recent-card">
                        <div className="agd-attention-top">
                          <button
                            type="button"
                            className="agd-ticket-link"
                            onClick={() => setSelectedTicketId(t.ticketId)}
                          >
                            #{t.ticketId} {t.subject}
                          </button>
                          <StatusBadge status={t.status} />
                        </div>
                        <div className="agd-recent-card-meta">
                          <span>{t.customerName}</span>
                          <PriorityBadge priority={t.priority} />
                          <span>{t.updatedAt ? formatRelativeTime(t.updatedAt) : '—'}</span>
                        </div>
                        <div>
                          <Button
                            variant="soft"
                            size="sm"
                            onClick={() => setSelectedTicketId(t.ticketId)}
                          >
                            Open
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card>
                <div className="agd-card-head">
                  <div>
                    <h2>Tickets Requiring Attention</h2>
                    <p>Prioritized by severity, age, and recent customer replies.</p>
                  </div>
                  <Badge tone="warning">{dashboard?.attentionTickets?.length || 0}</Badge>
                </div>
                <div className="agd-card-body">
                  {!dashboard?.attentionTickets?.length ? (
                    <EmptyState
                      icon={<IconCheck size={18} />}
                      title="All caught up"
                      description="No active tickets currently require urgent attention."
                    />
                  ) : (
                    <ul className="agd-list">
                      {dashboard.attentionTickets.map((item) => (
                        <li key={item.ticketId}>
                          <button
                            type="button"
                            className="agd-attention-item"
                            onClick={() => setSelectedTicketId(item.ticketId)}
                          >
                            <div className="agd-attention-top">
                              <span className="agd-attention-title">
                                #{item.ticketId} {item.subject}
                              </span>
                              <PriorityBadge priority={item.priority} />
                            </div>
                            <div className="agd-attention-meta">
                              <span>{item.reason}</span>
                              <span>{item.customerName}</span>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </Card>
            </section>

            <section className="agd-charts-grid">
              <Card>
                <div className="agd-card-head">
                  <div>
                    <h2>Personal Ticket Status Distribution</h2>
                    <p>Breakdown of all tickets assigned to you.</p>
                  </div>
                </div>
                <div className="agd-card-body">
                  {statusTotal === 0 ? (
                    <EmptyState
                      icon={<IconTicket size={18} />}
                      title="No status data yet"
                      description="Status counts appear once tickets are assigned."
                    />
                  ) : (
                    <div className="agd-status-bars" role="list" aria-label="Status distribution">
                      {(dashboard?.statusDistribution || []).map((bucket) => {
                        const meta = STATUS_META[bucket.status] || {
                          label: bucket.status,
                          color: '#3B82F6',
                        }
                        const pct = statusTotal > 0 ? Math.round((bucket.count / statusTotal) * 100) : 0
                        return (
                          <div key={bucket.status} className="agd-status-row" role="listitem">
                            <div className="agd-status-label-line">
                              <span>{meta.label}</span>
                              <strong>
                                {bucket.count} ({pct}%)
                              </strong>
                            </div>
                            <div className="agd-bar-track">
                              <div
                                className="agd-bar-fill"
                                style={{ width: `${pct}%`, background: meta.color }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <div className="agd-card-head">
                  <div>
                    <h2>Personal Ticket Trend (Last 7 Days)</h2>
                    <p>Assigned events vs. resolved tickets over the past week.</p>
                  </div>
                </div>
                <div className="agd-card-body">
                  <WeeklyTrendChart trend={dashboard?.weeklyTrend || []} />
                </div>
              </Card>

              <Card>
                <div className="agd-card-head">
                  <div>
                    <h2>Recent Activity</h2>
                    <p>Persisted events for your assigned tickets.</p>
                  </div>
                </div>
                <div className="agd-card-body">
                  {!dashboard?.recentActivity?.length ? (
                    <EmptyState
                      icon={<IconActivity size={18} />}
                      title="No recent activity"
                      description="Assignments, replies, and resolutions will appear here."
                    />
                  ) : (
                    <ul className="agd-list">
                      {dashboard.recentActivity.map((ev) => {
                        const isResolved = ev.eventType === 'TICKET_RESOLVED'
                        const isReply = ev.eventType === 'CUSTOMER_REPLIED'
                        return (
                          <li key={ev.id} className="agd-activity-item">
                            <span
                              className={`agd-activity-dot ${isResolved ? 'is-green' : isReply ? 'is-amber' : ''}`}
                              aria-hidden="true"
                            >
                              {isResolved ? (
                                <IconCheck size={14} />
                              ) : isReply ? (
                                <IconAlert size={14} />
                              ) : (
                                <IconTicket size={14} />
                              )}
                            </span>
                            <div className="agd-activity-copy">
                              <span className="agd-activity-summary">{ev.summary}</span>
                              <span className="agd-activity-meta">
                                {ev.actorName} · {ev.timestamp ? formatRelativeTime(ev.timestamp) : '—'}
                              </span>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              </Card>
            </section>
          </>
        )}
      </div>
      )}

      {selectedTicketId && (
        <TicketDetailModal
          key={selectedTicketId}
          ticketId={selectedTicketId}
          agents={agents}
          categories={categories}
          onClose={() => setSelectedTicketId(null)}
          onUpdated={handleRefresh}
        />
      )}
    </AgentPortalShell>
  )
}
