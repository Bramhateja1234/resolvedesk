import { useMemo, useState } from 'react'
import { EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import {
  IconArrowRight,
  IconBolt,
  IconBook,
  IconCalendar,
  IconChart,
  IconCheck,
  IconClock,
  IconPieChart,
  IconPlus,
  IconRefresh,
  IconRocket,
  IconStar,
  IconThumbsUp,
  IconTicket,
} from '../ui/Icons'

const CATEGORY_COLORS = ['#3B82F6', '#8B5CF6', '#D97706', '#16A34A']

const STATUS_META = {
  OPEN: { label: 'Open', className: 'cp-status-pill--open' },
  IN_PROGRESS: { label: 'In Progress', className: 'cp-status-pill--progress' },
  RESOLVED: { label: 'Resolved', className: 'cp-status-pill--resolved' },
  CLOSED: { label: 'Closed', className: 'cp-status-pill--closed' },
}

function toLocalDayKey(dateValue) {
  if (!dateValue) return null
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return null
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDateTimeShort(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatTimelineTime(value) {
  if (!value) return 'Recently'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Recently'
  const now = new Date()
  const timeStr = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })
  const todayKey = toLocalDayKey(now)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const key = toLocalDayKey(date)

  if (key === todayKey) return `Today, ${timeStr}`
  if (key === toLocalDayKey(yesterday)) return `Yesterday, ${timeStr}`
  return formatDateTimeShort(value)
}

function buildActivityBuckets(tickets, days) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const dailyBuckets = []
  const byDay = new Map()
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(today)
    d.setDate(today.getDate() - offset)
    const key = toLocalDayKey(d)
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const entry = { key, label, ticketIds: new Set() }
    dailyBuckets.push(entry)
    byDay.set(key, entry)
  }

  for (const ticket of tickets) {
    const timestamps = [ticket.createdAt, ticket.updatedAt, ticket.resolvedAt, ticket.closedAt]
    for (const ts of timestamps) {
      const dayKey = toLocalDayKey(ts)
      if (dayKey && byDay.has(dayKey)) {
        byDay.get(dayKey).ticketIds.add(ticket.ticketId)
      }
    }
  }

  if (days > 10) {
    const grouped = []
    for (let i = 0; i < dailyBuckets.length; i += 5) {
      const chunk = dailyBuckets.slice(i, i + 5)
      const merged = new Set()
      for (const item of chunk) {
        item.ticketIds.forEach((id) => merged.add(id))
      }
      grouped.push({
        key: chunk[0].key,
        label: chunk[0].label,
        count: merged.size,
      })
    }
    return grouped
  }

  return dailyBuckets.map((b) => ({
    key: b.key,
    label: b.label,
    count: b.ticketIds.size,
  }))
}

function buildSmoothCurvePath(points) {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const curr = points[i]
    const next = points[i + 1]
    const midX = ((curr.x + next.x) / 2).toFixed(1)
    path += ` C ${midX} ${curr.y.toFixed(1)}, ${midX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`
  }
  return path
}

function buildCategoryBreakdown(tickets) {
  if (!Array.isArray(tickets) || tickets.length === 0) {
    return { total: 0, items: [] }
  }

  const counts = new Map()
  for (const ticket of tickets) {
    const rawName = String(ticket.categoryName || '').trim()
    const name = rawName || 'Others'
    counts.set(name, (counts.get(name) || 0) + 1)
  }

  const sorted = Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => {
      if (a.name === 'Others') return 1
      if (b.name === 'Others') return -1
      return b.count - a.count
    })

  // Keep up to 3 primary categories and fold any long-tail into Others
  const merged = []
  let othersCount = 0
  for (const entry of sorted) {
    if (entry.name === 'Others' || merged.length >= 3) {
      othersCount += entry.count
    } else {
      merged.push(entry)
    }
  }
  if (othersCount > 0) {
    merged.push({ name: 'Others', count: othersCount })
  }

  const total = tickets.length
  const items = merged.map((entry, idx) => ({
    ...entry,
    color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
    percent: Math.round((entry.count / total) * 100),
  }))

  return { total, items }
}

function computeSatisfactionSummary(tickets) {
  const rated = (tickets || []).filter(
    (t) => typeof t.feedbackRating === 'number' && t.feedbackRating > 0
  )
  if (rated.length === 0) return null

  const avg = rated.reduce((sum, t) => sum + t.feedbackRating, 0) / rated.length
  const now = Date.now()
  const dayMs = 24 * 60 * 60 * 1000
  const recentPeriod = []
  const previousPeriod = []

  for (const t of rated) {
    const ts = Date.parse(t.resolvedAt || t.closedAt || t.updatedAt || t.createdAt)
    if (Number.isNaN(ts)) continue
    const ageDays = (now - ts) / dayMs
    if (ageDays <= 30) {
      recentPeriod.push(t.feedbackRating)
    } else if (ageDays <= 60) {
      previousPeriod.push(t.feedbackRating)
    }
  }

  let periodDelta = null
  if (recentPeriod.length > 0 && previousPeriod.length > 0) {
    const recentAvg = recentPeriod.reduce((a, b) => a + b, 0) / recentPeriod.length
    const prevAvg = previousPeriod.reduce((a, b) => a + b, 0) / previousPeriod.length
    periodDelta = Math.round((recentAvg - prevAvg) * 10) / 10
  }

  return {
    average: Math.round(avg * 10) / 10,
    count: rated.length,
    filledStars: Math.round(avg),
    periodDelta,
  }
}

function buildCustomerActivityTimeline(tickets, publicCommentsByTicket) {
  const events = []
  const sortedTickets = [...(tickets || [])].sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0)
  )

  for (const ticket of sortedTickets.slice(0, 8)) {
    const ticketRef = `#${ticket.ticketId}`
    const publicComments = Array.isArray(publicCommentsByTicket?.[ticket.ticketId])
      ? publicCommentsByTicket[ticket.ticketId].filter(
          (c) => String(c.commentType || 'PUBLIC').toUpperCase() !== 'INTERNAL'
        )
      : []

    const latestStaffReply = [...publicComments]
      .filter((c) => String(c.authorRole || '').toUpperCase() !== 'CUSTOMER')
      .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))[0]

    if (ticket.resolvedAt) {
      events.push({
        id: `resolved-${ticket.ticketId}`,
        ticketId: ticket.ticketId,
        title: 'Ticket resolved',
        description: `${ticketRef} — ${ticket.subject}`,
        timestamp: ticket.resolvedAt,
      })
    }

    if (latestStaffReply) {
      const preview = String(latestStaffReply.comment || '').trim()
      const clipped = preview.length > 52 ? `${preview.slice(0, 52)}...` : preview
      events.push({
        id: `reply-${ticket.ticketId}-${latestStaffReply.commentId}`,
        ticketId: ticket.ticketId,
        title: 'Agent replied',
        description: clipped ? `${ticketRef} — ${clipped}` : `${ticketRef} — New support reply`,
        timestamp: latestStaffReply.createdAt,
      })
    }

    if (ticket.status === 'IN_PROGRESS' && !ticket.resolvedAt) {
      events.push({
        id: `progress-${ticket.ticketId}`,
        ticketId: ticket.ticketId,
        title: 'Status changed to In Progress',
        description: ticket.assignedAgentName
          ? `${ticketRef} — Assigned to ${ticket.assignedAgentName}`
          : `${ticketRef} — ${ticket.subject}`,
        timestamp: ticket.updatedAt || ticket.createdAt,
      })
    }

    if (ticket.createdAt) {
      events.push({
        id: `created-${ticket.ticketId}`,
        ticketId: ticket.ticketId,
        title: 'You created a ticket',
        description: `${ticketRef} — ${ticket.subject}`,
        timestamp: ticket.createdAt,
      })
    }
  }

  return events
    .filter((ev) => ev.timestamp)
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
    .slice(0, 4)
}

function formatTodayDate() {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function CustomerOverviewPage({
  customerName,
  stats,
  tickets = [],
  publicCommentsByTicket = {},
  loading,
  loadError,
  onRetry,
  onNavigate,
  onOpenTicket,
}) {
  const [periodDays, setPeriodDays] = useState(7)
  const [hoveredIdx, setHoveredIdx] = useState(null)
  const [todayFormatted] = useState(formatTodayDate)

  const kpiCards = useMemo(
    () => [
      {
        id: 'total',
        label: 'Total Tickets',
        value: stats?.totalTickets ?? 0,
        helper: 'All submitted requests',
        tone: 'blue',
        icon: <IconTicket size={22} />,
      },
      {
        id: 'open',
        label: 'Open Tickets',
        value: stats?.openTickets ?? 0,
        helper: 'Awaiting support response',
        tone: 'orange',
        icon: <IconClock size={22} />,
      },
      {
        id: 'progress',
        label: 'In Progress',
        value: stats?.inProgressTickets ?? 0,
        helper: 'Active investigations',
        tone: 'purple',
        icon: <IconRefresh size={22} />,
      },
      {
        id: 'resolved',
        label: 'Resolved',
        value: stats?.resolvedTickets ?? 0,
        helper: 'Successfully resolved',
        tone: 'green',
        icon: <IconCheck size={22} />,
      },
    ],
    [stats]
  )

  const activityBuckets = useMemo(
    () => buildActivityBuckets(tickets, periodDays),
    [tickets, periodDays]
  )
  const categoryBreakdown = useMemo(() => buildCategoryBreakdown(tickets), [tickets])
  const satisfaction = useMemo(() => computeSatisfactionSummary(tickets), [tickets])
  const activityEvents = useMemo(
    () => buildCustomerActivityTimeline(tickets, publicCommentsByTicket),
    [tickets, publicCommentsByTicket]
  )
  const recentRequests = useMemo(
    () =>
      [...tickets]
        .sort(
          (a, b) =>
            Date.parse(b.updatedAt || b.createdAt || 0) -
            Date.parse(a.updatedAt || a.createdAt || 0)
        )
        .slice(0, 4),
    [tickets]
  )

  // Chart SVG dimensions
  const chartW = 540
  const chartH = 152
  const padL = 34
  const padR = 20
  const padTop = 14
  const padB = 26
  const plotW = chartW - padL - padR
  const plotH = chartH - padTop - padB

  const maxBucketCount = Math.max(4, ...activityBuckets.map((b) => b.count))
  const yStep = Math.max(1, Math.ceil(maxBucketCount / 4))
  const yMax = yStep * 4
  const yTicks = [0, yStep, yStep * 2, yStep * 3, yMax]

  const chartPoints = activityBuckets.map((bucket, idx) => ({
    ...bucket,
    x:
      padL +
      (activityBuckets.length > 1 ? (idx / (activityBuckets.length - 1)) * plotW : plotW / 2),
    y: padTop + plotH - (bucket.count / yMax) * plotH,
  }))
  const linePath = buildSmoothCurvePath(chartPoints)
  const activePoint = hoveredIdx !== null ? chartPoints[hoveredIdx] : null

  // Donut SVG geometry
  const donutSize = 146
  const donutStroke = 24
  const donutRadius = (donutSize - donutStroke) / 2
  const donutCircumference = 2 * Math.PI * donutRadius
  const donutSegments = useMemo(() => {
    if (categoryBreakdown.total === 0) return []
    return categoryBreakdown.items.reduce(
      (acc, item) => {
        const length = (item.count / categoryBreakdown.total) * donutCircumference
        const seg = {
          ...item,
          dashArray: `${length} ${donutCircumference}`,
          dashOffset: -acc.cumulative,
        }
        return {
          cumulative: acc.cumulative + length,
          segments: [...acc.segments, seg],
        }
      },
      { cumulative: 0, segments: [] }
    ).segments
  }, [categoryBreakdown, donutCircumference])

  return (
    <div className="cp-overview">
      {/* A. Welcome Header */}
      <header className="cp-welcome-header">
        <div className="cp-welcome-copy">
          <h1 className="cp-page-title">Dashboard</h1>
          <h2 className="cp-greeting">Good morning, {customerName || 'Customer'}!</h2>
          <p className="cp-subtitle">Here&apos;s an overview of your support activity.</p>
        </div>
        <div className="cp-date-pill" aria-label={`Today's date: ${todayFormatted}`}>
          <IconCalendar size={15} aria-hidden="true" />
          <span>{todayFormatted}</span>
        </div>
      </header>

      {/* B. Four Pastel KPI Cards */}
      <section className="cp-kpi-grid" aria-label="Ticket summary statistics">
        {kpiCards.map((card) => (
          <article key={card.id} className={`cp-kpi-card cp-kpi-card--${card.tone}`}>
            <span className={`cp-kpi-icon cp-kpi-icon--${card.tone}`} aria-hidden="true">
              {card.icon}
            </span>
            <div className="cp-kpi-body">
              <span className="cp-kpi-label">{card.label}</span>
              <strong className="cp-kpi-value">{card.value}</strong>
              <span className="cp-kpi-helper">{card.helper}</span>
            </div>
          </article>
        ))}
      </section>

      {/* C & D. Ticket Activity Chart + Ticket Category Donut */}
      <div className="cp-mid-grid">
        <section className="cp-card" aria-label="Ticket activity">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon" aria-hidden="true">
                <IconChart size={18} />
              </span>
              <h2 className="cp-card-title">Ticket Activity</h2>
            </div>
            <select
              className="cp-period-select"
              aria-label="Ticket activity period"
              value={periodDays}
              onChange={(e) => {
                setPeriodDays(Number(e.target.value))
                setHoveredIdx(null)
              }}
            >
              <option value={7}>Last 7 Days</option>
              <option value={30}>Last 30 Days</option>
            </select>
          </div>

          <div className="cp-chart-body">
            {tickets.length === 0 ? (
              <EmptyState
                title="No ticket activity yet"
                description="Ticket creation and update volume will plot here once you submit requests."
              />
            ) : (
              <>
                {activePoint && (
                  <div className="cp-chart-tooltip" role="status">
                    <span>{activePoint.label}:</span>
                    <strong>
                      {activePoint.count} ticket{activePoint.count === 1 ? '' : 's'}
                    </strong>
                  </div>
                )}
                <svg
                  className="cp-activity-svg"
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  role="img"
                  aria-label={`Ticket activity over the last ${periodDays} days`}
                >
                  <defs>
                    <linearGradient id="cpActivityFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.24" />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {yTicks.map((tick) => {
                    const y = padTop + plotH - (tick / yMax) * plotH
                    return (
                      <g key={tick}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={chartW - padR}
                          y2={y}
                          stroke="#E2E8F0"
                          strokeDasharray={tick === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={padL - 9}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="12"
                          fill="#475569"
                        >
                          {tick}
                        </text>
                      </g>
                    )
                  })}

                  {chartPoints.length > 1 && (
                    <path
                      d={`${linePath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${chartPoints[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`}
                      fill="url(#cpActivityFill)"
                    />
                  )}

                  <path
                    d={linePath}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {chartPoints.map((pt, idx) => (
                    <g
                      key={pt.key}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={hoveredIdx === idx ? 5.5 : 4}
                        fill="#2563EB"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={chartH - 7}
                        textAnchor="middle"
                        fontSize="12"
                        fill="#475569"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </>
            )}
          </div>
        </section>

        <section className="cp-card" aria-label="Ticket category breakdown">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon" aria-hidden="true">
                <IconPieChart size={18} />
              </span>
              <h2 className="cp-card-title">Ticket Category</h2>
            </div>
          </div>

          {categoryBreakdown.total === 0 ? (
            <div className="cp-chart-body">
              <EmptyState
                title="No categorized tickets yet"
                description="Your category distribution will appear automatically when tickets exist."
              />
            </div>
          ) : (
            <div className="cp-donut-body">
              <div className="cp-donut-wrap">
                <svg
                  width={donutSize}
                  height={donutSize}
                  viewBox={`0 0 ${donutSize} ${donutSize}`}
                  role="img"
                  aria-label={`Ticket category distribution totaling ${categoryBreakdown.total} tickets`}
                >
                  <circle
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutRadius}
                    fill="none"
                    stroke="#F5F8FF"
                    strokeWidth={donutStroke}
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.name}
                      cx={donutSize / 2}
                      cy={donutSize / 2}
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={donutStroke}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      transform={`rotate(-90 ${donutSize / 2} ${donutSize / 2})`}
                    />
                  ))}
                </svg>
                <div className="cp-donut-center">
                  <strong>{categoryBreakdown.total}</strong>
                  <span>Total</span>
                </div>
              </div>

              <ul className="cp-donut-legend">
                {categoryBreakdown.items.map((item) => (
                  <li key={item.name}>
                    <span
                      className="cp-donut-dot"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span className="cp-donut-name">{item.name}</span>
                    <span className="cp-donut-pct">{item.percent}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* E + F + G + H Lower Bento Grid */}
      <div className="cp-lower-grid">
        <div className="cp-lower-left">
          <div className="cp-lower-top-pair">
            {/* E. My Requests */}
            <section className="cp-card" aria-label="My Requests">
              <div className="cp-card-head">
                <h2 className="cp-card-title">My Requests</h2>
                <button
                  type="button"
                  className="cp-link-btn"
                  onClick={() => onNavigate?.('tickets')}
                >
                  <span>View All</span>
                  <IconArrowRight size={14} aria-hidden="true" />
                </button>
              </div>

              {loading ? (
                <div style={{ padding: '0 20px 18px' }}>
                  <LoadingState label="Loading tickets..." rows={3} />
                </div>
              ) : loadError && tickets.length === 0 ? (
                <ErrorState message={loadError} onRetry={onRetry} />
              ) : recentRequests.length === 0 ? (
                <EmptyState
                  title="No requests yet"
                  description="Create a support ticket to start tracking it here."
                />
              ) : (
                <div className="cp-requests-wrap">
                  <table className="cp-requests-table">
                    <colgroup>
                      <col className="cp-col-id" />
                      <col className="cp-col-subject" />
                      <col className="cp-col-status" />
                      <col className="cp-col-updated" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Ticket ID</th>
                        <th>Subject</th>
                        <th>Status</th>
                        <th>Last Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentRequests.map((ticket) => {
                        const statusInfo = STATUS_META[
                          String(ticket.status || 'OPEN').toUpperCase()
                        ] || { label: ticket.status || 'Open', className: 'cp-status-pill--closed' }
                        return (
                          <tr key={ticket.ticketId}>
                            <td>
                              <button
                                type="button"
                                className="cp-ticket-id-btn"
                                onClick={() => onOpenTicket?.(ticket.ticketId)}
                              >
                                #{ticket.ticketId}
                              </button>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="cp-ticket-subject-btn"
                                onClick={() => onOpenTicket?.(ticket.ticketId)}
                              >
                                {ticket.subject}
                              </button>
                            </td>
                            <td>
                              <span className={`cp-status-pill ${statusInfo.className}`}>
                                {statusInfo.label}
                              </span>
                            </td>
                            <td className="cp-updated-cell">
                              {formatDateTimeShort(ticket.updatedAt || ticket.createdAt)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* F. Customer Satisfaction */}
            <section className="cp-card" aria-label="Customer Satisfaction">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon cp-head-icon--orange" aria-hidden="true">
                    <IconStar size={18} fill="currentColor" />
                  </span>
                  <h2 className="cp-card-title">Customer Satisfaction</h2>
                </div>
              </div>

              {satisfaction ? (
                <div className="cp-csat-body">
                  <span className="cp-csat-icon" aria-hidden="true">
                    <IconThumbsUp size={22} />
                  </span>
                  <div className="cp-csat-main">
                    <div className="cp-csat-score-row">
                      <div className="cp-csat-score">
                        <strong>{satisfaction.average.toFixed(1)}</strong>
                        <span>/ 5</span>
                      </div>
                      {satisfaction.periodDelta !== null && (
                        <span
                          className={`cp-csat-delta ${
                            satisfaction.periodDelta < 0 ? 'cp-csat-delta--down' : ''
                          }`}
                        >
                          {satisfaction.periodDelta >= 0 ? '↑' : '↓'}{' '}
                          {Math.abs(satisfaction.periodDelta).toFixed(1)} vs last month
                        </span>
                      )}
                    </div>
                    <div
                      className="cp-csat-stars"
                      role="img"
                      aria-label={`${satisfaction.average.toFixed(1)} out of 5 stars`}
                    >
                      {[1, 2, 3, 4, 5].map((starIndex) => {
                        const isFilled = starIndex <= satisfaction.filledStars
                        return (
                          <IconStar
                            key={starIndex}
                            size={16}
                            fill={isFilled ? 'currentColor' : 'none'}
                            className={isFilled ? '' : 'cp-csat-star--muted'}
                          />
                        )
                      })}
                    </div>
                    <span className="cp-helper-text">
                      Based on {satisfaction.count} rating{satisfaction.count === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="cp-csat-empty">
                  <span className="cp-csat-empty-badge" aria-hidden="true">
                    <IconStar size={20} />
                  </span>
                  <p>No satisfaction ratings yet</p>
                  <span className="cp-helper-text">
                    Rate resolved tickets to display your average rating here.
                  </span>
                </div>
              )}
            </section>
          </div>

          {/* H. Quick Actions */}
          <section className="cp-card" aria-label="Quick Actions">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconRocket size={18} />
                </span>
                <h2 className="cp-card-title">Quick Actions</h2>
              </div>
            </div>

            <div className="cp-quick-grid">
              <button
                type="button"
                className="cp-quick-btn cp-quick-btn--primary"
                aria-label="Create New Ticket"
                aria-describedby="cp-qa-create-sub"
                onClick={() => onNavigate?.('create')}
              >
                <span className="cp-quick-icon" aria-hidden="true">
                  <IconPlus size={18} />
                </span>
                <span className="cp-quick-copy">
                  <span className="cp-quick-title">Create New Ticket</span>
                  <span id="cp-qa-create-sub" className="cp-quick-sub">
                    Submit a new issue
                  </span>
                </span>
              </button>

              <button
                type="button"
                className="cp-quick-btn cp-quick-btn--secondary"
                aria-label="Browse Knowledge Base"
                aria-describedby="cp-qa-kb-sub"
                onClick={() => onNavigate?.('kb')}
              >
                <span className="cp-quick-icon" aria-hidden="true">
                  <IconBook size={18} />
                </span>
                <span className="cp-quick-copy">
                  <span className="cp-quick-title">Browse Knowledge Base</span>
                  <span id="cp-qa-kb-sub" className="cp-quick-sub">
                    Find solutions
                  </span>
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* G. Recent Activity */}
        <section className="cp-card cp-activity-card" aria-label="Recent Activity">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon" aria-hidden="true">
                <IconBolt size={18} />
              </span>
              <h2 className="cp-card-title">Recent Activity</h2>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '0 20px 18px', flex: 1 }}>
              <LoadingState label="Loading recent ticket updates..." rows={3} />
            </div>
          ) : activityEvents.length === 0 ? (
            <div style={{ padding: '0 20px 18px', flex: 1 }}>
              <EmptyState
                title="No recent activity"
                description="Ticket updates and support replies will appear here."
              />
            </div>
          ) : (
            <ol className="cp-timeline">
              {activityEvents.map((event) => (
                <li key={event.id} className="cp-timeline-item">
                  <span className="cp-timeline-dot" aria-hidden="true" />
                  <button
                    type="button"
                    className="cp-timeline-btn"
                    onClick={() => onOpenTicket?.(event.ticketId)}
                  >
                    <span className="cp-timeline-title">{event.title}</span>
                    <span className="cp-timeline-desc">{event.description}</span>
                    <span className="cp-timeline-time">
                      {formatTimelineTime(event.timestamp)}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}

          <div className="cp-card-footer-link">
            <button
              type="button"
              className="cp-link-btn"
              onClick={() => onNavigate?.('notifications')}
            >
              <span>View All Activities</span>
              <IconArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
