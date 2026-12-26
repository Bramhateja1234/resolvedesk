import axios from 'axios'
import { useCallback, useEffect, useState } from 'react'
import { api, getApiError } from '../api/client'

export function useSystemHealthProbe() {
  const [health, setHealth] = useState({
    loading: true,
    apiStatus: 'CHECKING',
    dbStatus: 'CHECKING',
    aiStatus: null,
    aiMetrics: null,
    bootstrapAvailable: null,
    responseTimeMs: null,
    actuatorDetails: null,
    checkedAt: null,
    error: '',
  })

  const fetchProbeData = useCallback(async () => {
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const [aiStatusRes, aiMetricsRes, bootstrapRes] = await Promise.all([
      api.get('/ai/status'),
      api.get('/ai/metrics'),
      api.get('/bootstrap/status'),
    ])
    const elapsed = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started)
    )

    let actuatorData = null
    try {
      const actuatorRes = await axios.get('/actuator/health', { timeout: 2500 })
      actuatorData = actuatorRes?.data || null
    } catch {
      actuatorData = null
    }

    const actuatorStatus = actuatorData?.status
    const dbCompStatus = actuatorData?.components?.db?.status

    return {
      loading: false,
      apiStatus: actuatorStatus || 'UP',
      dbStatus: dbCompStatus || 'HEALTHY',
      aiStatus: aiStatusRes.data && !Array.isArray(aiStatusRes.data) ? aiStatusRes.data : null,
      aiMetrics: aiMetricsRes.data && !Array.isArray(aiMetricsRes.data) ? aiMetricsRes.data : null,
      bootstrapAvailable: Boolean(bootstrapRes.data?.bootstrapAvailable),
      responseTimeMs: elapsed,
      actuatorDetails: actuatorData,
      checkedAt: new Date().toLocaleTimeString(),
      error: '',
    }
  }, [])

  const runProbe = useCallback(async () => {
    setHealth((prev) => ({ ...prev, loading: true, error: '' }))
    try {
      const next = await fetchProbeData()
      setHealth(next)
    } catch (err) {
      setHealth((prev) => ({
        ...prev,
        loading: false,
        apiStatus: 'DEGRADED',
        dbStatus: 'UNKNOWN',
        checkedAt: new Date().toLocaleTimeString(),
        error: getApiError(err, 'Unable to complete system health probe'),
      }))
    }
  }, [fetchProbeData])

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const next = await fetchProbeData()
        if (!cancelled) setHealth(next)
      } catch (err) {
        if (!cancelled) {
          setHealth((prev) => ({
            ...prev,
            loading: false,
            apiStatus: 'DEGRADED',
            dbStatus: 'UNKNOWN',
            checkedAt: new Date().toLocaleTimeString(),
            error: getApiError(err, 'Unable to complete system health probe'),
          }))
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [fetchProbeData])

  return { health, runProbe }
}
