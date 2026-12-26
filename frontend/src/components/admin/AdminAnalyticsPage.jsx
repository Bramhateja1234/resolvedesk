import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { AiInsightsPanel } from '../AiInsightsPanel'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { Select } from '../ui/FormControls'
import {
  IconActivity,
  IconChart,
  IconCheck,
  IconClock,
  IconDownload,
  IconInbox,
  IconRefresh,
  IconStar,
  IconTag,
  IconUsers,
} from '../ui/Icons'
import { Table } from '../ui/Navigation'
import { Avatar, Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const PRESET_OPTIONS = [
  { value: '7', label: 'Last 7 Days' },
  { value: '14', label: 'Last 14 Days' },
  { value: '30', label: 'Last 30 Days' },
  { value: '90', label: 'Last 90 Days' },
  { value: 'custom', label: 'Custom Range' },
]

const STATUS_META = {
  OPEN: { label: 'Open', color: '#3B82F6' },
  IN_PROGRESS: { label: 'In Progress', color: '#F59E0B' },
  RESOLVED: { label: 'Resolved', color: '#10B981' },
  CLOSED: { label: 'Closed', color: '#64748B' },
}

const PRIORITY_META = {
  LOW: { label: 'Low', color: '#64748B' },
  MEDIUM: { label: 'Medium', color: '#3B82F6' },
  HIGH: { label: 'High', color: '#F59E0B' },
  CRITICAL: { label: 'Critical', color: '#EA580C' },
  URGENT: { label: 'Urgent', color: '#DC2626' },
}

const CATEGORY_PALETTE = [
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

function getPresetRange(days) {
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (days - 1))
  return { fromDate: toLocalIsoDate(start), toDate: toLocalIsoDate(end) }
}

function validateDateRange(fromDate, toDate) {
  if (!fromDate || !toDate) return 'Select both start and end dates.'
  if (fromDate > toDate) return 'Start date must be on or before end date.'
  const startMs = new Date(`${fromDate}T00:00:00`).getTime()
  const endMs = new Date(`${toDate}T00:00:00`).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 'Enter valid calendar dates.'
  const days = Math.floor((endMs - startMs) / 86400000) + 1
  if (days > 366) return 'Date range cannot exceed 366 days.'
  return ''
}

function formatDurationHours(hours) {
  if (typeof hours !== 'number' || Number.isNaN(hours) || hours < 0) return '—'
  if (hours === 0) return '< 1 min'
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`
  if (hours < 48) return `${hours.toFixed(1)} hrs`
  return `${(hours / 24).toFixed(1)} days`
}

function formatPercent(val) {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—'
  return `${val.toFixed(1)}%`
}

/**
 * Fritsch-Carlson monotone cubic Hermite spline.
 * Passes through every exact data point smoothly without overshooting.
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

function buildAreaPath(linePath, points, baselineY) {
  if (!linePath || points.length === 0) return ''
  const first = points[0]
  const last = points[points.length - 1]
  return `${linePath} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`
}

function TicketTrendChart({ trend = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const hasActivity = useMemo(
    () => trend.some((pt) => (pt.createdCount || 0) > 0 || (pt.resolvedCount || 0) > 0),
    [trend]
  )

  if (!Array.isArray(trend) || trend.length === 0 || !hasActivity) {
    return (
      <EmptyState
        icon={<IconChart size={18} />}
        title="No ticket activity in selected date range"
        description="Created and resolved trend lines will appear once tickets exist inside this window."
      />
    )
  }

  const W = 920
  const H = 260
  const padL = 42
  const padR = 26
  const padT = 20
  const padB = 34
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const baselineY = padT + plotH

  const maxVal = Math.max(
    1,
    ...trend.map((pt) => Math.max(pt.createdCount || 0, pt.resolvedCount || 0))
  )
  const yMax = Math.max(4, Math.ceil(maxVal / 4) * 4)
  const yTicks = [0, yMax / 4, yMax / 2, (yMax * 3) / 4, yMax]

  const xStep = trend.length === 1 ? 0 : plotW / (trend.length - 1)
  const createdPoints = trend.map((pt, i) => ({
    x: trend.length === 1 ? padL + plotW / 2 : padL + xStep * i,
    y: padT + plotH - ((pt.createdCount || 0) / yMax) * plotH,
    ...pt,
  }))
  const resolvedPoints = trend.map((pt, i) => ({
    x: trend.length === 1 ? padL + plotW / 2 : padL + xStep * i,
    y: padT + plotH - ((pt.resolvedCount || 0) / yMax) * plotH,
    ...pt,
  }))

  const createdPath = buildMonotoneSplinePath(createdPoints)
  const resolvedPath = buildMonotoneSplinePath(resolvedPoints)
  const createdArea = createdPoints.length > 1 ? buildAreaPath(createdPath, createdPoints, baselineY) : ''
  const resolvedArea = resolvedPoints.length > 1 ? buildAreaPath(resolvedPath, resolvedPoints, baselineY) : ''

  const labelStep = Math.max(1, Math.ceil(trend.length / 8))
  const animKey = trend.map((pt) => `${pt.date}:${pt.createdCount}:${pt.resolvedCount}`).join('|')
  const activePoint = hoveredIdx !== null ? createdPoints[hoveredIdx] : null
  const activeLeftPct = activePoint ? (activePoint.x / W) * 100 : 0
  const flipLeft = hoveredIdx !== null && hoveredIdx >= Math.max(2, trend.length - 3)
  const hitW = trend.length === 1 ? plotW : Math.max(18, xStep)

  return (
    <div className="aan-trend-wrap" onMouseLeave={() => setHoveredIdx(null)}>
      <div className="aan-chart-scroll">
        <svg
          className="aan-trend-svg"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Smooth ticket trend chart showing created and resolved tickets over the selected date range"
        >
          <defs>
            <linearGradient id="aanCreatedArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id="aanResolvedArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.20" />
              <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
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
                <text x={padL - 10} y={y + 4} textAnchor="end" fontSize="11.5" fill="#475569">
                  {Math.round(tick)}
                </text>
              </g>
            )
          })}

          <g key={animKey}>
            {createdArea && <path d={createdArea} fill="url(#aanCreatedArea)" className="aan-area" />}
            {resolvedArea && <path d={resolvedArea} fill="url(#aanResolvedArea)" className="aan-area" />}

            {activePoint && (
              <line
                x1={activePoint.x}
                y1={padT}
                x2={activePoint.x}
                y2={baselineY}
                stroke="#94A3B8"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
            )}

            <path
              d={createdPath}
              fill="none"
              stroke="#3B82F6"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="aan-spline aan-spline--created"
            />
            <path
              d={resolvedPath}
              fill="none"
              stroke="#10B981"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength="1"
              className="aan-spline aan-spline--resolved"
            />

            {createdPoints.map((pt, i) => {
              const isActive = hoveredIdx === i
              const resPt = resolvedPoints[i]
              const showLabel = i === 0 || i === trend.length - 1 || i % labelStep === 0
              const anchor =
                trend.length === 1
                  ? 'middle'
                  : i === 0
                    ? 'start'
                    : i === trend.length - 1
                      ? 'end'
                      : 'middle'
              return (
                <g
                  key={pt.date}
                  className={`aan-hit-group ${isActive ? 'is-hovered' : ''}`}
                  tabIndex={0}
                  aria-label={`${pt.label}: ${pt.createdCount} created, ${pt.resolvedCount} resolved`}
                  onMouseEnter={() => setHoveredIdx(i)}
                  onFocus={() => setHoveredIdx(i)}
                  onBlur={() => setHoveredIdx(null)}
                >
                  <rect
                    x={Math.max(padL - 8, pt.x - hitW / 2)}
                    y={padT}
                    width={hitW}
                    height={plotH}
                    fill="transparent"
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 6 : 4}
                    fill="#3B82F6"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    className="aan-dot"
                  />
                  <circle
                    cx={resPt.x}
                    cy={resPt.y}
                    r={isActive ? 6 : 4}
                    fill="#10B981"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    className="aan-dot"
                  />
                  {showLabel && (
                    <text
                      x={pt.x}
                      y={H - 10}
                      textAnchor={anchor}
                      fontSize="11.5"
                      fill="#475569"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        </svg>
      </div>

      {activePoint && (
        <div
          className={`aan-tooltip ${flipLeft ? 'is-left' : ''}`}
          style={{ left: `${Math.min(92, Math.max(8, activeLeftPct))}%` }}
          role="tooltip"
        >
          <div className="aan-tooltip-title">{activePoint.label}</div>
          <div className="aan-tooltip-row">
            <span className="aan-swatch" style={{ background: '#3B82F6' }} />
            <span>Created</span>
            <strong>{activePoint.createdCount}</strong>
          </div>
          <div className="aan-tooltip-row">
            <span className="aan-swatch" style={{ background: '#10B981' }} />
            <span>Resolved</span>
            <strong>{activePoint.resolvedCount}</strong>
          </div>
        </div>
      )}

      <div className="aan-legend">
        <span className="aan-legend-item">
          <span className="aan-legend-line" style={{ background: '#3B82F6' }} />
          Created Tickets
        </span>
        <span className="aan-legend-item">
          <span className="aan-legend-line" style={{ background: '#10B981' }} />
          Resolved Tickets
        </span>
      </div>
    </div>
  )
}

function DistributionCard({ title, subtitle, items = [], colorResolver, labelResolver, emptyTitle, emptyDescription }) {
  const totalCount = useMemo(
    () => items.reduce((sum, item) => sum + (item.count || 0), 0),
    [items]
  )
  const maxCount = useMemo(
    () => Math.max(1, ...items.map((item) => item.count || 0)),
    [items]
  )

  return (
    <Card className="aan-dist-card">
      <div className="aan-card-head">
        <div>
          <h3 className="aan-card-title">{title}</h3>
          <p className="aan-card-sub">{subtitle}</p>
        </div>
        <Badge tone="neutral">{totalCount}</Badge>
      </div>
      <div className="aan-card-body">
        {items.length === 0 || totalCount === 0 ? (
          <EmptyState
            icon={<IconTag size={16} />}
            title={emptyTitle}
            description={emptyDescription}
          />
        ) : (
          <div className="aan-dist-list">
            {items.map((item, idx) => {
              const color = colorResolver(item.label, idx)
              const displayLabel = labelResolver ? labelResolver(item.label) : item.label
              const widthPct = item.count > 0 ? Math.max(5, Math.round((item.count / maxCount) * 100)) : 0
              return (
                <div key={item.label} className="aan-dist-row">
                  <div className="aan-dist-meta">
                    <span className="aan-dist-label">
                      <span className="aan-swatch" style={{ background: color }} />
                      {displayLabel}
                    </span>
                    <span className="aan-dist-value">
                      <strong>{item.count}</strong>{' '}
                      <span className="aan-dist-pct">({item.percentage.toFixed(1)}%)</span>
                    </span>
                  </div>
                  <div className="aan-dist-track">
                    <div
                      className="aan-dist-fill"
                      style={{ width: `${widthPct}%`, background: color }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Card>
  )
}

export function AdminAnalyticsPage() {
  const { showToast } = useToast()
  const initialRange = useMemo(() => getPresetRange(30), [])

  const [preset, setPreset] = useState('30')
  const [fromDate, setFromDate] = useState(initialRange.fromDate)
  const [toDate, setToDate] = useState(initialRange.toDate)
  const validationError = useMemo(() => validateDateRange(fromDate, toDate), [fromDate, toDate])

  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const requestSeqRef = useRef(0)

  const loadAnalytics = useCallback(async (from, to) => {
    const errText = validateDateRange(from, to)
    if (errText) {
      setLoading(false)
      return
    }
    const seq = requestSeqRef.current + 1
    requestSeqRef.current = seq
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/dashboard/admin-analytics', {
        params: { fromDate: from, toDate: to },
      })
      if (seq !== requestSeqRef.current) return
      if (data && !Array.isArray(data) && data.kpi) {
        setAnalytics(data)
      } else {
        setAnalytics(null)
        setError('Unable to parse analytics response from server.')
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return
      setAnalytics(null)
      setError(getApiError(err, 'Unable to load support analytics'))
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (validationError) return undefined
    let cancelled = false
    const seq = requestSeqRef.current + 1
    requestSeqRef.current = seq
    async function init() {
      try {
        const { data } = await api.get('/dashboard/admin-analytics', {
          params: { fromDate, toDate },
        })
        if (cancelled || seq !== requestSeqRef.current) return
        if (data && !Array.isArray(data) && data.kpi) {
          setAnalytics(data)
          setError('')
        } else {
          setAnalytics(null)
          setError('Unable to parse analytics response from server.')
        }
      } catch (err) {
        if (cancelled || seq !== requestSeqRef.current) return
        setAnalytics(null)
        setError(getApiError(err, 'Unable to load support analytics'))
      } finally {
        if (!cancelled && seq === requestSeqRef.current) {
          setLoading(false)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [fromDate, toDate, validationError])

  function handlePresetChange(nextPreset) {
    setPreset(nextPreset)
    if (nextPreset === 'custom') return
    const days = Number(nextPreset)
    if (!Number.isNaN(days) && days > 0) {
      const range = getPresetRange(days)
      setLoading(true)
      setError('')
      setFromDate(range.fromDate)
      setToDate(range.toDate)
    }
  }

  function handleStartDateChange(value) {
    setPreset('custom')
    if (!validateDateRange(value, toDate)) {
      setLoading(true)
      setError('')
    }
    setFromDate(value)
  }

  function handleEndDateChange(value) {
    setPreset('custom')
    if (!validateDateRange(fromDate, value)) {
      setLoading(true)
      setError('')
    }
    setToDate(value)
  }

  async function handleExportCsv() {
    if (validationError) {
      return
    }
    setExporting(true)
    try {
      const response = await api.get('/dashboard/admin-analytics/export', {
        params: { fromDate, toDate },
        responseType: 'blob',
      })
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'resolvedesk-analytics.csv'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      showToast('Analytics CSV exported.')
    } catch (err) {
      showToast(getApiError(err, 'Unable to export analytics CSV'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const kpi = analytics?.kpi || null
  const satisfaction = analytics?.satisfaction || null
  const agentRows = useMemo(
    () => (Array.isArray(analytics?.agentPerformance) ? analytics.agentPerformance : []),
    [analytics]
  )
  const hasErrorState = Boolean(error) && !analytics
  const kpiUnavailable = hasErrorState

  const ratingRows = useMemo(() => {
    const list = Array.isArray(satisfaction?.distribution) ? satisfaction.distribution : []
    const byStars = new Map(list.map((r) => [r.stars, r.count]))
    return [5, 4, 3, 2, 1].map((stars) => ({
      stars,
      count: byStars.get(stars) || 0,
    }))
  }, [satisfaction])

  const kpiCards = [
    {
      key: 'total',
      label: 'Total Tickets',
      tone: 'blue',
      icon: <IconInbox size={16} />,
      value: kpiUnavailable ? 'Unavailable' : loading && !kpi ? '…' : String(kpi?.totalTickets ?? 0),
      sub: 'Tickets created within selected dates',
    },
    {
      key: 'resolved',
      label: 'Resolved Tickets',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: kpiUnavailable ? 'Unavailable' : loading && !kpi ? '…' : String(kpi?.resolvedTickets ?? 0),
      sub: 'Tickets marked resolved within selected dates',
    },
    {
      key: 'open',
      label: 'Open Tickets',
      tone: 'sky',
      icon: <IconActivity size={16} />,
      value: kpiUnavailable ? 'Unavailable' : loading && !kpi ? '…' : String(kpi?.openTickets ?? 0),
      sub: 'Created cohort currently in OPEN status',
    },
    {
      key: 'rate',
      label: 'Resolution Rate',
      tone: 'indigo',
      icon: <IconChart size={16} />,
      value: kpiUnavailable
        ? 'Unavailable'
        : loading && !kpi
          ? '…'
          : formatPercent(kpi?.resolutionRatePercent),
      sub: '(Resolved + Closed) ÷ Total created cohort',
    },
    {
      key: 'avgRes',
      label: 'Average Resolution Time',
      tone: 'amber',
      icon: <IconClock size={16} />,
      value: kpiUnavailable
        ? 'Unavailable'
        : loading && !kpi
          ? '…'
          : formatDurationHours(kpi?.avgResolutionHours),
      sub:
        kpi && kpi.resolvedSampleCount > 0
          ? `Mean resolvedAt − createdAt (${kpi.resolvedSampleCount} sample${kpi.resolvedSampleCount === 1 ? '' : 's'})`
          : 'No resolved tickets with timestamps in range',
    },
    {
      key: 'csat',
      label: 'Customer Satisfaction',
      tone: 'violet',
      icon: <IconStar size={16} />,
      value: kpiUnavailable
        ? 'Unavailable'
        : loading && !kpi
          ? '…'
          : kpi?.avgCustomerRating != null
            ? `${kpi.avgCustomerRating.toFixed(1)} / 5`
            : '—',
      sub:
        kpi && kpi.totalRatings > 0
          ? `Mean rating across ${kpi.totalRatings} response${kpi.totalRatings === 1 ? '' : 's'}`
          : 'No customer ratings recorded for this cohort',
    },
  ]

  return (
    <div className="aan-root">
      <div className="aan-header">
        <div className="aan-header-copy">
          <h1 className="aan-title">Support Analytics</h1>
          <p className="aan-subtitle">
            Understand ticket trends, team performance and customer satisfaction.
          </p>
        </div>

        <div className="aan-header-actions">
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => loadAnalytics(fromDate, toDate)}
          >
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={exporting}
            disabled={Boolean(validationError) || exporting}
            onClick={handleExportCsv}
          >
            <IconDownload size={14} />
            Export CSV
          </Button>
        </div>
      </div>

      <Card className="aan-filter-card">
        <div className="aan-filter-bar" role="group" aria-label="Analytics date range filters">
          <div className="aan-filter-field">
            <label htmlFor="aan-preset" className="aan-filter-label">
              Date Range
            </label>
            <Select
              id="aan-preset"
              size="sm"
              className="aan-select"
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value)}
            >
              {PRESET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="aan-filter-field">
            <label htmlFor="aan-from-date" className="aan-filter-label">
              Start Date
            </label>
            <input
              id="aan-from-date"
              type="date"
              className="ui-control ui-control--sm aan-date-input"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => handleStartDateChange(e.target.value)}
            />
          </div>

          <div className="aan-filter-field">
            <label htmlFor="aan-to-date" className="aan-filter-label">
              End Date
            </label>
            <input
              id="aan-to-date"
              type="date"
              className="ui-control ui-control--sm aan-date-input"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => handleEndDateChange(e.target.value)}
            />
          </div>

          {analytics && (
            <div className="aan-range-meta">
              <Badge tone="brand">
                {analytics.rangeDays} day{analytics.rangeDays === 1 ? '' : 's'}
              </Badge>
              <span className="aan-range-text">
                {analytics.fromDate} to {analytics.toDate}
              </span>
            </div>
          )}
        </div>
      </Card>

      {validationError && <Alert variant="warning">{validationError}</Alert>}
      {error && !analytics && (
        <ErrorState
          message={error}
          onRetry={() => loadAnalytics(fromDate, toDate)}
        />
      )}

      <div className="aan-kpi-grid">
        {kpiCards.map((card) => (
          <div key={card.key} className={`aan-kpi-card is-${card.tone}`}>
            <div className="aan-kpi-top">
              <span className="aan-kpi-label">{card.label}</span>
              <span className={`aan-kpi-icon is-${card.tone}`}>{card.icon}</span>
            </div>
            <div
              className={`aan-kpi-value ${kpiUnavailable ? 'is-text' : ''}`}
            >
              {card.value}
            </div>
            <span className="aan-kpi-sub">{card.sub}</span>
          </div>
        ))}
      </div>

      <Card className="aan-trend-card">
        <div className="aan-card-head">
          <div>
            <h2 className="aan-card-title">Ticket Volume Trend</h2>
            <p className="aan-card-sub">
              Smooth monotone trend of created vs. resolved tickets across the selected period (no curve overshoot).
            </p>
          </div>
          {analytics?.trend && (
            <Badge tone="neutral">{analytics.trend.length} interval{analytics.trend.length === 1 ? '' : 's'}</Badge>
          )}
        </div>
        <div className="aan-card-body">
          {loading && !analytics ? (
            <LoadingState label="Loading ticket trend..." rows={4} />
          ) : hasErrorState ? (
            <EmptyState
              icon={<IconChart size={18} />}
              title="Trend unavailable"
              description="Retry loading analytics above to view created and resolved trends."
            />
          ) : (
            <TicketTrendChart trend={analytics?.trend || []} />
          )}
        </div>
      </Card>

      <div className="aan-dist-grid">
        <DistributionCard
          title="Tickets by Status"
          subtitle="Current status of cohort created in range"
          items={analytics?.statusDistribution || []}
          colorResolver={(label) => STATUS_META[label]?.color || '#64748B'}
          labelResolver={(label) => STATUS_META[label]?.label || label}
          emptyTitle="No status breakdown"
          emptyDescription="No tickets were created in the selected date range."
        />
        <DistributionCard
          title="Tickets by Priority"
          subtitle="Priority levels across cohort created in range"
          items={analytics?.priorityDistribution || []}
          colorResolver={(label) => PRIORITY_META[label]?.color || '#64748B'}
          labelResolver={(label) => PRIORITY_META[label]?.label || label}
          emptyTitle="No priority breakdown"
          emptyDescription="No tickets were created in the selected date range."
        />
        <DistributionCard
          title="Tickets by Category"
          subtitle="Support category volume across cohort"
          items={analytics?.categoryDistribution || []}
          colorResolver={(_label, idx) => CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length]}
          emptyTitle="No category breakdown"
          emptyDescription="Categorized ticket counts appear once tickets exist in range."
        />
      </div>

      <Card>
        <div className="aan-card-head">
          <div>
            <h2 className="aan-card-title">Agent Performance</h2>
            <p className="aan-card-sub">
              Per-agent cohort metrics for tickets created in the selected range. Assignment count reflects routing volume, not a productivity score.
            </p>
          </div>
          <Badge tone="brand">
            <IconUsers size={12} />
            {agentRows.length} agent{agentRows.length === 1 ? '' : 's'}
          </Badge>
        </div>

        {loading && !analytics ? (
          <div className="aan-state-pad">
            <LoadingState label="Loading agent metrics..." rows={3} />
          </div>
        ) : hasErrorState ? (
          <div className="aan-state-pad">
            <EmptyState
              icon={<IconUsers size={18} />}
              title="Agent metrics unavailable"
              description="Retry loading analytics to retrieve database agent metrics."
            />
          </div>
        ) : agentRows.length === 0 ? (
          <div className="aan-state-pad">
            <EmptyState
              icon={<IconUsers size={18} />}
              title="No agents found"
              description="Add or promote an AGENT user account to display agent performance metrics."
            />
          </div>
        ) : (
          <>
            <div className="aan-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>Agent</th>
                    <th>Status</th>
                    <th>Assigned</th>
                    <th>Open</th>
                    <th>In Progress</th>
                    <th>Resolved</th>
                    <th>Resolution Rate</th>
                    <th>Avg Res. Time</th>
                  </tr>
                </thead>
                <tbody>
                  {agentRows.map((row) => (
                    <tr key={row.agentId}>
                      <td>
                        <div className="aan-agent-cell">
                          <Avatar name={row.agentName} size="sm" />
                          <div className="aan-agent-copy">
                            <strong>{row.agentName}</strong>
                            <span className="aan-muted">{row.agentEmail}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge tone={row.active ? 'success' : 'neutral'} dot>
                          {row.active ? 'ACTIVE' : 'INACTIVE'}
                        </Badge>
                      </td>
                      <td><strong>{row.assignedCount}</strong></td>
                      <td>{row.openCount}</td>
                      <td>{row.inProgressCount}</td>
                      <td>{row.resolvedCount}</td>
                      <td>{formatPercent(row.resolutionRatePercent)}</td>
                      <td>
                        {formatDurationHours(row.avgResolutionHours)}
                        {row.resolvedSampleCount > 0 && (
                          <span className="aan-sample-tag"> ({row.resolvedSampleCount})</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <div className="aan-mobile-list">
              {agentRows.map((row) => (
                <div key={row.agentId} className="aan-mobile-card">
                  <div className="aan-mobile-top">
                    <div className="aan-agent-cell">
                      <Avatar name={row.agentName} size="sm" />
                      <div className="aan-agent-copy">
                        <strong>{row.agentName}</strong>
                        <span className="aan-muted">{row.agentEmail}</span>
                      </div>
                    </div>
                    <Badge tone={row.active ? 'success' : 'neutral'} dot>
                      {row.active ? 'ACTIVE' : 'INACTIVE'}
                    </Badge>
                  </div>
                  <div className="aan-mobile-stats">
                    <span>Assigned: <strong>{row.assignedCount}</strong></span>
                    <span>Open: <strong>{row.openCount}</strong></span>
                    <span>In Progress: <strong>{row.inProgressCount}</strong></span>
                    <span>Resolved: <strong>{row.resolvedCount}</strong></span>
                    <span>Rate: <strong>{formatPercent(row.resolutionRatePercent)}</strong></span>
                    <span>Avg Time: <strong>{formatDurationHours(row.avgResolutionHours)}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <div className="aan-bottom-grid">
        <Card>
          <div className="aan-card-head">
            <div>
              <h2 className="aan-card-title">Customer Satisfaction (CSAT)</h2>
              <p className="aan-card-sub">
                Persisted ticket feedback ratings (1–5 stars) for the created cohort in range
              </p>
            </div>
            <Badge tone="neutral">
              {satisfaction?.totalResponses ?? 0} response{(satisfaction?.totalResponses ?? 0) === 1 ? '' : 's'}
            </Badge>
          </div>
          <div className="aan-card-body">
            {hasErrorState ? (
              <EmptyState
                icon={<IconStar size={18} />}
                title="Satisfaction data unavailable"
                description="Retry loading analytics to display persisted customer ratings."
              />
            ) : !satisfaction || satisfaction.totalResponses === 0 ? (
              <EmptyState
                icon={<IconStar size={18} />}
                title="No customer ratings recorded"
                description="Feedback ratings appear once customers rate resolved tickets created in this date range."
              />
            ) : (
              <div className="aan-csat-layout">
                <div className="aan-csat-score">
                  <div className="aan-csat-big">
                    {satisfaction.averageRating != null ? satisfaction.averageRating.toFixed(1) : '—'}
                    <span>/ 5</span>
                  </div>
                  <div className="aan-csat-stars" aria-label={`Average rating ${satisfaction.averageRating} out of 5 stars`}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <IconStar
                        key={star}
                        size={16}
                        className={
                          satisfaction.averageRating != null && star <= Math.round(satisfaction.averageRating)
                            ? 'aan-star is-filled'
                            : 'aan-star'
                        }
                      />
                    ))}
                  </div>
                  <p className="aan-csat-caption">
                    Based on {satisfaction.totalResponses} customer rating{satisfaction.totalResponses === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="aan-csat-bars">
                  {ratingRows.map((row) => {
                    const pct =
                      satisfaction.totalResponses > 0
                        ? (row.count / satisfaction.totalResponses) * 100
                        : 0
                    return (
                      <div key={row.stars} className="aan-csat-row">
                        <span className="aan-csat-label">{row.stars} ★</span>
                        <div className="aan-dist-track">
                          <div
                            className="aan-dist-fill"
                            style={{
                              width: `${row.count > 0 ? Math.max(4, Math.round(pct)) : 0}%`,
                              background: row.stars >= 4 ? '#10B981' : row.stars === 3 ? '#F59E0B' : '#DC2626',
                            }}
                          />
                        </div>
                        <span className="aan-csat-count">
                          {row.count} ({pct.toFixed(0)}%)
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <div className="aan-card-head">
            <div>
              <h2 className="aan-card-title">Metric Definitions &amp; Data Scope</h2>
              <p className="aan-card-sub">
                Persisted SQL calculations without synthetic estimates
              </p>
            </div>
          </div>
          <div className="aan-card-body">
            <ul className="aan-notes-list">
              <li>
                <strong>Created Cohort:</strong> Status, priority, category, CSAT, and agent assigned/open/in-progress counts include tickets whose <code>createdAt</code> falls in the selected dates.
              </li>
              <li>
                <strong>Resolution Event Window:</strong> Resolved KPI and trend resolved line count tickets whose <code>resolvedAt</code> falls in the selected dates.
              </li>
              <li>
                <strong>Average Resolution Time:</strong> Arithmetic mean of <code>resolvedAt − createdAt</code> for tickets resolved in range with non-negative timestamps; shows <code>—</code> when zero samples exist.
              </li>
              <li>
                <strong>First Response Time / SLA Targets:</strong> Not shown in this cohort view because no dedicated <code>first_response_at</code> column or SLA configuration table exists in the schema.
              </li>
            </ul>
          </div>
        </Card>
      </div>

      <AiInsightsPanel isAdmin />
    </div>
  )
}
