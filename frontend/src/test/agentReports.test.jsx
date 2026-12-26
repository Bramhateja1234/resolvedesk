import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { ToastProvider } from '../components/ui/ToastProvider'
import { AuthProvider } from '../context/AuthContext'
import { AgentDashboard } from '../pages/AgentDashboard'
import { seedAuthSession } from './testUtils'

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client')
  return {
    ...actual,
    api: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      patch: vi.fn(),
      delete: vi.fn(),
    },
  }
})

const FULL_REPORT = {
  range: 'LAST_30_DAYS',
  fromDate: '2026-11-26',
  toDate: '2026-12-25',
  timezone: 'Asia/Kolkata',
  summary: {
    totalAssigned: 12,
    openTickets: 3,
    inProgressTickets: 4,
    resolvedTickets: 4,
    closedTickets: 1,
    createdInPeriod: 9,
    resolvedInPeriod: 5,
    auditAttributedResolutions: 4,
    legacyFallbackResolutions: 1,
    reopenedInPeriod: 1,
    reopenedSupported: true,
    avgResolutionHours: 6.5,
    resolutionSampleCount: 5,
    avgFirstResponseHours: null,
    firstResponseSampleCount: 0,
  },
  trend: [
    { date: '2026-12-22', label: 'Dec 22', createdCount: 2, resolvedCount: 1 },
    { date: '2026-12-23', label: 'Dec 23', createdCount: 3, resolvedCount: 2 },
    { date: '2026-12-24', label: 'Dec 24', createdCount: 1, resolvedCount: 1 },
    { date: '2026-12-25', label: 'Dec 25', createdCount: 3, resolvedCount: 1 },
  ],
  statusDistribution: [
    { key: 'OPEN', label: 'Open', count: 3 },
    { key: 'IN_PROGRESS', label: 'In Progress', count: 4 },
    { key: 'RESOLVED', label: 'Resolved', count: 4 },
    { key: 'CLOSED', label: 'Closed', count: 1 },
  ],
  priorityDistribution: [
    { key: 'LOW', label: 'Low', count: 2 },
    { key: 'MEDIUM', label: 'Medium', count: 4 },
    { key: 'HIGH', label: 'High', count: 3 },
    { key: 'CRITICAL', label: 'Critical', count: 2 },
    { key: 'URGENT', label: 'Urgent', count: 1 },
  ],
  categoryDistribution: [
    { categoryName: 'Network & VPN', totalAssigned: 7, openTickets: 2, inProgressTickets: 2, resolvedTickets: 2, closedTickets: 1 },
    { categoryName: 'Billing', totalAssigned: 5, openTickets: 1, inProgressTickets: 2, resolvedTickets: 2, closedTickets: 0 },
  ],
  attributionNote: 'Period resolutions credit tickets whose latest RESOLVED audit record belongs to you.',
  generatedAt: new Date().toISOString(),
}

const EMPTY_REPORT = {
  ...FULL_REPORT,
  range: 'TODAY',
  summary: {
    totalAssigned: 0,
    openTickets: 0,
    inProgressTickets: 0,
    resolvedTickets: 0,
    closedTickets: 0,
    createdInPeriod: 0,
    resolvedInPeriod: 0,
    auditAttributedResolutions: 0,
    legacyFallbackResolutions: 0,
    reopenedInPeriod: 0,
    reopenedSupported: true,
    avgResolutionHours: null,
    resolutionSampleCount: 0,
    avgFirstResponseHours: null,
    firstResponseSampleCount: 0,
  },
  trend: [{ date: '2026-12-25', label: 'Dec 25', createdCount: 0, resolvedCount: 0 }],
  statusDistribution: [{ key: 'OPEN', label: 'Open', count: 0 }],
  priorityDistribution: [{ key: 'LOW', label: 'Low', count: 0 }],
  categoryDistribution: [],
}

function renderReports() {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/agent/reports']}>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

describe('Agent Portal Phase 8 – Reports', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })
  })

  it('renders active nav, breadcrumb, KPI cards, Unavailable metric, charts, category table, and handles range validation', async () => {
    api.get.mockImplementation((url, cfg) => {
      if (url === '/reports/agent/overview') {
        if (cfg?.params?.range === 'TODAY') return Promise.resolve({ data: EMPTY_REPORT })
        return Promise.resolve({ data: { ...FULL_REPORT, range: cfg?.params?.range || 'LAST_30_DAYS' } })
      }
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications') return Promise.resolve({ data: { content: [] } })
      return Promise.resolve({ data: [] })
    })

    renderReports()

    expect(await screen.findByRole('heading', { level: 1, name: 'Reports' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'Reports' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(breadcrumb).getByText('Reports')).toBeInTheDocument()

    // KPI cards including honest Unavailable for null first response time
    const kpiGrid = screen.getByLabelText('Agent report KPI metrics')
    expect(within(kpiGrid).getByText('Total Assigned')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('12')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('6.5 hrs')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('Unavailable')).toBeInTheDocument()

    // Charts & category summary table
    expect(screen.getByRole('img', { name: /created versus resolved ticket trend chart/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /ticket distribution by status/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /ticket distribution by priority/i })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /ticket distribution by category/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Category Workload Summary' })).toBeInTheDocument()
    expect(screen.getByText(/Metric Attribution & Data Scope/i)).toBeInTheDocument()

    // Custom Range validation: start > end
    fireEvent.change(screen.getByLabelText('Report date range'), { target: { value: 'CUSTOM' } })
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-12-20' } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Range' }))
    expect(await screen.findByText('Start date must be on or before end date.')).toBeInTheDocument()

    // Valid custom range sends API request
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2026-12-15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Range' }))
    await waitFor(() => {
      const customCall = api.get.mock.calls.find(
        ([u, cfg]) =>
          u === '/reports/agent/overview' &&
          cfg?.params?.range === 'CUSTOM' &&
          cfg?.params?.fromDate === '2026-12-01' &&
          cfg?.params?.toDate === '2026-12-15'
      )
      expect(customCall).toBeTruthy()
    })

    // Switching to TODAY triggers empty states cleanly
    fireEvent.change(screen.getByLabelText('Report date range'), { target: { value: 'TODAY' } })
    expect(await screen.findByText('No trend activity in this period')).toBeInTheDocument()
    expect(screen.getByText('No category data yet')).toBeInTheDocument()

    // Reset Range restores LAST_30_DAYS
    fireEvent.click(screen.getByRole('button', { name: 'Reset Range' }))
    expect(await screen.findByText('6.5 hrs')).toBeInTheDocument()
  })

  it('displays retryable error state when report API fails', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/reports/agent/overview') {
        return Promise.reject({ response: { status: 500, data: { message: 'Reports API unavailable' } } })
      }
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications') return Promise.resolve({ data: { content: [] } })
      return Promise.resolve({ data: [] })
    })

    renderReports()
    expect(await screen.findByText('Reports API unavailable')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/reports/agent/overview') return Promise.resolve({ data: FULL_REPORT })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications') return Promise.resolve({ data: { content: [] } })
      return Promise.resolve({ data: [] })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Created vs Resolved Trend')).toBeInTheDocument()
  })
})
