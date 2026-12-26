import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { Input, Select } from '../ui/FormControls'
import {
  IconActivity,
  IconAlert,
  IconCalendar,
  IconChart,
  IconCheck,
  IconCheckSquare,
  IconClock,
  IconRefresh,
  IconTag,
  IconTicket,
} from '../ui/Icons'
import { Table } from '../ui/Navigation'
import { Card } from '../ui/Surface'

const PRESET_OPTIONS = [
  { value: 'TODAY', label: 'Today' },
  { value: 'LAST_7_DAYS', label: 'Last 7 Days' },
  { value: 'LAST_30_DAYS', label: 'Last 30 Days' },
  { value: 'CUSTOM', label: 'Custom Range' },
]

const STATUS_COLORS = {
  OPEN: '#3B82F6',
  IN_PROGRESS: '#F59E0B',
  RESOLVED: '#10B981',
  CLOSED: '#64748B',
}

const PRIORITY_COLORS = {
  LOW: '#64748B',
  MEDIUM: '#3B82F6',
  HIGH: '#F59E0B',
  CRITICAL: '#EA580C',
  URGENT: '#DC2626',
}

const CATEGORY_COLORS = [
  '#2563EB',
  '#0EA5E9',
  '#10B981',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#14B8A6',
  '#64748B',
]

function toLocalIsoDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getDefaultCustomDates() {
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 29)
  return { fromDate: toLocalIsoDate(start), toDate: toLocalIsoDate(end) }
}

function validateCustomDates(fromDate, toDate) {
  if (!fromDate || !toDate) return 'Select both start and end dates.'
  if (fromDate > toDate) return 'Start date must be on or before end date.'
  const startMs = new Date(`${fromDate}T00:00:00`).getTime()
  const endMs = new Date(`${toDate}T00:00:00`).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 'Enter valid calendar dates.'
  const spanDays = Math.floor((endMs - startMs) / 86400000) + 1
  if (spanDays > 366) return 'Custom date range cannot exceed 366 days.'
  return ''
}

function formatDurationHours(hours) {
  if (typeof hours !== 'number' || Number.isNaN(hours) || hours < 0) return 'Unavailable'
  if (hours === 0) return '< 1 min'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${hours.toFixed(1)} hrs`
  return `${(hours / 24).toFixed(1)} days`
}

/**
 * Fritsch-Carlson monotone cubic Hermite spline.
 * Smoothly interpolates exact data points without overshooting.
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
    path += ` C ${(p0.x + seg).toFixed(2)} ${(p0.y + m[i] * seg).toFixed(2)}, ${(p1.x - seg).toFixed(2)} ${(p1.y - m[i + 1] * seg).toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
  }
  return path
}

function buildAreaPath(linePath, points, baselineY) {
  if (!linePath || points.length === 0) return ''
  return `${linePath} L ${points[points.length - 1].x.toFixed(2)} ${baselineY.toFixed(2)} L ${points[0].x.toFixed(2)} ${baselineY.toFixed(2)} Z`
}

function CreatedResolvedTrendChart({ trend = [] }) {
  const [hoverIdx, setHoverIdx] = useState(null)
  const hasActivity = trend.some((pt) => (pt.createdCount || 0) > 0 || (pt.resolvedCount || 0) > 0)

  if (!hasActivity) {
    return (
      <div className="arpt-chart-empty">
        <EmptyState
          icon={<IconActivity size={18} />}
          title="No trend activity in this period"
          description="No assigned tickets were created or resolved by you in the selected date range."
        />
      </div>
    )
  }

  const width = 680
  const height = 240
  const padL = 36
  const padR = 18
  const padT = 18
  const padB = 34
  const plotW = width - padL - padR
  const plotH = height - padT - padB
  const maxRaw = Math.max(
    1,
    ...trend.map((pt) => Math.max(pt.createdCount || 0, pt.resolvedCount || 0))
  )
  const maxVal = Math.max(4, Math.ceil(maxRaw * 1.15))
  const stepX = trend.length > 1 ? plotW / (trend.length - 1) : 0
  const xOf = (i) => (trend.length === 1 ? padL + plotW / 2 : padL + i * stepX)
  const yOf = (val) => padT + plotH - (val / maxVal) * plotH
  const baselineY = padT + plotH

  const createdPts = trend.map((pt, i) => ({ x: xOf(i), y: yOf(pt.createdCount || 0) }))
  const resolvedPts = trend.map((pt, i) => ({ x: xOf(i), y: yOf(pt.resolvedCount || 0) }))
  const createdLine = buildMonotoneSplinePath(createdPts)
  const resolvedLine = buildMonotoneSplinePath(resolvedPts)

  const labelStep = Math.max(1, Math.ceil(trend.length / 8))
  const activePt = hoverIdx != null ? trend[hoverIdx] : null

  return (
    <div className="arpt-trend-wrap">
      <svg
        className="arpt-trend-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Created versus resolved ticket trend chart"
      >
        <defs>
          <linearGradient id="arptCreatedGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="arptResolvedGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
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

        {trend.length > 1 && (
          <>
            <path d={buildAreaPath(createdLine, createdPts, baselineY)} fill="url(#arptCreatedGrad)" />
            <path d={buildAreaPath(resolvedLine, resolvedPts, baselineY)} fill="url(#arptResolvedGrad)" />
            <path
              d={createdLine}
              fill="none"
              stroke="#3B82F6"
              strokeWidth="2.5"
              strokeLinecap="round"
              pathLength="1"
              className="arpt-spline"
            />
            <path
              d={resolvedLine}
              fill="none"
              stroke="#10B981"
              strokeWidth="2.5"
              strokeLinecap="round"
              pathLength="1"
              className="arpt-spline"
            />
          </>
        )}

        {trend.map((pt, i) => {
          const x = xOf(i)
          const showLabel =
            trend.length <= 8 || i === 0 || i === trend.length - 1 || i % labelStep === 0
          return (
            <g
              key={pt.date}
              tabIndex="0"
              role="button"
              aria-label={`${pt.label}: ${pt.createdCount} created, ${pt.resolvedCount} resolved`}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              onFocus={() => setHoverIdx(i)}
              onBlur={() => setHoverIdx(null)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <rect
                x={x - Math.max(10, stepX / 2)}
                y={padT}
                width={Math.max(20, stepX)}
                height={plotH + padB}
                fill="transparent"
              />
              {hoverIdx === i && (
                <line
                  x1={x}
                  x2={x}
                  y1={padT}
                  y2={baselineY}
                  stroke="#94A3B8"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              )}
              <circle
                cx={createdPts[i].x}
                cy={createdPts[i].y}
                r={hoverIdx === i ? 5 : 3.5}
                fill="#3B82F6"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle
                cx={resolvedPts[i].x}
                cy={resolvedPts[i].y}
                r={hoverIdx === i ? 5 : 3.5}
                fill="#10B981"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              {showLabel && (
                <text x={x} y={height - 10} textAnchor="middle" fontSize="11" fill="#475569">
                  {pt.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {activePt && (
        <div className="arpt-tooltip" role="status">
          <strong>{activePt.label}</strong>
          <span style={{ color: '#2563EB' }}>Created (assigned): {activePt.createdCount}</span>
          <span style={{ color: '#059669' }}>Resolved (by you): {activePt.resolvedCount}</span>
        </div>
      )}

      <div className="arpt-legend">
        <span className="arpt-legend-item">
          <span className="arpt-legend-dot" style={{ background: '#3B82F6' }} />
          Created (currently assigned)
        </span>
        <span className="arpt-legend-item">
          <span className="arpt-legend-dot" style={{ background: '#10B981' }} />
          Resolved (attributed to you)
        </span>
      </div>
    </div>
  )
}

function HorizontalBarChart({ items = [], colorMap = {}, palette = CATEGORY_COLORS, emptyTitle, ariaLabel }) {
  const total = items.reduce((sum, item) => sum + (item.count || 0), 0)
  const maxCount = Math.max(1, ...items.map((item) => item.count || 0))

  if (total === 0) {
    return (
      <div className="arpt-chart-empty">
        <EmptyState
          icon={<IconChart size={18} />}
          title={emptyTitle || 'No data available'}
          description="Distribution bars will populate once tickets are assigned to you."
        />
      </div>
    )
  }

  return (
    <div className="arpt-bars" role="img" aria-label={ariaLabel}>
      {items.map((item, idx) => {
        const pct = Math.round(((item.count || 0) / total) * 100)
        const barW = Math.max(item.count > 0 ? 4 : 0, Math.round(((item.count || 0) / maxCount) * 100))
        const color = colorMap[item.key] || palette[idx % palette.length]
        return (
          <div key={item.key} className="arpt-bar-row">
            <div className="arpt-bar-meta">
              <span className="arpt-bar-label">
                <span className="arpt-legend-dot" style={{ background: color }} aria-hidden="true" />
                {item.label}
              </span>
              <span className="arpt-bar-value">
                <strong>{item.count}</strong> ({pct}%)
              </span>
            </div>
            <div className="arpt-bar-track">
              <div
                className="arpt-bar-fill"
                style={{ width: `${barW}%`, background: color }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function AgentReportsPage({ refreshVersion = 0 }) {
  const defaults = useMemo(() => getDefaultCustomDates(), [])
  const [range, setRange] = useState('LAST_30_DAYS')
  const [customFrom, setCustomFrom] = useState(defaults.fromDate)
  const [customTo, setCustomTo] = useState(defaults.toDate)
  const [validationError, setValidationError] = useState('')

  const [applied, setApplied] = useState({
    range: 'LAST_30_DAYS',
    fromDate: '',
    toDate: '',
  })

  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [localTick, setLocalTick] = useState(0)
  const reqSeqRef = useRef(0)

  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadReport() {
      try {
        const params = { range: applied.range }
        if (applied.range === 'CUSTOM') {
          params.fromDate = applied.fromDate
          params.toDate = applied.toDate
        }
        const { data } = await api.get('/reports/agent/overview', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && data.summary) {
          setReport(data)
          setError('')
        } else {
          setError('Unable to parse agent report data.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load your performance reports'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadReport()
    return () => {
      cancelled = true
    }
  }, [applied, localTick, refreshVersion])

  const triggerRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setLocalTick((t) => t + 1)
  }, [])

  function handlePresetChange(nextRange) {
    setRange(nextRange)
    setValidationError('')
    if (nextRange !== 'CUSTOM') {
      setLoading(true)
      setError('')
      setApplied({ range: nextRange, fromDate: '', toDate: '' })
    }
  }

  function handleApplyCustom(event) {
    event?.preventDefault()
    const err = validateCustomDates(customFrom, customTo)
    if (err) {
      setValidationError(err)
      return
    }
    setValidationError('')
    setLoading(true)
    setError('')
    setApplied({ range: 'CUSTOM', fromDate: customFrom, toDate: customTo })
  }

  function handleReset() {
    setRange('LAST_30_DAYS')
    setCustomFrom(defaults.fromDate)
    setCustomTo(defaults.toDate)
    setValidationError('')
    setLoading(true)
    setError('')
    setApplied({ range: 'LAST_30_DAYS', fromDate: '', toDate: '' })
  }

  const summary = report?.summary
  const categoryItems = useMemo(
    () =>
      (report?.categoryDistribution || []).map((c) => ({
        key: c.categoryName,
        label: c.categoryName,
        count: c.totalAssigned,
      })),
    [report?.categoryDistribution]
  )

  const kpiCards = [
    {
      key: 'total',
      label: 'Total Assigned',
      tone: 'blue',
      icon: <IconTicket size={16} />,
      value: summary ? String(summary.totalAssigned) : '—',
      sub: 'Current ownership snapshot',
    },
    {
      key: 'open',
      label: 'Open',
      tone: 'sky',
      icon: <IconAlert size={16} />,
      value: summary ? String(summary.openTickets) : '—',
      sub: 'Currently awaiting progress',
    },
    {
      key: 'in-progress',
      label: 'In Progress',
      tone: 'amber',
      icon: <IconActivity size={16} />,
      value: summary ? String(summary.inProgressTickets) : '—',
      sub: 'Actively being worked',
    },
    {
      key: 'resolved',
      label: 'Resolved',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: summary ? String(summary.resolvedTickets) : '—',
      sub: summary ? `${summary.closedTickets} closed currently` : 'Currently resolved',
    },
    {
      key: 'resolved-period',
      label: 'Resolved During Period',
      tone: 'green',
      icon: <IconCheckSquare size={16} />,
      value: summary ? String(summary.resolvedInPeriod) : '—',
      sub: summary
        ? `${summary.auditAttributedResolutions} audit-verified · ${summary.legacyFallbackResolutions} legacy`
        : 'Attributed to you',
    },
    {
      key: 'avg-resolution',
      label: 'Average Resolution Time',
      tone: 'blue',
      icon: <IconClock size={16} />,
      value: summary?.avgResolutionHours != null ? formatDurationHours(summary.avgResolutionHours) : 'Unavailable',
      muted: summary?.avgResolutionHours == null,
      sub:
        summary?.resolutionSampleCount > 0
          ? `Mean of ${summary.resolutionSampleCount} resolved ticket${summary.resolutionSampleCount === 1 ? '' : 's'}`
          : 'No valid resolution timestamps',
    },
    {
      key: 'avg-response',
      label: 'Average First Response Time',
      tone: 'purple',
      icon: <IconClock size={16} />,
      value: summary?.avgFirstResponseHours != null ? formatDurationHours(summary.avgFirstResponseHours) : 'Unavailable',
      muted: summary?.avgFirstResponseHours == null,
      sub:
        summary?.firstResponseSampleCount > 0
          ? `Your first public reply (${summary.firstResponseSampleCount} ticket${summary.firstResponseSampleCount === 1 ? '' : 's'})`
          : 'No public replies in period',
    },
  ]

  return (
    <div className="arpt-root">
      <header className="arpt-header">
        <div className="arpt-header-copy">
          <h1 className="arpt-title">Reports</h1>
          <p className="arpt-subtitle">
            Review your ticket workload and resolution performance
            {report ? ` · ${report.fromDate} to ${report.toDate}` : ''}.
          </p>
        </div>

        <div className="arpt-header-actions">
          {report?.timezone && (
            <span className="arpt-tz-pill" title="Server timezone used for report boundaries">
              <IconCalendar size={13} aria-hidden="true" />
              {report.timezone}
            </span>
          )}
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      <Card>
        <form className="arpt-filter-panel" onSubmit={handleApplyCustom} noValidate>
          <div className="arpt-filter-row">
            <label className="arpt-field">
              <span>Date Range</span>
              <Select
                size="sm"
                aria-label="Report date range"
                value={range}
                onChange={(e) => handlePresetChange(e.target.value)}
              >
                {PRESET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </label>

            {range === 'CUSTOM' && (
              <>
                <label className="arpt-field">
                  <span>Start Date</span>
                  <Input
                    type="date"
                    size="sm"
                    aria-label="Start date"
                    value={customFrom}
                    onChange={(e) => {
                      setCustomFrom(e.target.value)
                      if (validationError) setValidationError('')
                    }}
                  />
                </label>
                <label className="arpt-field">
                  <span>End Date</span>
                  <Input
                    type="date"
                    size="sm"
                    aria-label="End date"
                    value={customTo}
                    onChange={(e) => {
                      setCustomTo(e.target.value)
                      if (validationError) setValidationError('')
                    }}
                  />
                </label>
                <Button type="submit" variant="primary" size="sm">
                  Apply Range
                </Button>
              </>
            )}

            <div className="arpt-filter-reset">
              <Button variant="secondary" size="sm" onClick={handleReset}>
                Reset Range
              </Button>
            </div>
          </div>

          {validationError && (
            <Alert variant="warning">{validationError}</Alert>
          )}
        </form>
      </Card>

      {loading && !report ? (
        <Card>
          <div className="arpt-state-pad">
            <LoadingState label="Generating your personal report..." rows={6} />
          </div>
        </Card>
      ) : error && !report ? (
        <Card>
          <div className="arpt-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        </Card>
      ) : (
        <>
          <section className="arpt-kpi-grid" aria-label="Agent report KPI metrics">
            {kpiCards.map((card) => (
              <div key={card.key} className={`arpt-kpi-card is-${card.tone}`}>
                <div className="arpt-kpi-top">
                  <span className="arpt-kpi-label">{card.label}</span>
                  <span className={`arpt-kpi-icon is-${card.tone}`}>{card.icon}</span>
                </div>
                <div className={`arpt-kpi-value ${card.muted ? 'is-muted' : ''}`}>
                  {card.value}
                </div>
                <span className="arpt-kpi-sub">{card.sub}</span>
              </div>
            ))}
          </section>

          <Card>
            <div className="arpt-card-head">
              <div>
                <h2>Created vs Resolved Trend</h2>
                <p>
                  {summary?.createdInPeriod ?? 0} created (currently assigned) ·{' '}
                  {summary?.resolvedInPeriod ?? 0} resolved by you
                  {summary?.reopenedSupported ? ` · ${summary.reopenedInPeriod} reopened` : ''} in selected period.
                </p>
              </div>
              <Badge tone="brand">
                {report?.fromDate} – {report?.toDate}
              </Badge>
            </div>
            <div className="arpt-card-body">
              <CreatedResolvedTrendChart trend={report?.trend || []} />
            </div>
          </Card>

          <section className="arpt-dist-grid">
            <Card>
              <div className="arpt-card-head">
                <div>
                  <h2>Status Distribution</h2>
                  <p>Current ownership breakdown across workflow statuses.</p>
                </div>
              </div>
              <div className="arpt-card-body">
                <HorizontalBarChart
                  items={report?.statusDistribution || []}
                  colorMap={STATUS_COLORS}
                  emptyTitle="No assigned tickets"
                  ariaLabel="Ticket distribution by status"
                />
              </div>
            </Card>

            <Card>
              <div className="arpt-card-head">
                <div>
                  <h2>Priority Distribution</h2>
                  <p>Current ownership breakdown by ticket priority.</p>
                </div>
              </div>
              <div className="arpt-card-body">
                <HorizontalBarChart
                  items={report?.priorityDistribution || []}
                  colorMap={PRIORITY_COLORS}
                  emptyTitle="No assigned tickets"
                  ariaLabel="Ticket distribution by priority"
                />
              </div>
            </Card>
          </section>

          <section className="arpt-bottom-grid">
            <Card>
              <div className="arpt-card-head">
                <div>
                  <h2>Category Distribution</h2>
                  <p>Assigned tickets grouped by support category.</p>
                </div>
                <Badge tone="info">
                  <IconTag size={12} />
                  {categoryItems.length} {categoryItems.length === 1 ? 'category' : 'categories'}
                </Badge>
              </div>
              <div className="arpt-card-body">
                <HorizontalBarChart
                  items={categoryItems}
                  emptyTitle="No category breakdown yet"
                  ariaLabel="Ticket distribution by category"
                />
              </div>
            </Card>

            <Card>
              <div className="arpt-card-head">
                <div>
                  <h2>Category Workload Summary</h2>
                  <p>Compact status breakdown per category for your current queue.</p>
                </div>
              </div>
              {!(report?.categoryDistribution || []).length ? (
                <div className="arpt-state-pad">
                  <EmptyState
                    icon={<IconTag size={18} />}
                    title="No category data yet"
                    description="Category rows appear once tickets are assigned to your account."
                  />
                </div>
              ) : (
                <div className="arpt-table-wrap">
                  <Table>
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Total</th>
                        <th>Open</th>
                        <th>In Progress</th>
                        <th>Resolved</th>
                        <th>Closed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.categoryDistribution.map((row) => (
                        <tr key={row.categoryName}>
                          <td className="arpt-cat-name">{row.categoryName}</td>
                          <td><strong>{row.totalAssigned}</strong></td>
                          <td>{row.openTickets}</td>
                          <td>{row.inProgressTickets}</td>
                          <td>{row.resolvedTickets}</td>
                          <td>{row.closedTickets}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              )}
            </Card>
          </section>

          {report?.attributionNote && (
            <Card>
              <div className="arpt-note">
                <strong>Metric Attribution &amp; Data Scope:</strong> {report.attributionNote}
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
