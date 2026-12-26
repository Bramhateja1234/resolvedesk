import { useMemo, useState } from 'react'
import { EmptyState } from './ui/Feedback'

function toDayKey(dateValue) {
  if (!dateValue) return null
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().slice(0, 10)
}

function buildTrendBuckets(tickets, days) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const buckets = []
  const map = new Map()
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(today)
    d.setDate(today.getDate() - offset)
    const key = d.toISOString().slice(0, 10)
    const label =
      days <= 7
        ? d.toLocaleDateString(undefined, { weekday: 'short' })
        : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    const entry = { key, label, created: 0, resolved: 0 }
    buckets.push(entry)
    map.set(key, entry)
  }

  for (const ticket of tickets || []) {
    const createdKey = toDayKey(ticket.createdAt)
    if (createdKey && map.has(createdKey)) {
      map.get(createdKey).created += 1
    }
    const resolvedKey = toDayKey(ticket.resolvedAt || (ticket.status === 'CLOSED' ? ticket.closedAt : null))
    if (resolvedKey && map.has(resolvedKey)) {
      map.get(resolvedKey).resolved += 1
    }
  }

  if (days > 10) {
    // Group 30 days into 6 clean 5-day intervals so chart points stay airy and legible
    const grouped = []
    for (let i = 0; i < buckets.length; i += 5) {
      const slice = buckets.slice(i, i + 5)
      if (slice.length === 0) continue
      grouped.push({
        key: slice[0].key,
        label: slice[0].label,
        created: slice.reduce((sum, item) => sum + item.created, 0),
        resolved: slice.reduce((sum, item) => sum + item.resolved, 0),
      })
    }
    return grouped
  }

  return buckets
}

function buildSmoothPath(points) {
  if (!points.length) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const current = points[i]
    const next = points[i + 1]
    const midX = ((current.x + next.x) / 2).toFixed(1)
    path += ` C ${midX} ${current.y.toFixed(1)}, ${midX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`
  }
  return path
}

export function TicketTrendsChart({
  tickets = [],
  title = 'Ticket Trends',
  defaultDays = 7,
  resolvedLabel = 'Resolved',
  createdLabel = 'Created',
}) {
  const [days, setDays] = useState(defaultDays)
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const buckets = useMemo(() => buildTrendBuckets(tickets, days), [tickets, days])
  const hasAnyPoints = tickets.length > 0

  const width = 460
  const height = 190
  const padLeft = 32
  const padRight = 16
  const padTop = 18
  const padBottom = 28
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom

  const maxVal = Math.max(
    4,
    ...buckets.map((b) => Math.max(b.created, b.resolved))
  )
  const yTicks = [0, Math.ceil(maxVal / 2), maxVal]

  const createdPoints = buckets.map((bucket, idx) => ({
    x: padLeft + (buckets.length > 1 ? (idx / (buckets.length - 1)) * plotW : plotW / 2),
    y: padTop + plotH - (bucket.created / maxVal) * plotH,
    ...bucket,
  }))
  const resolvedPoints = buckets.map((bucket, idx) => ({
    x: padLeft + (buckets.length > 1 ? (idx / (buckets.length - 1)) * plotW : plotW / 2),
    y: padTop + plotH - (bucket.resolved / maxVal) * plotH,
    ...bucket,
  }))

  const createdPath = buildSmoothPath(createdPoints)
  const resolvedPath = buildSmoothPath(resolvedPoints)
  const activeBucket = hoveredIdx !== null ? buckets[hoveredIdx] : null

  return (
    <div className="trend-chart-widget">
      <div className="trend-chart-toolbar">
        <div className="trend-chart-legend" aria-label={`${title} legend`}>
          <span>
            <i className="trend-dot trend-dot--created" aria-hidden="true" />
            {createdLabel}
          </span>
          <span>
            <i className="trend-dot trend-dot--resolved" aria-hidden="true" />
            {resolvedLabel}
          </span>
        </div>
        <div className="trend-period-pills" role="group" aria-label="Chart time range">
          <button
            type="button"
            className={days === 7 ? 'active' : ''}
            onClick={() => setDays(7)}
          >
            This Week
          </button>
          <button
            type="button"
            className={days === 30 ? 'active' : ''}
            onClick={() => setDays(30)}
          >
            Last 30 Days
          </button>
        </div>
      </div>

      {!hasAnyPoints ? (
        <EmptyState
          title="No trend activity yet"
          description="Ticket creation and resolution trends will plot automatically as tickets arrive."
        />
      ) : (
        <div className="trend-svg-wrap">
          {activeBucket && (
            <div className="trend-hover-pill" role="status">
              <strong>{activeBucket.label}</strong>
              <span>
                {createdLabel}: {activeBucket.created}
              </span>
              <span>
                {resolvedLabel}: {activeBucket.resolved}
              </span>
            </div>
          )}
          <svg
            className="trend-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${title} showing ${createdLabel.toLowerCase()} and ${resolvedLabel.toLowerCase()} tickets over ${days} days`}
          >
            <defs>
              <linearGradient id="trendCreatedArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="trendResolvedArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.16" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => {
              const y = padTop + plotH - (tick / maxVal) * plotH
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10.5"
                    fill="#64748b"
                  >
                    {tick}
                  </text>
                </g>
              )
            })}

            {createdPoints.length > 1 && (
              <path
                d={`${createdPath} L ${createdPoints[createdPoints.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${createdPoints[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`}
                fill="url(#trendCreatedArea)"
              />
            )}
            {resolvedPoints.length > 1 && (
              <path
                d={`${resolvedPath} L ${resolvedPoints[resolvedPoints.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${resolvedPoints[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`}
                fill="url(#trendResolvedArea)"
              />
            )}

            <path
              d={createdPath}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d={resolvedPath}
              fill="none"
              stroke="#10b981"
              strokeWidth="2.4"
              strokeLinecap="round"
            />

            {buckets.map((bucket, idx) => {
              const cp = createdPoints[idx]
              const rp = resolvedPoints[idx]
              return (
                <g
                  key={bucket.key}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  <circle
                    cx={cp.x}
                    cy={cp.y}
                    r={hoveredIdx === idx ? 5 : 3.5}
                    fill="#ffffff"
                    stroke="#2563eb"
                    strokeWidth="2.2"
                  />
                  <circle
                    cx={rp.x}
                    cy={rp.y}
                    r={hoveredIdx === idx ? 5 : 3.5}
                    fill="#ffffff"
                    stroke="#10b981"
                    strokeWidth="2.2"
                  />
                  <text
                    x={cp.x}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10.5"
                    fill="#64748b"
                  >
                    {bucket.label}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>
      )}
    </div>
  )
}

export function CompletionRing({ percent = 0, label = 'Completed', size = 84 }) {
  const safePercent = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)))
  const strokeWidth = 8
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference - (safePercent / 100) * circumference

  return (
    <div className="completion-ring-wrap">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${safePercent}% ${label.toLowerCase()}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#10b981"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset 400ms ease' }}
        />
        <text
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="16"
          fontWeight="700"
          fill="#102a56"
        >
          {safePercent}%
        </text>
      </svg>
      <span>{label}</span>
    </div>
  )
}
