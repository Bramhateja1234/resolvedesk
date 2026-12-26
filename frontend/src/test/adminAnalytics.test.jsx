import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminAnalyticsPage } from '../components/admin/AdminAnalyticsPage'
import { ToastProvider } from '../components/ui/ToastProvider'

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
  },
  getApiError: (err, fallback) =>
    err?.response?.data?.message || err?.message || fallback,
}))

import { api } from '../api/client'

const SAMPLE_ANALYTICS = {
  fromDate: '2026-11-21',
  toDate: '2026-12-20',
  rangeDays: 30,
  kpi: {
    totalTickets: 12,
    resolvedTickets: 7,
    openTickets: 3,
    inProgressTickets: 2,
    resolutionRatePercent: 58.3,
    avgResolutionHours: 14.5,
    resolvedSampleCount: 7,
    avgCustomerRating: 4.3,
    totalRatings: 4,
  },
  trend: [
    { date: '2026-12-16', label: 'Dec 16', createdCount: 2, resolvedCount: 1 },
    { date: '2026-12-17', label: 'Dec 17', createdCount: 3, resolvedCount: 2 },
    { date: '2026-12-18', label: 'Dec 18', createdCount: 1, resolvedCount: 2 },
    { date: '2026-12-19', label: 'Dec 19', createdCount: 4, resolvedCount: 1 },
    { date: '2026-12-20', label: 'Dec 20', createdCount: 2, resolvedCount: 1 },
  ],
  statusDistribution: [
    { label: 'OPEN', count: 3, percentage: 25.0 },
    { label: 'IN_PROGRESS', count: 2, percentage: 16.7 },
    { label: 'RESOLVED', count: 5, percentage: 41.7 },
    { label: 'CLOSED', count: 2, percentage: 16.7 },
  ],
  priorityDistribution: [
    { label: 'LOW', count: 2, percentage: 16.7 },
    { label: 'MEDIUM', count: 4, percentage: 33.3 },
    { label: 'HIGH', count: 4, percentage: 33.3 },
    { label: 'CRITICAL', count: 1, percentage: 8.3 },
    { label: 'URGENT', count: 1, percentage: 8.3 },
  ],
  categoryDistribution: [
    { label: 'Billing', count: 5, percentage: 41.7 },
    { label: 'Technical Support', count: 4, percentage: 33.3 },
    { label: 'Account Access', count: 3, percentage: 25.0 },
  ],
  agentPerformance: [
    {
      agentId: 11,
      agentName: 'Priya Nair',
      agentEmail: 'priya@resolvedesk.test',
      active: true,
      assignedCount: 8,
      openCount: 1,
      inProgressCount: 2,
      resolvedCount: 4,
      closedCount: 1,
      resolutionRatePercent: 62.5,
      avgResolutionHours: 11.2,
      resolvedSampleCount: 5,
    },
    {
      agentId: 12,
      agentName: 'Idle Agent',
      agentEmail: 'idle@resolvedesk.test',
      active: false,
      assignedCount: 0,
      openCount: 0,
      inProgressCount: 0,
      resolvedCount: 0,
      closedCount: 0,
      resolutionRatePercent: null,
      avgResolutionHours: null,
      resolvedSampleCount: 0,
    },
  ],
  satisfaction: {
    averageRating: 4.3,
    totalResponses: 4,
    distribution: [
      { stars: 5, count: 2 },
      { stars: 4, count: 1 },
      { stars: 3, count: 1 },
      { stars: 2, count: 0 },
      { stars: 1, count: 0 },
    ],
  },
}

function mockStandardEndpoints(analyticsData = SAMPLE_ANALYTICS) {
  api.get.mockImplementation((url) => {
    if (url === '/dashboard/admin-analytics') {
      return Promise.resolve({ data: analyticsData })
    }
    if (url === '/ai/insights') {
      return Promise.resolve({
        data: {
          fallbackUsed: true,
          insufficientData: true,
          message: 'Not enough tickets for AI insights.',
          categoryDistribution: {},
          sentimentDistribution: {},
        },
      })
    }
    if (url === '/ai/status') {
      return Promise.resolve({ data: { configured: false, model: 'fallback' } })
    }
    if (url === '/ai/metrics') {
      return Promise.resolve({
        data: {
          totalCalls: 0,
          successfulCalls: 0,
          failedCalls: 0,
          fallbackCalls: 0,
          promptTokens: 0,
          totalTokens: 0,
        },
      })
    }
    return Promise.resolve({ data: {} })
  })
}

function renderPage() {
  return render(
    <ToastProvider>
      <AdminAnalyticsPage />
    </ToastProvider>
  )
}

describe('AdminAnalyticsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders KPI cards, smooth spline curves, distributions, agent metrics, and CSAT', async () => {
    mockStandardEndpoints()
    const { container } = renderPage()

    expect(await screen.findByRole('heading', { name: 'Support Analytics' })).toBeInTheDocument()
    expect(await screen.findByText('58.3%')).toBeInTheDocument()
    expect(screen.getByText('14.5 hrs')).toBeInTheDocument()
    expect(screen.getAllByText('4.3 / 5').length).toBeGreaterThanOrEqual(1)

    // Smooth cubic spline paths ('C' commands) for Created and Resolved
    const splines = container.querySelectorAll('path.aan-spline')
    expect(splines.length).toBe(2)
    expect(splines[0].getAttribute('d')).toContain(' C ')
    expect(splines[1].getAttribute('d')).toContain(' C ')

    // Hover/focus tooltip displays exact date and counts
    const dec19Point = container.querySelector('g[aria-label*="Dec 19"]')
    expect(dec19Point).toBeTruthy()
    fireEvent.focus(dec19Point)
    const tooltip = await screen.findByRole('tooltip')
    expect(within(tooltip).getByText('Dec 19')).toBeInTheDocument()
    expect(within(tooltip).getByText('4')).toBeInTheDocument()

    // Three separate distribution cards
    expect(screen.getByRole('heading', { name: 'Tickets by Status' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tickets by Priority' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tickets by Category' })).toBeInTheDocument()
    expect(screen.getByText('Technical Support')).toBeInTheDocument()

    // Agent table shows exact rate & honest '—' for agent with zero assigned tickets
    const table = screen.getByRole('table')
    expect(within(table).getByText('Priya Nair')).toBeInTheDocument()
    expect(within(table).getByText('62.5%')).toBeInTheDocument()
    expect(within(table).getByText('11.2 hrs')).toBeInTheDocument()
    const idleRow = within(table).getByText('Idle Agent').closest('tr')
    expect(within(idleRow).getAllByText('—').length).toBe(2)
    expect(
      screen.getByText(/Assignment count reflects routing volume, not a productivity score/i)
    ).toBeInTheDocument()

    // CSAT card
    expect(screen.getByText('Based on 4 customer ratings')).toBeInTheDocument()
  })

  it('shows honest empty states when range has zero tickets and zero CSAT ratings', async () => {
    mockStandardEndpoints({
      fromDate: '2026-01-01',
      toDate: '2026-01-07',
      rangeDays: 7,
      kpi: {
        totalTickets: 0,
        resolvedTickets: 0,
        openTickets: 0,
        inProgressTickets: 0,
        resolutionRatePercent: null,
        avgResolutionHours: null,
        resolvedSampleCount: 0,
        avgCustomerRating: null,
        totalRatings: 0,
      },
      trend: [{ date: '2026-01-01', label: 'Jan 1', createdCount: 0, resolvedCount: 0 }],
      statusDistribution: [],
      priorityDistribution: [],
      categoryDistribution: [],
      agentPerformance: [],
      satisfaction: { averageRating: null, totalResponses: 0, distribution: [] },
    })

    renderPage()

    expect(await screen.findByText('No ticket activity in selected date range')).toBeInTheDocument()
    expect(screen.getByText('No customer ratings recorded')).toBeInTheDocument()
    expect(screen.getByText('No agents found')).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(3)
  })

  it('re-fetches analytics when preset or custom dates change and rejects inverted range', async () => {
    mockStandardEndpoints()
    renderPage()

    await screen.findByText('58.3%')
    expect(api.get).toHaveBeenCalledWith(
      '/dashboard/admin-analytics',
      expect.objectContaining({ params: expect.objectContaining({ fromDate: expect.any(String), toDate: expect.any(String) }) })
    )

    fireEvent.change(screen.getByLabelText('Date Range'), { target: { value: '7' } })
    await waitFor(() => {
      const calls = api.get.mock.calls.filter(([url]) => url === '/dashboard/admin-analytics')
      expect(calls.length).toBeGreaterThanOrEqual(2)
    })

    const countBeforeInvalid = api.get.mock.calls.filter(([url]) => url === '/dashboard/admin-analytics').length
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2020-01-01' } })

    expect(await screen.findByText('Start date must be on or before end date.')).toBeInTheDocument()
    const countAfterInvalid = api.get.mock.calls.filter(([url]) => url === '/dashboard/admin-analytics').length
    expect(countAfterInvalid).toBe(countBeforeInvalid)
  })

  it('renders Unavailable KPI cards and Retry action on API error', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/admin-analytics') {
        return Promise.reject({ response: { data: { message: 'Analytics service offline' } } })
      }
      if (url === '/ai/insights') {
        return Promise.resolve({
          data: {
            fallbackUsed: true,
            insufficientData: true,
            message: 'Insufficient data',
            categoryDistribution: {},
            sentimentDistribution: {},
          },
        })
      }
      if (url === '/ai/status') {
        return Promise.resolve({ data: { configured: false, model: 'fallback' } })
      }
      return Promise.resolve({ data: {} })
    })

    renderPage()

    expect(await screen.findByText('Analytics service offline')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(6)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})
