import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { AdminOverviewSection } from '../components/admin/AdminOverviewSection'
import { AuthProvider } from '../context/AuthContext'
import { AdminDashboard } from '../pages/AdminDashboard'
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

const SAMPLE_OVERVIEW = {
  days: 30,
  dailySeries: [
    { date: '2026-12-18', label: 'Dec 18', createdCount: 2, resolvedCount: 1, openCount: 1 },
    { date: '2026-12-19', label: 'Dec 19', createdCount: 1, resolvedCount: 1, openCount: 1 },
    { date: '2026-12-20', label: 'Dec 20', createdCount: 3, resolvedCount: 2, openCount: 2 },
  ],
  kpi: {
    newTickets: 6,
    prevNewTickets: 4,
    resolvedTickets: 4,
    prevResolvedTickets: 4,
    unresolvedTickets: 2,
    openTickets: 1,
    unassignedTickets: 1,
  },
  performance: {
    avgResolutionHours: 4.5,
    resolvedSampleCount: 4,
    periodAvgResolutionHours: 4.0,
    prevPeriodAvgResolutionHours: 5.0,
    avgFirstResponseHours: 0.75,
    firstResponseSampleCount: 3,
    slaTargetConfigured: false,
  },
  categoryBreakdown: [
    { categoryName: 'Billing', count: 4 },
    { categoryName: 'Technical', count: 2 },
  ],
  satisfaction: {
    averageRating: 4.3,
    totalResponses: 3,
    satisfactionPercent: 66.7,
    distribution: [
      { stars: 5, count: 1 },
      { stars: 4, count: 1 },
      { stars: 3, count: 0 },
      { stars: 2, count: 1 },
      { stars: 1, count: 0 },
    ],
  },
  recentActivities: [
    {
      id: 'created-101',
      eventType: 'TICKET_CREATED',
      summary: 'Ticket #101 created (Invoice PDF issue)',
      actorName: 'Alice Carter',
      ticketId: 101,
      timestamp: '2026-12-20T10:00:00',
    },
    {
      id: 'assign-5',
      eventType: 'TICKET_ASSIGNED',
      summary: 'Ticket #101 assigned to Maya Lin',
      actorName: 'Root Admin',
      ticketId: 101,
      timestamp: '2026-12-20T10:05:00',
    },
  ],
  agentPerformance: [
    {
      agentId: 2,
      agentName: 'Maya Lin',
      active: true,
      assignedCount: 5,
      openCount: 1,
      inProgressCount: 1,
      resolvedCount: 2,
      closedCount: 1,
      avgResolutionHours: 4.2,
      resolutionSharePercent: 60,
      averageRating: 4.5,
    },
  ],
  operationalOverview: {
    backendStatus: 'UP',
    databaseStatus: 'UP',
    aiConfigured: false,
    aiModel: 'gpt-4o-mini',
    aiTotalCalls: 5,
    aiSuccessfulCalls: 3,
    aiFailedCalls: 1,
    aiFallbackCalls: 2,
    smtpConfigured: false,
    recentWarnings: [
      {
        feature: 'CHAT',
        errorType: 'TIMEOUT',
        fallbackUsed: true,
        latencyMs: 1200,
        timestamp: '2026-12-20T09:50:00',
      },
    ],
  },
}

describe('Admin Dashboard Overview (Phase 1)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('renders all 9 sections (A–I) with real backend metrics, zero payment widgets, and working range selector', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 1, name: 'Root Admin', email: 'admin@test.com', role: 'ADMIN' })

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/admin-overview') {
        return Promise.resolve({ data: SAMPLE_OVERVIEW })
      }
      if (url === '/dashboard/statistics') {
        return Promise.resolve({ data: { totalUsers: 10, totalTickets: 6, unassignedTickets: 1 } })
      }
      if (url === '/tickets/paged' || url === '/users/paged') {
        return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      }
      if (url === '/ai/status') return Promise.resolve({ data: { configured: false, model: 'gpt-4o-mini' } })
      if (url === '/ai/metrics') return Promise.resolve({ data: { totalCalls: 5 } })
      if (url === '/bootstrap/status') return Promise.resolve({ data: { bootstrapAvailable: false } })
      return Promise.resolve({ data: [] })
    })

    render(
      <AuthProvider>
        <MemoryRouter>
          <AdminDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    // Shell visual consistency checks (sidebar heading + topbar breadcrumb)
    expect(await screen.findAllByText('Admin Portal')).toHaveLength(2)
    expect(screen.getByPlaceholderText('Search tickets, users or reports...')).toBeInTheDocument()
    expect(screen.getByText('WORKSPACE')).toBeInTheDocument()
    expect(screen.getByText('MANAGEMENT')).toBeInTheDocument()
    expect(screen.getByText('SYSTEM')).toBeInTheDocument()
    expect(screen.getByText('ACCOUNT')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Assignments' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Audit Logs' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument()

    // Section A: Ticket Status Overview + range selector + smooth spline & hover tooltip
    const statusSec = await screen.findByRole('region', { name: 'Ticket Status Overview' })
    expect(statusSec).toBeInTheDocument()
    const spline = statusSec.querySelector('[data-series="open-backlog"]')
    expect(spline).toHaveAttribute('stroke', '#F59E0B')
    expect(spline.getAttribute('d')).toContain(' C ')
    await user.hover(within(statusSec).getByLabelText(/Dec 20: 3 created, 2 resolved, 2 open backlog/i))
    const tooltip = within(statusSec).getByRole('tooltip')
    expect(within(tooltip).getByText('Open Backlog')).toBeInTheDocument()
    expect(within(tooltip).getByText('3')).toBeInTheDocument()
    const rangeSelect = screen.getByLabelText('Dashboard date range')
    await user.selectOptions(rangeSelect, '7')
    expect(api.get).toHaveBeenCalledWith('/dashboard/admin-overview', { params: { days: 7 } })

    // Section B: Performance Cards
    expect(within(screen.getByRole('region', { name: 'Average Resolution Time' })).getByText('4.5 hrs')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Average First Response Time' })).getByText('45 min')).toBeInTheDocument()
    expect(screen.getByText('No SLA target configured')).toBeInTheDocument()

    // Section C: 5-card KPI Strip
    const strip = screen.getByRole('region', { name: 'Ticket KPI strip' })
    expect(within(strip).getByText('New Tickets')).toBeInTheDocument()
    expect(within(strip).getByText('+50% vs prev')).toBeInTheDocument()
    expect(within(strip).getByText('Resolved Tickets')).toBeInTheDocument()
    expect(within(strip).getByText('Unresolved Tickets')).toBeInTheDocument()
    expect(within(strip).getByText('Open Tickets')).toBeInTheDocument()
    expect(within(strip).getByText('Unassigned Tickets')).toBeInTheDocument()

    // Section D: Tickets by Category
    const catSec = screen.getByRole('region', { name: 'Tickets by Category' })
    expect(within(catSec).getByText('Billing')).toBeInTheDocument()
    expect(within(catSec).getByText('Technical')).toBeInTheDocument()

    // Section E: Customer Satisfaction
    const csatSec = screen.getByRole('region', { name: 'Customer Satisfaction' })
    expect(within(csatSec).getByText('4.3')).toBeInTheDocument()
    expect(within(csatSec).getByText('66.7% rated 4–5★')).toBeInTheDocument()

    // Section F: Tickets Received
    expect(screen.getByRole('region', { name: 'Tickets Received' })).toBeInTheDocument()

    // Section G: Recent Activities
    const actSec = screen.getByRole('region', { name: 'Recent Activities' })
    expect(within(actSec).getByText(/Ticket #101 created/i)).toBeInTheDocument()
    expect(within(actSec).getByText(/Ticket #101 assigned to Maya Lin/i)).toBeInTheDocument()

    // Section H: Agent Performance
    const agentSec = screen.getByRole('region', { name: 'Agent Performance' })
    expect(within(agentSec).getByText('Maya Lin')).toBeInTheDocument()
    expect(within(agentSec).getByText('60%')).toBeInTheDocument()

    // Section I: Operational Overview (no Transaction History!)
    const opsSec = screen.getByRole('region', { name: 'Operational Overview' })
    expect(within(opsSec).getByText('Online')).toBeInTheDocument()
    expect(within(opsSec).getByText('Healthy')).toBeInTheDocument()
    expect(within(opsSec).getByText('Fallback Mode')).toBeInTheDocument()
    expect(within(opsSec).getByText('Not Configured')).toBeInTheDocument()
    expect(within(opsSec).getByText(/TIMEOUT/)).toBeInTheDocument()
    expect(screen.queryByText(/Transaction History/i)).not.toBeInTheDocument()
  })

  it('shows honest loading, error retry, and empty states when no data exists', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()

    const { rerender } = render(
      <AdminOverviewSection
        overview={null}
        overviewLoading
        overviewError=""
        days={30}
        onDaysChange={vi.fn()}
        onRetry={onRetry}
      />
    )
    expect(screen.getByText(/Loading admin operational analytics/i)).toBeInTheDocument()

    rerender(
      <AdminOverviewSection
        overview={null}
        overviewLoading={false}
        overviewError="Overview API unavailable"
        days={30}
        onDaysChange={vi.fn()}
        onRetry={onRetry}
      />
    )
    expect(screen.getByText('Overview API unavailable')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)

    rerender(
      <AdminOverviewSection
        overview={{
          days: 30,
          dailySeries: [],
          kpi: { newTickets: 0, prevNewTickets: 0, resolvedTickets: 0, prevResolvedTickets: 0, unresolvedTickets: 0, openTickets: 0, unassignedTickets: 0 },
          performance: { avgResolutionHours: null, resolvedSampleCount: 0, avgFirstResponseHours: null, firstResponseSampleCount: 0, slaTargetConfigured: false },
          categoryBreakdown: [],
          satisfaction: { averageRating: null, totalResponses: 0, satisfactionPercent: null, distribution: [] },
          recentActivities: [],
          agentPerformance: [],
          operationalOverview: { backendStatus: 'UP', databaseStatus: 'UP', aiConfigured: false, smtpConfigured: false, recentWarnings: [] },
        }}
        overviewLoading={false}
        overviewError=""
        days={30}
        onDaysChange={vi.fn()}
        onRetry={onRetry}
      />
    )
    expect(screen.getByText('No ticket activity in this period')).toBeInTheDocument()
    expect(screen.getByText('No resolved tickets yet')).toBeInTheDocument()
    expect(screen.getByText('No staff public replies yet')).toBeInTheDocument()
    expect(screen.getByText('No feedback ratings yet')).toBeInTheDocument()
    expect(screen.getByText('No recent activities')).toBeInTheDocument()
    expect(screen.getByText('No agents configured')).toBeInTheDocument()
  })
})
