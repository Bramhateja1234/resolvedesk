import { useEffect, useState } from 'react'
import { api, getApiError } from '../api/client'
import { Button } from './ui/Button'
import { Alert, Badge, ErrorState, LoadingState } from './ui/Feedback'
import { IconRefresh, IconSparkles } from './ui/Icons'
import { Card, CardBody, CardHeader, StatCard } from './ui/Surface'

function DistributionBars({ title, data, emptyText }) {
  const entries = Object.entries(data || {})
  const maxVal = entries.reduce((acc, [, val]) => Math.max(acc, Number(val) || 0), 0) || 1

  return (
    <div className="insight-block">
      <h3>{title}</h3>
      {entries.length === 0 ? (
        <p className="ui-field-helper">{emptyText}</p>
      ) : (
        <div className="insight-bar-list">
          {entries.map(([label, count]) => (
            <div key={label} className="insight-bar-row">
              <div className="insight-bar-head">
                <span>{label}</span>
                <span>{count}</span>
              </div>
              <div className="insight-bar-track">
                <div
                  className="insight-bar-fill"
                  style={{ width: `${Math.max(8, Math.round((Number(count) / maxVal) * 100))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function AiInsightsPanel({ isAdmin = false }) {
  const [insights, setInsights] = useState(null)
  const [metrics, setMetrics] = useState(null)
  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const requests = [api.get('/ai/insights'), api.get('/ai/status')]
        if (isAdmin) {
          requests.push(api.get('/ai/metrics'))
        }
        const results = await Promise.all(requests)
        if (!cancelled) {
          setInsights(results[0].data)
          setStatus(results[1].data)
          if (isAdmin && results[2]) {
            setMetrics(results[2].data)
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiError(err, 'Unable to load AI insights'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [isAdmin])

  async function refreshInsights() {
    setLoading(true)
    setError('')
    try {
      const requests = [api.get('/ai/insights'), api.get('/ai/status')]
      if (isAdmin) {
        requests.push(api.get('/ai/metrics'))
      }
      const results = await Promise.all(requests)
      setInsights(results[0].data)
      setStatus(results[1].data)
      if (isAdmin && results[2]) {
        setMetrics(results[2].data)
      }
    } catch (err) {
      setError(getApiError(err, 'Unable to refresh AI insights'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader
        title="AI Operational Insights"
        subtitle="Real-time support trends, sentiment telemetry, and provider usage grounded in database tickets."
        actions={
          <>
            <Badge tone="brand">
              <IconSparkles size={11} />
              AI-generated
            </Badge>
            <Button variant="secondary" size="sm" loading={loading} onClick={refreshInsights}>
              <IconRefresh size={14} />
              Refresh
            </Button>
          </>
        }
      />

      <CardBody>
        {loading ? (
          <LoadingState label="Analyzing support data..." rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={refreshInsights} />
        ) : (
          <div style={{ display: 'grid', gap: 18 }}>
            {isAdmin && status && (
              <div className="ai-status-banner">
                <span>
                  Provider Status:{' '}
                  <strong>
                    {status.configured ? 'Configured (API Key Set)' : 'Fallback Mode (No API Key)'}
                  </strong>
                </span>
                <span>
                  Model: <strong>{status.model}</strong>
                </span>
              </div>
            )}

            {isAdmin && metrics && (
              <div className="ui-stats-grid">
                <StatCard label="Total AI calls" value={metrics.totalCalls} tone="brand" />
                <StatCard label="Succeeded" value={metrics.successfulCalls} tone="success" />
                <StatCard label="Failed" value={metrics.failedCalls} tone="error" />
                <StatCard label="Fallbacks" value={metrics.fallbackCalls} tone="warning" />
                <StatCard label="Prompt tokens" value={metrics.promptTokens} tone="info" />
                <StatCard label="Total tokens" value={metrics.totalTokens} tone="neutral" />
              </div>
            )}

            {insights && (
              <div style={{ display: 'grid', gap: 16 }}>
                <Alert variant={insights.fallbackUsed ? 'info' : 'success'}>
                  {insights.message}{' '}
                  {insights.fallbackUsed ? '(Deterministic database fallback active)' : ''}
                </Alert>

                <div className="insights-grid-2">
                  <DistributionBars
                    title="Category Distribution"
                    data={insights.categoryDistribution}
                    emptyText="No category data yet."
                  />
                  <DistributionBars
                    title="Sentiment Breakdown"
                    data={insights.sentimentDistribution}
                    emptyText="No sentiment data yet."
                  />
                </div>

                {!insights.insufficientData && (
                  <div className="insights-grid-2">
                    <div className="insight-block">
                      <h3>Common Ticket Problems</h3>
                      <ul className="ai-summary-list">
                        {(insights.commonProblems || []).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="insight-block">
                      <h3>Emerging Trends</h3>
                      <ul className="ai-summary-list">
                        {(insights.emergingTrends || []).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="insight-block">
                      <h3>Common Resolutions</h3>
                      <ul className="ai-summary-list">
                        {(insights.commonResolutions || []).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="insight-block">
                      <h3>Suggested KB Topics</h3>
                      <ul className="ai-summary-list">
                        {(insights.suggestedKbTopics || []).map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  )
}
