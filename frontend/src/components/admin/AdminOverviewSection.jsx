import { useMemo, useState } from 'react'
import { formatRelativeTime } from '../../utils/notifications'
import { Button } from '../ui/Button'
import { Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import {
  IconActivity,
  IconAlert,
  IconArrowRight,
  IconChart,
  IconClock,
  IconServer,
  IconStar,
  IconTag,
  IconUsers,
} from '../ui/Icons'
import { Avatar } from '../ui/Surface'

const RANGE_OPTIONS = [
  { value: 7, label: 'Last 7 Days' },
  { value: 14, label: 'Last 14 Days' },
  { value: 30, label: 'Last 30 Days' },
  { value: 90, label: 'Last 90 Days' },
]

function formatDurationHours(hours) {
  if (typeof hours !== 'number' || Number.isNaN(hours) || hours < 0) return '—'
  if (hours === 0) return '< 1 min'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${hours.toFixed(1)} hrs`
  return `${(hours / 24).toFixed(1)} days`
}

function computeDeltaLabel(current, previous) {
  if (typeof current !== 'number' || typeof previous !== 'number' || previous <= 0) {
    return null
  }
  const pct = Math.round(((current - previous) / previous) * 100)
  return {
    text: `${pct >= 0 ? '+' : ''}${pct}% vs prev`,
    positive: pct >= 0,
  }
}

function formatActivityType(type) {
  switch (type) {
    case 'TICKET_CREATED':
      return { label: 'Created', tone: 'info' }
    case 'TICKET_RESOLVED':
      return { label: 'Resolved', tone: 'success' }
    case 'TICKET_CLOSED':
      return { label: 'Closed', tone: 'neutral' }
    case 'TICKET_REASSIGNED':
      return { label: 'Reassigned', tone: 'warning' }
    case 'TICKET_ASSIGNED':
      return { label: 'Assigned', tone: 'brand' }
    default:
      return { label: 'Activity', tone: 'neutral' }
  }
}

/**
 * Downsamples long daily series (e.g. 30/90 days) into readable bar groups
 * while keeping exact summed counts for created/resolved and end-of-bucket open backlog.
 */
function bucketSeries(dailySeries, maxBuckets = 12) {
  if (!Array.isArray(dailySeries) || dailySeries.length === 0) return []
  if (dailySeries.length <= maxBuckets) return dailySeries

  const chunkSize = Math.ceil(dailySeries.length / maxBuckets)
  const result = []
  for (let i = 0; i < dailySeries.length; i += chunkSize) {
    const chunk = dailySeries.slice(i, i + chunkSize)
    const createdCount = chunk.reduce((s, d) => s + (d.createdCount || 0), 0)
    const resolvedCount = chunk.reduce((s, d) => s + (d.resolvedCount || 0), 0)
    const openCount = chunk[chunk.length - 1]?.openCount ?? 0
    result.push({
      date: chunk[0].date,
      label: chunk[0].label,
      createdCount,
      resolvedCount,
      openCount,
    })
  }
  return result
}

function roundedTopBarPath(x, y, width, height, radius = 6) {
  if (height <= 0 || width <= 0) return ''
  const r = Math.max(0, Math.min(radius, width / 2, height))
  const bottom = y + height
  return [
    `M ${x.toFixed(2)} ${bottom.toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y + r).toFixed(2)}`,
    `Q ${x.toFixed(2)} ${y.toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x + width - r).toFixed(2)} ${y.toFixed(2)}`,
    `Q ${(x + width).toFixed(2)} ${y.toFixed(2)} ${(x + width).toFixed(2)} ${(y + r).toFixed(2)}`,
    `L ${(x + width).toFixed(2)} ${bottom.toFixed(2)}`,
    'Z',
  ].join(' ')
}

/**
 * Fritsch–Carlson monotone cubic Hermite spline.
 * Produces a smooth curve passing through every exact data point without overshooting.
 */
function buildMonotoneSplinePath(points) {
  const n = points.length
  if (n === 0) return ''
  if (n === 1) return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  if (n === 2) {
    return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)} L ${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}`
  }

  const dx = new Array(n - 1)
  const d = new Array(n - 1)
  for (let i = 0; i < n - 1; i += 1) {
    dx[i] = points[i + 1].x - points[i].x
    d[i] = dx[i] !== 0 ? (points[i + 1].y - points[i].y) / dx[i] : 0
  }

  const m = new Array(n)
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i += 1) {
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2
  }

  for (let i = 0; i < n - 1; i += 1) {
    if (d[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
    } else {
      const a = m[i] / d[i]
      const b = m[i + 1] / d[i]
      const s = a * a + b * b
      if (s > 9) {
        const t = 3 / Math.sqrt(s)
        m[i] = t * a * d[i]
        m[i + 1] = t * b * d[i]
      }
    }
  }

  let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[i]
    const p1 = points[i + 1]
    const seg = dx[i] / 3
    const cp1x = p0.x + seg
    const cp1y = p0.y + m[i] * seg
    const cp2x = p1.x - seg
    const cp2y = p1.y - m[i + 1] * seg
    path += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
  }
  return path
}

function StatusComboChart({ series }) {
  const buckets = useMemo(() => bucketSeries(series, 12), [series])
  const [hoveredIdx, setHoveredIdx] = useState(null)

  if (buckets.length === 0 || buckets.every((b) => b.createdCount === 0 && b.resolvedCount === 0 && b.openCount === 0)) {
    return (
      <EmptyState
        icon={<IconChart size={18} />}
        title="No ticket activity in this period"
        description="Created, resolved, and open backlog trends will appear here when tickets exist."
      />
    )
  }

  const W = 720
  const H = 200
  const padL = 36
  const padR = 16
  const padT = 14
  const padB = 28
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const baselineY = padT + plotH

  const maxStacked = Math.max(1, ...buckets.map((b) => b.createdCount + b.resolvedCount))
  const maxLine = Math.max(1, ...buckets.map((b) => b.openCount))
  const yMax = Math.max(4, Math.ceil(Math.max(maxStacked, maxLine) / 4) * 4)
  const yTicks = [0, yMax / 4, yMax / 2, (yMax * 3) / 4, yMax]

  const slotW = plotW / buckets.length
  const barW = Math.min(34, Math.max(12, slotW * 0.56))

  const linePoints = buckets.map((b, i) => {
    const cx = padL + slotW * i + slotW / 2
    const cy = padT + plotH - (b.openCount / yMax) * plotH
    return { x: cx, y: cy, ...b }
  })
  const linePath = buildMonotoneSplinePath(linePoints)
  const animKey = buckets.map((b) => `${b.date}:${b.createdCount}:${b.resolvedCount}:${b.openCount}`).join('|')
  const activePoint = hoveredIdx !== null ? linePoints[hoveredIdx] : null
  const activeLeftPct = activePoint ? (activePoint.x / W) * 100 : 0
  const flipTooltipLeft = hoveredIdx !== null && hoveredIdx >= Math.max(2, buckets.length - 3)

  return (
    <div className="ao-combo-wrap" onMouseLeave={() => setHoveredIdx(null)}>
      <div className="ao-chart-scroll">
        <svg
          className="ao-combo-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Ticket status overview showing created and resolved stacked bars and smooth open backlog curve"
        >
          <defs>
            <linearGradient id="aoCreatedGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
            <linearGradient id="aoResolvedGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>

          {yTicks.map((tick) => {
            const y = padT + plotH - (tick / yMax) * plotH
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth={tick === 0 ? 1.2 : 1}
                  strokeDasharray={tick === 0 ? undefined : '4 4'}
                />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#475569">
                  {Math.round(tick)}
                </text>
              </g>
            )
          })}

          <g key={animKey}>
            {buckets.map((b, i) => {
              const cx = padL + slotW * i + slotW / 2
              const x = cx - barW / 2
              const createdH = (b.createdCount / yMax) * plotH
              const resolvedH = (b.resolvedCount / yMax) * plotH
              const yCreated = baselineY - createdH
              const yResolved = yCreated - resolvedH
              const isHovered = hoveredIdx === i
              const barGap = createdH > 0 && resolvedH > 0 ? Math.min(2, resolvedH * 0.15) : 0
              const resolvedDrawH = Math.max(0, resolvedH - barGap)
              const resolvedRadius = Math.min(6, barW * 0.22)
              const createdRadius = resolvedH > 0 ? Math.min(4, barW * 0.16) : resolvedRadius

              return (
                <g
                  key={b.date}
                  className={`ao-slot-group ${isHovered ? 'is-hovered' : ''}`}
                  tabIndex={0}
                  aria-label={`${b.label}: ${b.createdCount} created, ${b.resolvedCount} resolved, ${b.openCount} open backlog`}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onFocus={() => setHoveredIdx(i)}
                  onBlur={() => setHoveredIdx(null)}
                >
                  <rect
                    x={padL + slotW * i + 2}
                    y={padT}
                    width={Math.max(4, slotW - 4)}
                    height={plotH}
                    rx={6}
                    fill={isHovered ? 'rgba(59, 130, 246, 0.06)' : 'transparent'}
                    className="ao-hover-band"
                  />

                  <g
                    className="ao-bar-anim"
                    style={{
                      transformOrigin: `${cx.toFixed(1)}px ${baselineY.toFixed(1)}px`,
                      animationDelay: `${Math.min(i * 35, 380)}ms`,
                    }}
                  >
                    {b.createdCount > 0 && (
                      <path
                        d={roundedTopBarPath(x, yCreated, barW, createdH, createdRadius)}
                        fill="url(#aoCreatedGrad)"
                        className="ao-bar-segment"
                      />
                    )}
                    {b.resolvedCount > 0 && (
                      <path
                        d={roundedTopBarPath(x, yResolved, barW, resolvedDrawH, resolvedRadius)}
                        fill="url(#aoResolvedGrad)"
                        className="ao-bar-segment"
                      />
                    )}
                  </g>

                  <text
                    x={cx}
                    y={H - 8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill={isHovered ? '#102A56' : '#475569'}
                    fontWeight={isHovered ? '700' : '400'}
                  >
                    {b.label}
                  </text>
                </g>
              )
            })}

            <path
              d={linePath}
              pathLength={1}
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="ao-spline-path"
              data-series="open-backlog"
            />
            {linePoints.map((pt, i) => {
              const isHovered = hoveredIdx === i
              return (
                <circle
                  key={`pt-${pt.date}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={isHovered ? 5.2 : 3.8}
                  fill="#F59E0B"
                  stroke="#FFFFFF"
                  strokeWidth={isHovered ? 2.2 : 1.8}
                  className="ao-spline-marker"
                  style={{ animationDelay: `${Math.min(200 + i * 35, 620)}ms` }}
                  pointerEvents="none"
                />
              )
            })}
          </g>
        </svg>
      </div>

      {activePoint && (
        <div
          className={`ao-chart-tooltip ${flipTooltipLeft ? 'is-flip-left' : ''}`}
          role="tooltip"
          style={{
            left: `${activeLeftPct.toFixed(2)}%`,
            top: `${Math.min(68, Math.max(22, ((activePoint.y / H) * 86))).toFixed(1)}%`,
          }}
        >
          <div className="ao-tooltip-date">{activePoint.label}</div>
          <div className="ao-tooltip-row">
            <span className="ao-tooltip-label">
              <i className="ao-legend-swatch is-created" />Created
            </span>
            <strong>{activePoint.createdCount}</strong>
          </div>
          <div className="ao-tooltip-row">
            <span className="ao-tooltip-label">
              <i className="ao-legend-swatch is-resolved" />Resolved
            </span>
            <strong>{activePoint.resolvedCount}</strong>
          </div>
          <div className="ao-tooltip-row">
            <span className="ao-tooltip-label">
              <i className="ao-legend-swatch is-open-dot" />Open Backlog
            </span>
            <strong>{activePoint.openCount}</strong>
          </div>
        </div>
      )}

      <div className="ao-chart-legend">
        <span><i className="ao-legend-swatch is-created" />Created</span>
        <span><i className="ao-legend-swatch is-resolved" />Resolved</span>
        <span><i className="ao-legend-line is-open" />Open Backlog</span>
      </div>
    </div>
  )
}

function TicketsReceivedChart({ series }) {
  const buckets = useMemo(() => bucketSeries(series, 10), [series])

  if (buckets.length === 0 || buckets.every((b) => b.createdCount === 0)) {
    return (
      <EmptyState
        title="No tickets received"
        description="Volume will plot here once tickets are submitted in this window."
      />
    )
  }

  const W = 360
  const H = 165
  const padL = 28
  const padR = 18
  const padT = 14
  const padB = 26
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const yMax = Math.max(4, Math.ceil(Math.max(...buckets.map((b) => b.createdCount)) / 4) * 4)

  const points = buckets.map((b, i) => ({
    x: padL + (buckets.length > 1 ? (i / (buckets.length - 1)) * plotW : plotW / 2),
    y: padT + plotH - (b.createdCount / yMax) * plotH,
    ...b,
  }))
  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ')
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : ''

  return (
    <div className="ao-chart-scroll">
      <svg
        className="ao-line-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Tickets received volume over time"
      >
        <defs>
          <linearGradient id="aoReceivedFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, yMax / 2, yMax].map((tick) => {
          const y = padT + plotH - (tick / yMax) * plotH
          return (
            <g key={tick}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#E2E8F0" strokeDasharray={tick === 0 ? undefined : '3 3'} />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#475569">{Math.round(tick)}</text>
            </g>
          )
        })}
        {areaPath && <path d={areaPath} fill="url(#aoReceivedFill)" />}
        <path d={linePath} fill="none" stroke="#2563EB" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((pt, i) => (
          <g key={pt.date}>
            <circle cx={pt.x} cy={pt.y} r="3" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.5">
              <title>{`${pt.label}: ${pt.createdCount} received`}</title>
            </circle>
            {(i === 0 || i === points.length - 1 || i === Math.floor(points.length / 2)) && (
              <text
                x={pt.x}
                y={H - 7}
                textAnchor={i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}
                fontSize="10"
                fill="#475569"
              >
                {pt.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

export function AdminOverviewSection({
  overview,
  overviewLoading,
  overviewError,
  days,
  onDaysChange,
  onRetry,
  health,
  onOpenHealthTab,
  onOpenAnalyticsTab,
  onSelectTicket,
}) {
  if (overviewLoading && !overview) {
    return (
      <section className="ao-card" aria-label="Loading admin overview">
        <div className="ao-card-body">
          <LoadingState label="Loading admin operational analytics..." rows={5} />
        </div>
      </section>
    )
  }

  if (overviewError && !overview) {
    return (
      <section className="ao-card" aria-label="Admin overview error">
        <div className="ao-card-body">
          <ErrorState message={overviewError} onRetry={onRetry} />
        </div>
      </section>
    )
  }

  const dailySeries = overview?.dailySeries || []
  const kpi = overview?.kpi || null
  const perf = overview?.performance || null
  const categories = overview?.categoryBreakdown || []
  const sat = overview?.satisfaction || null
  const activities = overview?.recentActivities || []
  const agents = overview?.agentPerformance || []
  const ops = overview?.operationalOverview || null

  const maxCategoryCount = Math.max(1, ...categories.map((c) => c.count || 0))
  const totalDistCount = Math.max(1, sat?.totalResponses || 0)

  const newDelta = computeDeltaLabel(kpi?.newTickets, kpi?.prevNewTickets)
  const resolvedDelta = computeDeltaLabel(kpi?.resolvedTickets, kpi?.prevResolvedTickets)
  const resTimeDelta =
    perf?.periodAvgResolutionHours != null && perf?.prevPeriodAvgResolutionHours != null && perf.prevPeriodAvgResolutionHours > 0
      ? Math.round(
          ((perf.periodAvgResolutionHours - perf.prevPeriodAvgResolutionHours) /
            perf.prevPeriodAvgResolutionHours) *
            100
        )
      : null

  const apiStatus = ops?.backendStatus || (health?.apiStatus === 'UP' ? 'UP' : health?.apiStatus || 'UNKNOWN')
  const apiUp = apiStatus === 'UP'
  const dbStatus = ops?.databaseStatus || (health?.dbStatus === 'UP' || health?.dbStatus === 'HEALTHY' ? 'UP' : health?.dbStatus || 'UNKNOWN')
  const dbUp = dbStatus === 'UP' || dbStatus === 'HEALTHY'
  const aiConfigured = ops ? Boolean(ops.aiConfigured) : Boolean(health?.aiStatus?.configured)
  const smtpConfigured = ops ? Boolean(ops.smtpConfigured) : null
  const warnings = ops?.recentWarnings || []

  const kpiCards = [
    {
      id: 'new',
      label: 'New Tickets',
      value: kpi?.newTickets ?? 0,
      sub: `Last ${days} days`,
      delta: newDelta,
      tone: 'blue',
    },
    {
      id: 'resolved',
      label: 'Resolved Tickets',
      value: kpi?.resolvedTickets ?? 0,
      sub: `Last ${days} days`,
      delta: resolvedDelta,
      tone: 'green',
    },
    {
      id: 'unresolved',
      label: 'Unresolved Tickets',
      value: kpi?.unresolvedTickets ?? 0,
      sub: 'Open + In Progress',
      delta: null,
      tone: 'amber',
    },
    {
      id: 'open',
      label: 'Open Tickets',
      value: kpi?.openTickets ?? 0,
      sub: 'Awaiting handling',
      delta: null,
      tone: 'violet',
    },
    {
      id: 'unassigned',
      label: 'Unassigned Tickets',
      value: kpi?.unassignedTickets ?? 0,
      sub: 'Needs agent assignment',
      delta: null,
      tone: 'red',
    },
  ]

  return (
    <div className="ao-root" aria-label="Admin dashboard overview">
      {overviewError && (
        <div className="ao-inline-error" role="alert">
          <span>{overviewError}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button>
        </div>
      )}

      {/* Row 1: Wide Ticket Status Overview (Left+Middle) + 2 Compact Performance Cards (Right) */}
      <div className="ao-top-grid">
        {/* Section A – Ticket Status Overview */}
        <section className="ao-card ao-span-left-mid" aria-label="Ticket Status Overview">
          <div className="ao-card-head">
            <div className="ao-card-title-wrap">
              <IconChart size={15} className="ao-head-icon" aria-hidden="true" />
              <h2 className="ao-card-title">Ticket Status Overview</h2>
            </div>
            <label className="ao-range-wrap">
              <span className="sr-only">Dashboard date range</span>
              <select
                className="ao-range-select"
                aria-label="Dashboard date range"
                value={days}
                onChange={(e) => onDaysChange(Number(e.target.value))}
              >
                {RANGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="ao-card-body">
            <StatusComboChart series={dailySeries} />
          </div>
        </section>

        {/* Section B – Compact Performance Cards */}
        <div className="ao-perf-stack">
          <section className="ao-card ao-perf-card" aria-label="Average Resolution Time">
            <div className="ao-perf-head">
              <span className="ao-perf-label">Average Resolution Time</span>
              <span className="ao-perf-icon is-blue" aria-hidden="true"><IconClock size={15} /></span>
            </div>
            <strong className="ao-perf-value">{formatDurationHours(perf?.avgResolutionHours)}</strong>
            <div className="ao-perf-meta">
              {perf?.resolvedSampleCount > 0 ? (
                <span>Based on {perf.resolvedSampleCount} resolved ticket{perf.resolvedSampleCount === 1 ? '' : 's'}</span>
              ) : (
                <span>No resolved tickets yet</span>
              )}
              {resTimeDelta !== null ? (
                <span className={`ao-delta ${resTimeDelta <= 0 ? 'is-good' : 'is-warn'}`}>
                  {resTimeDelta > 0 ? '+' : ''}{resTimeDelta}% vs prev period
                </span>
              ) : (
                <span className="ao-target-note">No SLA target configured</span>
              )}
            </div>
          </section>

          <section className="ao-card ao-perf-card" aria-label="Average First Response Time">
            <div className="ao-perf-head">
              <span className="ao-perf-label">Average First Response Time</span>
              <span className="ao-perf-icon is-green" aria-hidden="true"><IconActivity size={15} /></span>
            </div>
            <strong className="ao-perf-value">{formatDurationHours(perf?.avgFirstResponseHours)}</strong>
            <div className="ao-perf-meta">
              {perf?.firstResponseSampleCount > 0 ? (
                <span>Based on {perf.firstResponseSampleCount} ticket{perf.firstResponseSampleCount === 1 ? '' : 's'} with public staff reply</span>
              ) : (
                <span>No staff public replies yet</span>
              )}
              <span className="ao-target-note">No SLA target configured</span>
            </div>
          </section>
        </div>
      </div>

      {/* Section C – Horizontal 5-Card KPI Strip */}
      <section className="ao-kpi-strip" aria-label="Ticket KPI strip">
        {kpiCards.map((card) => (
          <article key={card.id} className={`ao-kpi-card is-${card.tone}`}>
            <span className="ao-kpi-label">{card.label}</span>
            <div className="ao-kpi-row">
              <strong className="ao-kpi-val">{card.value}</strong>
              {card.delta && (
                <span className={`ao-delta ${card.delta.positive ? 'is-good' : 'is-warn'}`}>
                  {card.delta.text}
                </span>
              )}
            </div>
            <span className="ao-kpi-sub">{card.sub}</span>
          </article>
        ))}
      </section>

      {/* Lower 3-Column Bento Grid: Left ~42% | Middle ~29% | Right ~29% */}
      <div className="ao-three-col">
        {/* Section D – Tickets by Category (Left) */}
        <section className="ao-card" aria-label="Tickets by Category">
          <div className="ao-card-head">
            <div className="ao-card-title-wrap">
              <IconTag size={15} className="ao-head-icon" aria-hidden="true" />
              <h2 className="ao-card-title">Tickets by Category</h2>
            </div>
            <span className="ao-head-meta">{categories.length} groups</span>
          </div>
          <div className="ao-card-body">
            {categories.length === 0 ? (
              <EmptyState title="No categorized tickets" description="Category bars appear once tickets are submitted." />
            ) : (
              <ul className="ao-hbar-list">
                {categories.slice(0, 7).map((cat) => {
                  const pct = Math.round(((cat.count || 0) / maxCategoryCount) * 100)
                  return (
                    <li key={cat.categoryName} className="ao-hbar-row">
                      <span className="ao-hbar-label" title={cat.categoryName}>{cat.categoryName}</span>
                      <div className="ao-hbar-track" aria-hidden="true">
                        <div className="ao-hbar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <strong className="ao-hbar-val">{cat.count}</strong>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Section E – Customer Satisfaction (Middle) */}
        <section className="ao-card" aria-label="Customer Satisfaction">
          <div className="ao-card-head">
            <div className="ao-card-title-wrap">
              <IconStar size={15} className="ao-head-icon is-amber" aria-hidden="true" />
              <h2 className="ao-card-title">Customer Satisfaction</h2>
            </div>
          </div>
          <div className="ao-card-body">
            {!sat || sat.totalResponses === 0 ? (
              <EmptyState title="No feedback ratings yet" description="Ratings appear after customers rate resolved tickets." />
            ) : (
              <div className="ao-csat-wrap">
                <div className="ao-csat-top">
                  <div className="ao-csat-score">
                    <strong>{sat.averageRating != null ? sat.averageRating.toFixed(1) : '—'}</strong>
                    <span>/ 5</span>
                  </div>
                  <div className="ao-csat-meta">
                    <span>{sat.totalResponses} response{sat.totalResponses === 1 ? '' : 's'}</span>
                    {sat.satisfactionPercent != null && (
                      <span className="ao-csat-pct">{sat.satisfactionPercent.toFixed(1)}% rated 4–5★</span>
                    )}
                  </div>
                </div>
                <ul className="ao-dist-list">
                  {(sat.distribution || []).map((b) => {
                    const pct = Math.round(((b.count || 0) / totalDistCount) * 100)
                    return (
                      <li key={b.stars} className="ao-dist-row">
                        <span className="ao-dist-star">{b.stars}★</span>
                        <div className="ao-dist-track" aria-hidden="true">
                          <div className="ao-dist-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="ao-dist-count">{b.count}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* Section F – Tickets Received (Right) */}
        <section className="ao-card" aria-label="Tickets Received">
          <div className="ao-card-head">
            <div className="ao-card-title-wrap">
              <IconActivity size={15} className="ao-head-icon" aria-hidden="true" />
              <h2 className="ao-card-title">Tickets Received</h2>
            </div>
            <span className="ao-head-meta">{days}d volume</span>
          </div>
          <div className="ao-card-body">
            <TicketsReceivedChart series={dailySeries} />
          </div>
        </section>

        {/* Section H – Agent Performance (Left) */}
        <section className="ao-card" aria-label="Agent Performance">
          <div className="ao-card-head">
            <div className="ao-card-title-wrap">
              <IconUsers size={15} className="ao-head-icon" aria-hidden="true" />
              <h2 className="ao-card-title">Agent Performance</h2>
            </div>
            <button type="button" className="ao-link-btn" onClick={() => onOpenAnalyticsTab?.()}>
              Workload <IconArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
          <div className="ao-card-body">
            {agents.length === 0 ? (
              <EmptyState title="No agents configured" description="Promote a user to AGENT to view performance metrics." />
            ) : (
              <ul className="ao-agent-list">
                {agents.slice(0, 5).map((agent) => {
                  const openWorkload = (agent.openCount || 0) + (agent.inProgressCount || 0)
                  const doneCount = (agent.resolvedCount || 0) + (agent.closedCount || 0)
                  return (
                    <li key={agent.agentId} className="ao-agent-row">
                      <div className="ao-agent-top">
                        <div className="ao-agent-id">
                          <Avatar name={agent.agentName} size="sm" />
                          <div className="ao-agent-names">
                            <strong>{agent.agentName}</strong>
                            <span>
                              {agent.assignedCount} assigned · {openWorkload} active · {doneCount} done
                              {agent.avgResolutionHours != null ? ` · avg ${formatDurationHours(agent.avgResolutionHours)}` : ''}
                            </span>
                          </div>
                        </div>
                        <span className="ao-agent-pct">{Math.round(agent.resolutionSharePercent || 0)}%</span>
                      </div>
                      <div
                        className="ao-agent-bar-track"
                        role="progressbar"
                        aria-label={`${agent.agentName} resolved share`}
                        aria-valuenow={Math.round(agent.resolutionSharePercent || 0)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <div
                          className="ao-agent-bar-fill"
                          style={{ width: `${Math.min(100, Math.max(0, agent.resolutionSharePercent || 0))}%` }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Section G – Recent Activities (Middle) */}
        <section className="ao-card" aria-label="Recent Activities">
          <div className="ao-card-head">
            <div className="ao-card-title-wrap">
              <IconClock size={15} className="ao-head-icon" aria-hidden="true" />
              <h2 className="ao-card-title">Recent Activities</h2>
            </div>
          </div>
          <div className="ao-card-body">
            {activities.length === 0 ? (
              <EmptyState title="No recent activities" description="Real ticket, assignment, and reply events appear here." />
            ) : (
              <ul className="ao-activity-list">
                {activities.slice(0, 8).map((ev) => {
                  const meta = formatActivityType(ev.eventType)
                  return (
                    <li key={ev.id} className="ao-activity-row">
                      <div className="ao-activity-main">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {ev.ticketId ? (
                          <button
                            type="button"
                            className="ao-activity-link"
                            onClick={() => onSelectTicket?.(ev.ticketId)}
                          >
                            {ev.summary}
                          </button>
                        ) : (
                          <span className="ao-activity-text">{ev.summary}</span>
                        )}
                      </div>
                      <span className="ao-activity-meta">
                        {ev.actorName ? `${ev.actorName} · ` : ''}
                        {formatRelativeTime(ev.timestamp)}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Section I – Operational Overview / System Health (Right) */}
        <section className="ao-card" aria-label="Operational Overview">
          <div className="ao-card-head">
            <div className="ao-card-title-wrap">
              <IconServer size={15} className="ao-head-icon" aria-hidden="true" />
              <h2 className="ao-card-title">System Health</h2>
            </div>
            <button type="button" className="ao-link-btn" onClick={() => onOpenHealthTab?.()}>
              Details <IconArrowRight size={13} aria-hidden="true" />
            </button>
          </div>
          <div className="ao-card-body">
            <span className="ao-ops-subtitle">Operational Overview</span>
            <ul className="ao-ops-list">
              <li className="ao-ops-row">
                <span>Backend API</span>
                <Badge tone={apiUp ? 'success' : 'error'}>{apiUp ? 'Online' : apiStatus}</Badge>
              </li>
              <li className="ao-ops-row">
                <span>Database</span>
                <Badge tone={dbUp ? 'success' : 'warning'}>{dbUp ? 'Healthy' : dbStatus}</Badge>
              </li>
              <li className="ao-ops-row">
                <span>AI Service</span>
                <Badge tone={aiConfigured ? 'success' : 'info'}>
                  {aiConfigured ? 'Active' : 'Fallback Mode'}
                </Badge>
              </li>
              <li className="ao-ops-row">
                <span>Email Service (SMTP)</span>
                <Badge tone={smtpConfigured ? 'info' : 'neutral'}>
                  {smtpConfigured === null ? 'Unknown' : smtpConfigured ? 'Configured' : 'Not Configured'}
                </Badge>
              </li>
            </ul>

            <div className="ao-warnings-box">
              <span className="ao-warnings-title">
                <IconAlert size={13} aria-hidden="true" /> Recent Operational Warnings
              </span>
              {warnings.length === 0 ? (
                <span className="ao-warnings-empty">
                  {aiConfigured ? 'No recent AI warnings logged.' : 'AI key unset; fallback mode active.'}
                </span>
              ) : (
                <ul className="ao-warnings-list">
                  {warnings.slice(0, 3).map((w, idx) => (
                    <li key={`${w.feature}-${idx}`}>
                      <strong>{w.feature}</strong> · {w.errorType} ({w.latencyMs}ms)
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
