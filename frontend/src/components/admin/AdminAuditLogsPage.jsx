import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { formatRelativeTime } from '../../utils/notifications'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { SearchInput, Select } from '../ui/FormControls'
import {
  IconActivity,
  IconAlert,
  IconCheck,
  IconDownload,
  IconRefresh,
  IconShield,
  IconUsers,
} from '../ui/Icons'
import { PaginationControls, Table } from '../ui/Navigation'
import { Modal } from '../ui/Overlay'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const ACTION_TYPE_OPTIONS = [
  'LOGIN_SUCCESS',
  'LOGIN_FAILED',
  'PASSWORD_RESET_COMPLETED',
  'PASSWORD_CHANGED',
  'PREFERENCES_UPDATED',
  'ACCESS_DENIED',
  'USER_STATUS_CHANGED',
  'USER_ROLE_CHANGED',
  'TICKET_CREATED',
  'TICKET_STATUS_CHANGED',
  'TICKET_PRIORITY_CHANGED',
  'TICKET_CLASSIFICATION_CHANGED',
  'TICKET_ASSIGNED',
  'TICKET_REASSIGNED',
  'TICKET_DELETED',
  'NOTIFICATION_MARKED_READ',
  'NOTIFICATION_DELETED',
  'CATEGORY_CREATED',
  'CATEGORY_UPDATED',
  'CATEGORY_STATUS_CHANGED',
  'CATEGORY_DELETED',
  'KB_ARTICLE_CREATED',
  'KB_ARTICLE_UPDATED',
  'KB_ARTICLE_PUBLISHED',
  'KB_ARTICLE_UNPUBLISHED',
  'KB_ARTICLE_DELETED',
  'REPORT_EXPORTED',
  'AUDIT_EXPORTED',
]

const RESOURCE_TYPE_OPTIONS = ['USER', 'TICKET', 'CATEGORY', 'KB_ARTICLE', 'NOTIFICATION', 'REPORT', 'AUDIT', 'ENDPOINT']
const ACTOR_ROLE_OPTIONS = ['CUSTOMER', 'AGENT', 'ADMIN', 'SYSTEM', 'ANONYMOUS']
const OUTCOME_OPTIONS = ['SUCCESS', 'FAILURE']

function formatEnum(value) {
  return String(value || 'Unknown')
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function getOutcomeTone(outcome) {
  return String(outcome || '').toUpperCase() === 'FAILURE' ? 'error' : 'success'
}

function getRoleTone(role) {
  switch (String(role || '').toUpperCase()) {
    case 'ADMIN':
      return 'brand'
    case 'AGENT':
      return 'info'
    case 'ANONYMOUS':
      return 'warning'
    default:
      return 'neutral'
  }
}

function validateDateRange(fromDate, toDate) {
  if (!fromDate || !toDate) return ''
  if (fromDate > toDate) return 'Start date must be on or before end date.'
  const startMs = new Date(`${fromDate}T00:00:00`).getTime()
  const endMs = new Date(`${toDate}T00:00:00`).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 'Enter valid calendar dates.'
  if (Math.floor((endMs - startMs) / 86400000) + 1 > 366) {
    return 'Date range cannot exceed 366 days.'
  }
  return ''
}

function formatDateTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

export function AdminAuditLogsPage() {
  const { showToast } = useToast()

  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(false)

  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({
    search: '',
    actionType: '',
    resourceType: '',
    actorRole: '',
    outcome: '',
    fromDate: '',
    toDate: '',
    sortDir: 'desc',
    page: 0,
    size: 15,
  })
  const dateError = useMemo(
    () => validateDateRange(filters.fromDate, filters.toDate),
    [filters.fromDate, filters.toDate]
  )

  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: 15,
    totalPages: 0,
    totalElements: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [selectedLog, setSelectedLog] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)
  const reqSeqRef = useRef(0)

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setFilters((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 240)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters.search])

  useEffect(() => {
    let cancelled = false
    async function loadSummary() {
      try {
        const { data } = await api.get('/audit-logs/summary')
        if (!cancelled) {
          if (data && typeof data.totalEvents === 'number') {
            setSummary(data)
            setSummaryError(false)
          } else {
            setSummary(null)
            setSummaryError(true)
          }
        }
      } catch {
        if (!cancelled) {
          setSummary(null)
          setSummaryError(true)
        }
      }
    }
    loadSummary()
    return () => {
      cancelled = true
    }
  }, [refreshTick])

  useEffect(() => {
    if (dateError) return undefined
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadPage() {
      try {
        const params = {
          page: filters.page,
          size: filters.size,
          sortDir: filters.sortDir,
        }
        if (filters.search) params.search = filters.search
        if (filters.actionType) params.actionType = filters.actionType
        if (filters.resourceType) params.resourceType = filters.resourceType
        if (filters.actorRole) params.actorRole = filters.actorRole
        if (filters.outcome) params.outcome = filters.outcome
        if (filters.fromDate) params.fromDate = filters.fromDate
        if (filters.toDate) params.toDate = filters.toDate

        const { data } = await api.get('/audit-logs/paged', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
          setError('')
        } else {
          setPageData({ content: [], page: 0, size: filters.size, totalPages: 0, totalElements: 0 })
          setError('Unable to parse audit log response from server.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load audit logs'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadPage()
    return () => {
      cancelled = true
    }
  }, [filters, dateError, refreshTick])

  const triggerRefresh = useCallback(() => {
    if (!dateError) {
      setLoading(true)
      setError('')
    }
    setRefreshTick((t) => t + 1)
  }, [dateError])

  function updateFilter(patch) {
    const nextFrom = 'fromDate' in patch ? patch.fromDate : filters.fromDate
    const nextTo = 'toDate' in patch ? patch.toDate : filters.toDate
    if (!validateDateRange(nextFrom, nextTo)) {
      setLoading(true)
      setError('')
    }
    setFilters((prev) => ({ ...prev, ...patch, page: 0 }))
  }

  function clearFilters() {
    setSearchInput('')
    setLoading(true)
    setError('')
    setFilters({
      search: '',
      actionType: '',
      resourceType: '',
      actorRole: '',
      outcome: '',
      fromDate: '',
      toDate: '',
      sortDir: 'desc',
      page: 0,
      size: filters.size,
    })
  }

  async function handleExportCsv() {
    if (dateError || exporting) return
    setExporting(true)
    try {
      const params = { sortDir: filters.sortDir }
      if (filters.search) params.search = filters.search
      if (filters.actionType) params.actionType = filters.actionType
      if (filters.resourceType) params.resourceType = filters.resourceType
      if (filters.actorRole) params.actorRole = filters.actorRole
      if (filters.outcome) params.outcome = filters.outcome
      if (filters.fromDate) params.fromDate = filters.fromDate
      if (filters.toDate) params.toDate = filters.toDate

      const response = await api.get('/audit-logs/export', {
        params,
        responseType: 'blob',
      })
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8' })
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'resolvedesk-audit-logs.csv'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      showToast('Audit logs CSV exported.')
      triggerRefresh()
    } catch (err) {
      showToast(getApiError(err, 'Unable to export audit logs CSV'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      filters.actionType ||
      filters.resourceType ||
      filters.actorRole ||
      filters.outcome ||
      filters.fromDate ||
      filters.toDate ||
      filters.sortDir !== 'desc'
  )

  const kpiCards = [
    {
      key: 'total',
      label: 'Total Audit Events',
      tone: 'blue',
      icon: <IconShield size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.totalEvents) : '…',
      isText: summaryError,
      sub: 'Immutable security & business events',
    },
    {
      key: 'success',
      label: 'Successful Actions',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.successfulEvents) : '…',
      isText: summaryError,
      sub: 'Completed operations recorded',
    },
    {
      key: 'failed',
      label: 'Failed Actions',
      tone: 'red',
      icon: <IconAlert size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.failedEvents) : '…',
      isText: summaryError,
      sub: 'Failed logins & denied access attempts',
    },
    {
      key: 'actors',
      label: 'Unique Actors',
      tone: 'indigo',
      icon: <IconUsers size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.uniqueActors) : '…',
      isText: summaryError,
      sub: 'Distinct authenticated user IDs',
    },
  ]

  const rows = pageData.content || []

  return (
    <div className="aaud-root">
      <div className="aaud-header">
        <div className="aaud-header-copy">
          <h1 className="aaud-title">Audit Logs &amp; Security Activity</h1>
          <p className="aaud-subtitle">
            Investigate immutable authentication, security, user, ticket, notification, and export events.
          </p>
        </div>

        <div className="aaud-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={exporting}
            disabled={Boolean(dateError) || exporting}
            onClick={handleExportCsv}
          >
            <IconDownload size={14} />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="aaud-kpi-grid">
        {kpiCards.map((card) => (
          <div key={card.key} className={`aaud-kpi-card is-${card.tone}`}>
            <div className="aaud-kpi-top">
              <span className="aaud-kpi-label">{card.label}</span>
              <span className={`aaud-kpi-icon is-${card.tone}`}>{card.icon}</span>
            </div>
            <div className={`aaud-kpi-value ${card.isText ? 'is-text' : ''}`}>{card.value}</div>
            <span className="aaud-kpi-sub">{card.sub}</span>
          </div>
        ))}
      </div>

      {dateError && <Alert variant="warning">{dateError}</Alert>}

      <Card>
        <div className="aaud-filter-bar" role="group" aria-label="Audit log filters">
          <div className="aaud-search">
            <SearchInput
              placeholder="Search actor, action, resource ID, description..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <Select
            size="sm"
            className="aaud-select"
            aria-label="Filter by action type"
            value={filters.actionType}
            onChange={(e) => updateFilter({ actionType: e.target.value })}
          >
            <option value="">All actions</option>
            {ACTION_TYPE_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {formatEnum(t)}
              </option>
            ))}
          </Select>

          <Select
            size="sm"
            className="aaud-select"
            aria-label="Filter by resource type"
            value={filters.resourceType}
            onChange={(e) => updateFilter({ resourceType: e.target.value })}
          >
            <option value="">All resources</option>
            {RESOURCE_TYPE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {formatEnum(r)}
              </option>
            ))}
          </Select>

          <Select
            size="sm"
            className="aaud-select"
            aria-label="Filter by actor role"
            value={filters.actorRole}
            onChange={(e) => updateFilter({ actorRole: e.target.value })}
          >
            <option value="">All roles</option>
            {ACTOR_ROLE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>

          <Select
            size="sm"
            className="aaud-select"
            aria-label="Filter by outcome"
            value={filters.outcome}
            onChange={(e) => updateFilter({ outcome: e.target.value })}
          >
            <option value="">All outcomes</option>
            {OUTCOME_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Select>

          <input
            type="date"
            aria-label="From date"
            className="ui-control ui-control--sm aaud-date"
            value={filters.fromDate}
            max={filters.toDate || undefined}
            onChange={(e) => updateFilter({ fromDate: e.target.value })}
          />

          <input
            type="date"
            aria-label="To date"
            className="ui-control ui-control--sm aaud-date"
            value={filters.toDate}
            min={filters.fromDate || undefined}
            onChange={(e) => updateFilter({ toDate: e.target.value })}
          />

          <Select
            size="sm"
            className="aaud-select"
            aria-label="Sort by timestamp"
            value={filters.sortDir}
            onChange={(e) => updateFilter({ sortDir: e.target.value })}
          >
            <option value="desc">Newest first</option>
            <option value="asc">Oldest first</option>
          </Select>

          {hasActiveFilters && (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </div>

        {loading && rows.length === 0 ? (
          <div className="aaud-state-pad">
            <LoadingState label="Loading immutable audit logs..." rows={5} />
          </div>
        ) : error && rows.length === 0 ? (
          <div className="aaud-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="aaud-state-pad">
            <EmptyState
              icon={<IconActivity size={18} />}
              title={hasActiveFilters ? 'No matching audit events' : 'No audit events recorded yet'}
              description={
                hasActiveFilters
                  ? 'Try clearing or broadening your filter criteria.'
                  : 'New logins, security denials, user changes, ticket mutations, and exports appear here automatically.'
              }
            />
          </div>
        ) : (
          <>
            <div className="aaud-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Actor</th>
                    <th>Role</th>
                    <th>Action</th>
                    <th>Resource</th>
                    <th>Resource ID</th>
                    <th>Outcome</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((ev) => (
                    <tr key={ev.auditId} className={ev.outcome === 'FAILURE' ? 'aaud-row-failure' : ''}>
                      <td className="aaud-time-cell" title={formatDateTime(ev.createdAt)}>
                        {formatRelativeTime(ev.createdAt)}
                      </td>
                      <td className="aaud-actor-cell">
                        <strong>{ev.actorNameSnapshot}</strong>
                      </td>
                      <td>
                        <Badge tone={getRoleTone(ev.actorRole)}>{ev.actorRole}</Badge>
                      </td>
                      <td className="aaud-action-cell">{formatEnum(ev.actionType)}</td>
                      <td>{formatEnum(ev.resourceType)}</td>
                      <td className="aaud-mono">{ev.resourceId || '—'}</td>
                      <td>
                        <Badge tone={getOutcomeTone(ev.outcome)} dot>
                          {ev.outcome}
                        </Badge>
                      </td>
                      <td>
                        <Button
                          variant="soft"
                          size="sm"
                          onClick={() => setSelectedLog(ev)}
                        >
                          Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            <div className="aaud-mobile-list">
              {rows.map((ev) => (
                <div
                  key={`m-${ev.auditId}`}
                  className={`aaud-mobile-card ${ev.outcome === 'FAILURE' ? 'is-failure' : ''}`}
                >
                  <div className="aaud-mobile-top">
                    <strong>{formatEnum(ev.actionType)}</strong>
                    <Badge tone={getOutcomeTone(ev.outcome)} dot>
                      {ev.outcome}
                    </Badge>
                  </div>
                  <p className="aaud-mobile-desc">{ev.description}</p>
                  <div className="aaud-mobile-meta">
                    <span>{ev.actorNameSnapshot}</span>
                    <Badge tone={getRoleTone(ev.actorRole)}>{ev.actorRole}</Badge>
                    <span>
                      {formatEnum(ev.resourceType)}
                      {ev.resourceId ? ` #${ev.resourceId}` : ''}
                    </span>
                    <span>{formatRelativeTime(ev.createdAt)}</span>
                  </div>
                  <div>
                    <Button variant="soft" size="sm" onClick={() => setSelectedLog(ev)}>
                      Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <PaginationControls
              page={pageData.page}
              totalPages={pageData.totalPages}
              totalElements={pageData.totalElements}
              onPageChange={(nextPage) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, page: nextPage }))
              }}
            />
          </>
        )}
      </Card>

      <div className="aaud-policy-note">
        <IconShield size={15} />
        <span>
          <strong>Immutability &amp; Privacy Notice:</strong> Audit logs are append-only with no edit or delete endpoints. Passwords, hashes, JWTs, reset tokens, and unnecessary customer PII are never stored. Because ResolveDesk uses stateless JWT sessions, client-side logout clears browser storage without generating a server-side logout event. Historical activity prior to migration <code>V3__audit_logs.sql</code> is not backfilled.
        </span>
      </div>

      <Modal
        open={Boolean(selectedLog)}
        size="md"
        title={selectedLog ? formatEnum(selectedLog.actionType) : 'Audit Event Details'}
        subtitle={
          selectedLog
            ? `Audit ID #${selectedLog.auditId} • ${formatDateTime(selectedLog.createdAt)}`
            : ''
        }
        titleId="admin-audit-detail-title"
        onClose={() => setSelectedLog(null)}
      >
        {selectedLog && (
          <div className="aaud-detail-body">
            <div className="aaud-detail-badges">
              <Badge tone={getOutcomeTone(selectedLog.outcome)} dot>
                {selectedLog.outcome}
              </Badge>
              <Badge tone={getRoleTone(selectedLog.actorRole)}>{selectedLog.actorRole}</Badge>
              <Badge tone="neutral">{formatEnum(selectedLog.resourceType)}</Badge>
            </div>

            <div className="aaud-detail-desc">{selectedLog.description}</div>

            <dl className="aaud-detail-dl">
              <div>
                <dt>Actor</dt>
                <dd>
                  {selectedLog.actorNameSnapshot}
                  {selectedLog.actorUserId != null ? ` (User #${selectedLog.actorUserId})` : ''}
                </dd>
              </div>
              <div>
                <dt>Actor Role</dt>
                <dd>{selectedLog.actorRole}</dd>
              </div>
              <div>
                <dt>Resource Type</dt>
                <dd>{formatEnum(selectedLog.resourceType)}</dd>
              </div>
              <div>
                <dt>Resource ID</dt>
                <dd className="aaud-mono">{selectedLog.resourceId || '—'}</dd>
              </div>
              <div>
                <dt>Timestamp</dt>
                <dd>{formatDateTime(selectedLog.createdAt)}</dd>
              </div>
              <div>
                <dt>Client IP</dt>
                <dd className="aaud-mono">{selectedLog.ipAddress || 'Unavailable'}</dd>
              </div>
            </dl>

            {(selectedLog.oldValue || selectedLog.newValue) && (
              <div className="aaud-diff-grid">
                <div className="aaud-diff-box is-old">
                  <span className="aaud-diff-label">Previous Value</span>
                  <div className="aaud-diff-val">{selectedLog.oldValue || '—'}</div>
                </div>
                <div className="aaud-diff-box is-new">
                  <span className="aaud-diff-label">New Value</span>
                  <div className="aaud-diff-val">{selectedLog.newValue || '—'}</div>
                </div>
              </div>
            )}

            <div className="aaud-detail-footer">
              <Button variant="secondary" size="sm" onClick={() => setSelectedLog(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
