import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { Select } from '../ui/FormControls'
import {
  IconActivity,
  IconChart,
  IconCheckSquare,
  IconDownload,
  IconFileText,
  IconInbox,
  IconRefresh,
  IconStar,
  IconTag,
  IconUsers,
} from '../ui/Icons'
import { Table } from '../ui/Navigation'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const REPORT_CATALOGUE = [
  {
    type: 'TICKET_SUMMARY',
    title: 'Ticket Summary Report',
    description: 'Created vs. resolved volume intervals with headline KPI totals.',
    formats: ['CSV', 'JSON'],
    icon: IconInbox,
    tone: 'blue',
  },
  {
    type: 'TICKET_STATUS',
    title: 'Ticket Status Report',
    description: 'Distribution of created cohort tickets across OPEN, IN_PROGRESS, RESOLVED, and CLOSED.',
    formats: ['CSV', 'JSON'],
    icon: IconActivity,
    tone: 'sky',
  },
  {
    type: 'TICKET_PRIORITY',
    title: 'Ticket Priority Report',
    description: 'Volume and percentage breakdown across LOW, MEDIUM, HIGH, CRITICAL, and URGENT.',
    formats: ['CSV', 'JSON'],
    icon: IconChart,
    tone: 'amber',
  },
  {
    type: 'CATEGORY',
    title: 'Category-wise Ticket Report',
    description: 'Ticket count and share grouped by support category (including Uncategorized).',
    formats: ['CSV', 'JSON'],
    icon: IconTag,
    tone: 'indigo',
  },
  {
    type: 'AGENT_PERFORMANCE',
    title: 'Agent Performance Report',
    description: 'Per-agent assigned cohort counts, resolution rates, and mean resolution durations.',
    formats: ['CSV', 'JSON'],
    icon: IconUsers,
    tone: 'green',
  },
  {
    type: 'ASSIGNMENT',
    title: 'Assignment Report',
    description: 'Persisted ticket assignment and reassignment records within the selected dates.',
    formats: ['CSV', 'JSON'],
    icon: IconCheckSquare,
    tone: 'slate',
  },
  {
    type: 'CUSTOMER_SATISFACTION',
    title: 'Customer Satisfaction Report',
    description: 'Aggregated 1–5 star customer ratings and response distribution (no PII).',
    formats: ['CSV', 'JSON'],
    icon: IconStar,
    tone: 'violet',
  },
]

const PRESET_OPTIONS = [
  { value: '1', label: 'Today' },
  { value: '7', label: 'Last 7 Days' },
  { value: '30', label: 'Last 30 Days' },
  { value: '90', label: 'Last 90 Days' },
  { value: 'custom', label: 'Custom Range' },
]

const PREVIEW_ROW_LIMIT = 100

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

function formatCellValue(value, key) {
  if (value === null || value === undefined || value === '') return '—'
  if (key === 'percentage' && typeof value === 'number') return `${value.toFixed(1)}%`
  if (key === 'resolutionRatePercent' && typeof value === 'number') return `${value.toFixed(1)}%`
  if (key === 'avgResolutionHours' && typeof value === 'number') return `${value.toFixed(1)} hrs`
  if (key === 'assignedAt' && typeof value === 'string') {
    const dt = new Date(value)
    return Number.isNaN(dt.getTime()) ? value : dt.toLocaleString()
  }
  return String(value)
}

function formatTimestamp(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

export function AdminReportsPage() {
  const { showToast } = useToast()
  const initialRange = useMemo(() => getPresetRange(30), [])

  const [selectedType, setSelectedType] = useState('TICKET_SUMMARY')
  const [preset, setPreset] = useState('30')
  const [fromDate, setFromDate] = useState(initialRange.fromDate)
  const [toDate, setToDate] = useState(initialRange.toDate)
  const validationError = useMemo(() => validateDateRange(fromDate, toDate), [fromDate, toDate])

  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exportingFormat, setExportingFormat] = useState('')
  const reqSeqRef = useRef(0)

  const loadReport = useCallback(async (reportType, from, to) => {
    if (validateDateRange(from, to)) {
      setLoading(false)
      return
    }
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/dashboard/admin-reports', {
        params: { reportType, fromDate: from, toDate: to },
      })
      if (seq !== reqSeqRef.current) return
      if (data && !Array.isArray(data) && Array.isArray(data.columns) && Array.isArray(data.rows)) {
        setReport(data)
      } else {
        setReport(null)
        setError('Unable to parse report payload from server.')
      }
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      setReport(null)
      setError(getApiError(err, 'Unable to load report preview'))
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (validationError) return undefined
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq
    async function init() {
      try {
        const { data } = await api.get('/dashboard/admin-reports', {
          params: { reportType: selectedType, fromDate, toDate },
        })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && !Array.isArray(data) && Array.isArray(data.columns) && Array.isArray(data.rows)) {
          setReport(data)
          setError('')
        } else {
          setReport(null)
          setError('Unable to parse report payload from server.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setReport(null)
        setError(getApiError(err, 'Unable to load report preview'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [selectedType, fromDate, toDate, validationError])

  function handleSelectType(nextType) {
    if (nextType === selectedType) return
    if (!validationError) {
      setLoading(true)
      setError('')
    }
    setSelectedType(nextType)
  }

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

  async function handleExport(format) {
    if (validationError || exportingFormat) return
    setExportingFormat(format)
    try {
      const response = await api.get('/dashboard/admin-reports/export', {
        params: { reportType: selectedType, format, fromDate, toDate },
        responseType: 'blob',
      })
      const mimeType =
        format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8'
      const blob = new Blob([response.data], { type: mimeType })
      const slug = selectedType.toLowerCase().replace(/_/g, '-')
      const filename = `resolvedesk-${slug}-${fromDate}-to-${toDate}.${format}`
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      showToast(`${format.toUpperCase()} report downloaded (${filename}).`)
    } catch (err) {
      showToast(getApiError(err, `Unable to export ${format.toUpperCase()} report`), 'error')
    } finally {
      setExportingFormat('')
    }
  }

  const activeMeta = REPORT_CATALOGUE.find((item) => item.type === selectedType) || REPORT_CATALOGUE[0]
  const previewRows = useMemo(
    () => (Array.isArray(report?.rows) ? report.rows.slice(0, PREVIEW_ROW_LIMIT) : []),
    [report]
  )
  const isPreviewTrimmed = Boolean(report && report.rows.length > PREVIEW_ROW_LIMIT)
  const hasRows = Boolean(report && report.rows.length > 0)

  return (
    <div className="arep-root">
      <div className="arep-header">
        <div className="arep-header-copy">
          <h1 className="arep-title">Reports &amp; Exports</h1>
          <p className="arep-subtitle">
            Generate and download operational reports for ResolveDesk.
          </p>
        </div>

        <div className="arep-header-actions">
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            onClick={() => loadReport(selectedType, fromDate, toDate)}
          >
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={exportingFormat === 'json'}
            disabled={Boolean(validationError) || Boolean(exportingFormat)}
            onClick={() => handleExport('json')}
          >
            <IconFileText size={14} />
            Export JSON
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={exportingFormat === 'csv'}
            disabled={Boolean(validationError) || Boolean(exportingFormat)}
            onClick={() => handleExport('csv')}
          >
            <IconDownload size={14} />
            Export CSV
          </Button>
        </div>
      </div>

      <Card className="arep-filter-card">
        <div className="arep-filter-bar" role="group" aria-label="Report date range filters">
          <div className="arep-filter-field">
            <label htmlFor="arep-preset" className="arep-filter-label">
              Date Range
            </label>
            <Select
              id="arep-preset"
              size="sm"
              className="arep-select"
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

          <div className="arep-filter-field">
            <label htmlFor="arep-from-date" className="arep-filter-label">
              Start Date
            </label>
            <input
              id="arep-from-date"
              type="date"
              className="ui-control ui-control--sm arep-date-input"
              value={fromDate}
              max={toDate || undefined}
              onChange={(e) => handleStartDateChange(e.target.value)}
            />
          </div>

          <div className="arep-filter-field">
            <label htmlFor="arep-to-date" className="arep-filter-label">
              End Date
            </label>
            <input
              id="arep-to-date"
              type="date"
              className="ui-control ui-control--sm arep-date-input"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => handleEndDateChange(e.target.value)}
            />
          </div>

          {!validationError && (
            <div className="arep-range-meta">
              {report && (
                <Badge tone="brand">
                  {report.rangeDays} day{report.rangeDays === 1 ? '' : 's'}
                </Badge>
              )}
              <span className="arep-range-text">
                {fromDate} to {toDate}
              </span>
            </div>
          )}
        </div>
      </Card>

      {validationError && <Alert variant="warning">{validationError}</Alert>}

      <section aria-labelledby="arep-catalogue-heading">
        <div className="arep-section-head">
          <h2 id="arep-catalogue-heading" className="arep-section-title">
            Report Catalogue
          </h2>
          <span className="arep-section-sub">
            7 live database-backed reports available in CSV and JSON
          </span>
        </div>

        <div className="arep-catalogue-grid" role="group" aria-label="Report catalogue">
          {REPORT_CATALOGUE.map((item) => {
            const IconComp = item.icon
            const isSelected = item.type === selectedType
            return (
              <button
                key={item.type}
                type="button"
                aria-pressed={isSelected}
                className={`arep-cat-card ${isSelected ? 'is-selected' : ''}`}
                onClick={() => handleSelectType(item.type)}
              >
                <div className="arep-cat-top">
                  <span className={`arep-cat-icon is-${item.tone}`}>
                    <IconComp size={16} />
                  </span>
                  <div className="arep-format-badges">
                    {item.formats.map((fmt) => (
                      <Badge key={fmt} tone={isSelected ? 'brand' : 'neutral'}>
                        {fmt}
                      </Badge>
                    ))}
                  </div>
                </div>
                <strong className="arep-cat-title">{item.title}</strong>
                <span className="arep-cat-desc">{item.description}</span>
              </button>
            )
          })}
        </div>
      </section>

      <Card className="arep-preview-card">
        <div className="arep-card-head">
          <div>
            <h2 className="arep-card-title">{report?.title || activeMeta.title}</h2>
            <p className="arep-card-sub">
              {report?.description || activeMeta.description}
            </p>
          </div>

          <div className="arep-preview-meta">
            {report && (
              <Badge tone="neutral">
                {report.totalRecords} record{report.totalRecords === 1 ? '' : 's'}
              </Badge>
            )}
            {report?.generatedAt && (
              <span className="arep-meta-text">
                Generated {formatTimestamp(report.generatedAt)}
              </span>
            )}
          </div>
        </div>

        {loading && !report ? (
          <div className="arep-state-pad">
            <LoadingState label="Generating live report preview..." rows={4} />
          </div>
        ) : error && !report ? (
          <div className="arep-state-pad">
            <ErrorState
              message={error}
              onRetry={() => loadReport(selectedType, fromDate, toDate)}
            />
          </div>
        ) : report ? (
          <div className="arep-preview-body">
            {report.truncated && (
              <Alert variant="warning">
                This report exceeded the 5,000-row safety cap. Narrow your date range to export earlier records.
              </Alert>
            )}

            {Array.isArray(report.summaryMetrics) && report.summaryMetrics.length > 0 && (
              <div className="arep-summary-grid">
                {report.summaryMetrics.map((metric) => (
                  <div key={metric.label} className="arep-summary-tile">
                    <span className="arep-summary-label">{metric.label}</span>
                    <strong className="arep-summary-value">{metric.value}</strong>
                    <span className="arep-summary-detail">{metric.detail}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="arep-calc-note">
              <strong>Calculation Definition:</strong> {report.calculationDefinition}
            </div>

            {!hasRows ? (
              <EmptyState
                icon={<IconFileText size={18} />}
                title="No records in selected date range"
                description="Choose a broader date range or switch to another report in the catalogue above."
              />
            ) : (
              <>
                {isPreviewTrimmed && (
                  <p className="arep-trim-note">
                    Showing first {PREVIEW_ROW_LIMIT} of {report.totalRecords} records in preview. Downloads include all {report.totalRecords} records.
                  </p>
                )}

                <div className="arep-table-view">
                  <Table>
                    <thead>
                      <tr>
                        {report.columns.map((col) => (
                          <th key={col.key}>{col.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row, rowIdx) => (
                        <tr key={`${selectedType}-${rowIdx}`}>
                          {report.columns.map((col) => (
                            <td key={col.key}>
                              {formatCellValue(row[col.key], col.key)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>

                <div className="arep-mobile-list">
                  {previewRows.map((row, rowIdx) => (
                    <div key={`${selectedType}-m-${rowIdx}`} className="arep-mobile-card">
                      {report.columns.map((col) => (
                        <div key={col.key} className="arep-mobile-kv">
                          <span className="arep-mobile-k">{col.label}</span>
                          <span className="arep-mobile-v">
                            {formatCellValue(row[col.key], col.key)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : null}
      </Card>

      <Card>
        <div className="arep-card-head">
          <div>
            <h2 className="arep-card-title">Report Generation History</h2>
            <p className="arep-card-sub">
              On-demand streaming policy and privacy disclosure
            </p>
          </div>
          <Badge tone="info">Not persisted</Badge>
        </div>
        <div className="arep-history-body">
          <p className="arep-history-text">
            Report generation history is not currently stored in the ResolveDesk database. All CSV and JSON reports are generated live from persisted database tables when requested and streamed directly to your browser without retaining duplicate report snapshots or exposing passwords, tokens, internal comments, or customer email addresses.
          </p>
        </div>
      </Card>
    </div>
  )
}
