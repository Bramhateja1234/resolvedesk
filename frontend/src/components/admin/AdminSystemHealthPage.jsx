import { useCallback, useEffect, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, Badge, ErrorState, LoadingState } from '../ui/Feedback'
import {
  IconActivity,
  IconCheck,
  IconClock,
  IconMail,
  IconRefresh,
  IconServer,
  IconShield,
  IconSparkles,
} from '../ui/Icons'
import { Card } from '../ui/Surface'

function statusTone(status) {
  switch (String(status || '').toUpperCase()) {
    case 'UP':
    case 'CONFIGURED':
    case 'HEALTHY':
    case 'SUCCESS':
      return 'success'
    case 'DEGRADED':
      return 'warning'
    case 'DOWN':
      return 'error'
    case 'NOT_CONFIGURED':
      return 'info'
    default:
      return 'neutral'
  }
}

function formatStatusLabel(status) {
  if (!status) return 'UNKNOWN'
  return String(status).replace(/_/g, ' ').toUpperCase()
}

function formatUptime(seconds) {
  if (typeof seconds !== 'number' || Number.isNaN(seconds) || seconds < 0) return 'Unavailable'
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${seconds % 60}s`
  return `${seconds}s`
}

function formatDateTime(value) {
  if (!value) return 'None recorded'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

export function AdminSystemHealthPage({ onProbeParent }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await api.get('/admin/system-health')
        if (cancelled) return
        if (res?.data && !Array.isArray(res.data) && res.data.overallStatus) {
          setData(res.data)
          setError('')
        } else {
          setData(null)
          setError('Unable to parse system health response.')
        }
      } catch (err) {
        if (cancelled) return
        setError(getApiError(err, 'Unable to load system health summary'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [refreshTick])

  useEffect(() => {
    if (!autoRefresh) return undefined
    const timer = window.setInterval(() => {
      setLoading(true)
      setRefreshTick((t) => t + 1)
    }, 60000)
    return () => window.clearInterval(timer)
  }, [autoRefresh])

  const handleRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
    onProbeParent?.()
  }, [onProbeParent])

  const heapPercent =
    data?.backend?.heapMaxMb > 0
      ? Math.min(100, Math.round((data.backend.heapUsedMb / data.backend.heapMaxMb) * 100))
      : null

  const overviewCards = data
    ? [
        { key: 'overall', label: 'Overall Status', value: formatStatusLabel(data.overallStatus), tone: statusTone(data.overallStatus), icon: <IconCheck size={16} />, sub: 'Aggregated platform health' },
        { key: 'backend', label: 'Backend Status', value: formatStatusLabel(data.backend?.status), tone: statusTone(data.backend?.status), icon: <IconServer size={16} />, sub: `Profile: ${(data.backend?.activeProfiles || []).join(', ') || 'default'}` },
        { key: 'database', label: 'Database Status', value: formatStatusLabel(data.database?.status), tone: statusTone(data.database?.status), icon: <IconActivity size={16} />, sub: data.database?.productName || 'Relational store' },
        { key: 'api', label: 'API Availability', value: formatStatusLabel(data.api?.status), tone: statusTone(data.api?.status), icon: <IconShield size={16} />, sub: data.api?.dbCheckLatencyMs != null ? `DB ping: ${data.api.dbCheckLatencyMs} ms` : 'Latency unavailable' },
        { key: 'ai', label: 'AI Service Status', value: formatStatusLabel(data.ai?.status), tone: statusTone(data.ai?.status), icon: <IconSparkles size={16} />, sub: data.ai?.configured ? `Model: ${data.ai.model}` : 'Fallback mode active' },
        { key: 'email', label: 'Email Service', value: formatStatusLabel(data.email?.status), tone: statusTone(data.email?.status), icon: <IconMail size={16} />, sub: data.email?.smtpConfigured ? 'SMTP configured' : 'SMTP not configured' },
        { key: 'uptime', label: 'Application Uptime', value: formatUptime(data.backend?.uptimeSeconds), tone: 'blue', icon: <IconClock size={16} />, sub: 'Current JVM session', isText: true },
        { key: 'version', label: 'Application Version', value: data.backend?.appVersion || 'Unavailable', tone: 'blue', icon: <IconServer size={16} />, sub: `Java ${data.backend?.javaVersion || '—'}`, isText: true },
      ]
    : []

  return (
    <div className="ash-root">
      <div className="ash-header">
        <div className="ash-header-copy">
          <h1 className="ash-title">System Health &amp; Diagnostics</h1>
          <p className="ash-subtitle">
            {data?.checkedAt
              ? `Sanitized Admin-only health snapshot • Last checked ${formatDateTime(data.checkedAt)}`
              : 'Live backend, database, AI provider, email, and security readiness status.'}
          </p>
        </div>

        <div className="ash-header-actions">
          <label className="ash-poll-toggle">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
            />
            <span>Auto-refresh (60s)</span>
          </label>
          <Button variant="primary" size="sm" loading={loading} onClick={handleRefresh}>
            <IconRefresh size={14} />
            Refresh Health
          </Button>
        </div>
      </div>

      {error && data && <Alert variant="error">{error}</Alert>}

      {loading && !data ? (
        <Card>
          <div className="ash-state-pad">
            <LoadingState label="Checking system health..." rows={4} />
          </div>
        </Card>
      ) : error && !data ? (
        <Card>
          <div className="ash-state-pad">
            <ErrorState message={error} onRetry={handleRefresh} />
          </div>
        </Card>
      ) : data ? (
        <>
          <div className="ash-kpi-grid">
            {overviewCards.map((card) => (
              <div key={card.key} className={`ash-kpi-card is-${card.tone}`}>
                <div className="ash-kpi-top">
                  <span className="ash-kpi-label">{card.label}</span>
                  <span className={`ash-kpi-icon is-${card.tone}`}>{card.icon}</span>
                </div>
                <div className={`ash-kpi-value ${card.isText ? 'is-compact' : ''}`}>
                  {card.isText ? (
                    card.value
                  ) : (
                    <Badge tone={statusTone(card.value.replace(/ /g, '_'))}>{card.value}</Badge>
                  )}
                </div>
                <span className="ash-kpi-sub">{card.sub}</span>
              </div>
            ))}
          </div>

          <div className="ash-panels-grid">
            <Card>
              <div className="ash-panel-head">
                <h2>Backend &amp; JVM Runtime</h2>
                <Badge tone={statusTone(data.backend?.status)} dot>
                  {formatStatusLabel(data.backend?.status)}
                </Badge>
              </div>
              <div className="ash-panel-body">
                <dl className="ash-kv-list">
                  <div>
                    <dt>Active Profile(s)</dt>
                    <dd>{(data.backend?.activeProfiles || []).join(', ') || 'default'}</dd>
                  </div>
                  <div>
                    <dt>JVM</dt>
                    <dd>{data.backend?.jvmName || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Java Version</dt>
                    <dd>{data.backend?.javaVersion || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>CPU Cores</dt>
                    <dd>{data.backend?.availableProcessors ?? 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>System CPU Load</dt>
                    <dd>
                      {data.backend?.systemCpuLoadPercent != null
                        ? `${data.backend.systemCpuLoadPercent}%`
                        : 'Unavailable'}
                    </dd>
                  </div>
                  <div>
                    <dt>Heap Memory</dt>
                    <dd>
                      {data.backend?.heapUsedMb ?? 0} MB / {data.backend?.heapMaxMb || '—'} MB
                    </dd>
                  </div>
                </dl>
                {heapPercent != null && (
                  <div className="ash-meter" aria-label={`Heap usage ${heapPercent}%`}>
                    <div
                      className={`ash-meter-fill ${heapPercent > 85 ? 'is-warn' : ''}`}
                      style={{ width: `${heapPercent}%` }}
                    />
                  </div>
                )}
              </div>
            </Card>

            <Card>
              <div className="ash-panel-head">
                <h2>Database &amp; Flyway Migrations</h2>
                <Badge tone={statusTone(data.database?.status)} dot>
                  {formatStatusLabel(data.database?.status)}
                </Badge>
              </div>
              <div className="ash-panel-body">
                <dl className="ash-kv-list">
                  <div>
                    <dt>Product</dt>
                    <dd>{data.database?.productName || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Engine Version</dt>
                    <dd>{data.database?.productVersion || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Flyway Status</dt>
                    <dd>{data.database?.flywayStatus || 'UNKNOWN'}</dd>
                  </div>
                  <div>
                    <dt>Schema Version</dt>
                    <dd>{data.database?.schemaVersion ? `v${data.database.schemaVersion}` : 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Pool (Active / Idle)</dt>
                    <dd>
                      {data.database?.poolActive != null && data.database?.poolIdle != null
                        ? `${data.database.poolActive} / ${data.database.poolIdle}`
                        : 'Unavailable'}
                    </dd>
                  </div>
                  <div>
                    <dt>Pool (Total / Max)</dt>
                    <dd>
                      {data.database?.poolTotal != null && data.database?.poolMax != null
                        ? `${data.database.poolTotal} / ${data.database.poolMax}`
                        : 'Unavailable'}
                    </dd>
                  </div>
                </dl>
              </div>
            </Card>

            <Card>
              <div className="ash-panel-head">
                <h2>AI Provider Telemetry</h2>
                <Badge tone={statusTone(data.ai?.status)} dot>
                  {formatStatusLabel(data.ai?.status)}
                </Badge>
              </div>
              <div className="ash-panel-body">
                <dl className="ash-kv-list">
                  <div>
                    <dt>Configuration</dt>
                    <dd>{data.ai?.configured ? 'Configured' : 'Not Configured'}</dd>
                  </div>
                  <div>
                    <dt>Model</dt>
                    <dd>{data.ai?.model || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Fallback Mode</dt>
                    <dd>{data.ai?.fallbackActive ? 'Active (Deterministic)' : 'Standby'}</dd>
                  </div>
                  <div>
                    <dt>Total Calls</dt>
                    <dd>{data.ai?.totalCalls ?? 0}</dd>
                  </div>
                  <div>
                    <dt>Success / Failed / Fallback</dt>
                    <dd>
                      {data.ai?.successfulCalls ?? 0} / {data.ai?.failedCalls ?? 0} /{' '}
                      {data.ai?.fallbackCalls ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt>Last Known Issue</dt>
                    <dd>
                      {data.ai?.lastFailureError
                        ? `${data.ai.lastFailureError} (${formatDateTime(data.ai.lastFailureAt)})`
                        : 'None recorded'}
                    </dd>
                  </div>
                </dl>
                <p className="ash-note">
                  Health checks never send paid test requests to OpenAI or expose API keys.
                </p>
              </div>
            </Card>

            <Card>
              <div className="ash-panel-head">
                <h2>Email &amp; Security Controls</h2>
                <Badge tone={statusTone(data.email?.status)} dot>
                  {formatStatusLabel(data.email?.status)}
                </Badge>
              </div>
              <div className="ash-panel-body">
                <dl className="ash-kv-list">
                  <div>
                    <dt>SMTP Status</dt>
                    <dd>{data.email?.smtpConfigured ? 'Configured' : 'Not Configured'}</dd>
                  </div>
                  <div>
                    <dt>Last Email Delivery</dt>
                    <dd>Not tracked</dd>
                  </div>
                  <div>
                    <dt>JWT Stateless Auth</dt>
                    <dd><Badge tone="success">Enforced</Badge></dd>
                  </div>
                  <div>
                    <dt>Initial Admin Bootstrap</dt>
                    <dd>
                      <Badge tone={data.security?.bootstrapAvailable ? 'warning' : 'success'}>
                        {data.security?.bootstrapAvailable ? 'Open (Setup Pending)' : 'Locked (Admin Exists)'}
                      </Badge>
                    </dd>
                  </div>
                </dl>
                <p className="ash-note">
                  No automatic test emails are sent. SMTP credentials and database connection strings are never exposed.
                </p>
              </div>
            </Card>
          </div>

          <div className="ash-policy-note">
            <IconShield size={15} />
            <span>
              <strong>Sanitization Policy:</strong> This Admin-only endpoint (<code>GET /api/admin/system-health</code>) intentionally omits credentials, JDBC URLs, hostnames, API keys, SMTP passwords, and raw request payloads.
            </span>
          </div>
        </>
      ) : null}
    </div>
  )
}
