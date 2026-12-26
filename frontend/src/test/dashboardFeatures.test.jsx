import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { CompletionRing, TicketTrendsChart } from '../components/DashboardCharts'
import { NotificationBell } from '../components/NotificationCenter'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../components/ui/ToastProvider'
import { AdminDashboard } from '../pages/AdminDashboard'
import { AgentDashboard } from '../pages/AgentDashboard'
import { CustomerDashboard } from '../pages/CustomerDashboard'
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

describe('ResolveDesk Dashboard Charts, Notifications, Tasks, Reports & Health', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('renders TicketTrendsChart with real data or honest empty state, and CompletionRing', () => {
    const { rerender } = render(<TicketTrendsChart tickets={[]} />)
    expect(screen.getByText('No trend activity yet')).toBeInTheDocument()

    const nowIso = new Date().toISOString()
    rerender(
      <TicketTrendsChart
        tickets={[
          { ticketId: 1, createdAt: nowIso, resolvedAt: nowIso, status: 'RESOLVED' },
          { ticketId: 2, createdAt: nowIso, status: 'OPEN' },
        ]}
      />
    )
    expect(
      screen.getByRole('img', { name: /ticket trends showing created and resolved tickets/i })
    ).toBeInTheDocument()

    render(<CompletionRing percent={67} label="Completed" />)
    expect(screen.getByRole('img', { name: '67% completed' })).toBeInTheDocument()
  })

  it('supports Customer notification bell popover and mark all as read', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 9, name: 'Ritesh Tayade', email: 'ritesh@test.com', role: 'CUSTOMER' })

    const nowIso = new Date().toISOString()
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 2, openTickets: 1, inProgressTickets: 0, resolvedTickets: 1, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: {
            content: [
              {
                ticketId: 1024,
                subject: 'Login issue on mobile',
                description: 'Cannot sign in',
                status: 'RESOLVED',
                priority: 'MEDIUM',
                createdAt: nowIso,
                resolvedAt: nowIso,
                updatedAt: nowIso,
              },
              {
                ticketId: 1025,
                subject: 'Payment delayed',
                description: 'Pending invoice',
                status: 'OPEN',
                priority: 'HIGH',
                createdAt: nowIso,
                updatedAt: nowIso,
              },
            ],
            page: 0,
            totalPages: 1,
            totalElements: 2,
          },
        })
      }
      if (url === '/notifications/summary') {
        return Promise.resolve({
          data: { totalCount: 2, unreadCount: 2, readCount: 0 },
        })
      }
      if (url === '/notifications') {
        return Promise.resolve({
          data: {
            content: [
              {
                notificationId: 1,
                ticketId: 1024,
                eventType: 'TICKET_RESOLVED',
                title: 'Ticket #1024 has been resolved',
                message: 'Your support request "Login issue on mobile" was marked as Resolved.',
                read: false,
                createdAt: nowIso,
              },
              {
                notificationId: 2,
                ticketId: 1025,
                eventType: 'TICKET_CREATED',
                title: 'Ticket #1025 created',
                message: 'Your support request "Payment delayed" has been submitted.',
                read: false,
                createdAt: nowIso,
              },
            ],
            page: 0,
            size: 5,
            totalPages: 1,
            totalElements: 2,
          },
        })
      }
      if (url === '/kb') {
        return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    api.patch.mockImplementation((url) => {
      if (url === '/notifications/read-all') {
        return Promise.resolve({ data: { totalCount: 2, unreadCount: 0, readCount: 2 } })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('Good morning, Ritesh Tayade!')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByText('Customer Satisfaction')).toBeInTheDocument()
    expect(screen.getByText('No satisfaction ratings yet')).toBeInTheDocument()

    const periodSelect = screen.getByLabelText('Ticket activity period')
    expect(periodSelect).toHaveValue('7')
    await user.selectOptions(periodSelect, '30')
    expect(screen.getByRole('img', { name: /ticket activity over the last 30 days/i })).toBeInTheDocument()

    const bellBtn = screen.getByRole('button', { name: /open notifications \(2 unread\)/i })
    await user.click(bellBtn)

    expect(screen.getByText(/ticket #1024 has been resolved/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }))

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notifications/read-all')
      expect(screen.getByRole('button', { name: 'Open notifications' })).toBeInTheDocument()
    })
  })

  it('renders Customer Dashboard real categories, rated CSAT, and hides INTERNAL notes from Recent Activity', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 9, name: 'Ritesh Tayade', email: 'ritesh@test.com', role: 'CUSTOMER' })
    const nowIso = new Date().toISOString()

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 2, openTickets: 0, inProgressTickets: 1, resolvedTickets: 1, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my' || url === '/tickets/my/paged') {
        const list = [
          {
            ticketId: 1024,
            subject: 'VPN fails to connect',
            description: 'Cannot authenticate VPN',
            categoryName: 'Technical Support',
            status: 'RESOLVED',
            priority: 'HIGH',
            feedbackRating: 5,
            createdAt: nowIso,
            resolvedAt: nowIso,
            updatedAt: nowIso,
          },
          {
            ticketId: 1025,
            subject: 'Invoice Tax Question',
            description: 'Need VAT breakdown',
            categoryName: 'Billing & Payments',
            status: 'IN_PROGRESS',
            priority: 'MEDIUM',
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ]
        if (url === '/tickets/my') return Promise.resolve({ data: list })
        return Promise.resolve({
          data: { content: list, page: 0, totalPages: 1, totalElements: 2 },
        })
      }
      if (url === '/comments/ticket/1024' || url === '/comments/ticket/1025') {
        return Promise.resolve({
          data: [
            {
              commentId: 1,
              comment: 'Secret agent note must stay hidden',
              commentType: 'INTERNAL',
              authorRole: 'AGENT',
              createdAt: nowIso,
            },
            {
              commentId: 2,
              comment: 'We are reviewing your request now.',
              commentType: 'PUBLIC',
              authorRole: 'AGENT',
              createdAt: nowIso,
            },
          ],
        })
      }
      if (url === '/notifications/summary') {
        return Promise.resolve({
          data: { totalCount: 2, unreadCount: 2, readCount: 0 },
        })
      }
      if (url === '/notifications') {
        return Promise.resolve({
          data: {
            content: [
              {
                notificationId: 1,
                ticketId: 1024,
                eventType: 'TICKET_RESOLVED',
                title: 'Ticket #1024 has been resolved',
                message: 'Your support request "Login issue on mobile" was marked as Resolved.',
                read: false,
                createdAt: nowIso,
              },
              {
                notificationId: 2,
                ticketId: 1025,
                eventType: 'TICKET_CREATED',
                title: 'Ticket #1025 created',
                message: 'Your support request "Payment delayed" has been submitted.',
                read: false,
                createdAt: nowIso,
              },
            ],
            page: 0,
            size: 5,
            totalPages: 1,
            totalElements: 2,
          },
        })
      }
      if (url === '/kb') {
        return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    api.patch.mockImplementation((url) => {
      if (url === '/notifications/read-all') {
        return Promise.resolve({ data: { totalCount: 2, unreadCount: 0, readCount: 2 } })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('5.0')).toBeInTheDocument()
    expect(screen.getByText(/based on 1 rating/i)).toBeInTheDocument()
    expect(screen.getByText('Technical Support')).toBeInTheDocument()
    expect(screen.getByText('Billing & Payments')).toBeInTheDocument()
    expect(screen.getAllByText('50%').length).toBeGreaterThanOrEqual(2)
    const replies = await screen.findAllByText('Agent replied')
    expect(replies.length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText(/Secret agent note must stay hidden/i)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Browse Knowledge Base' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Knowledge Base' })
    ).toBeInTheDocument()
  })

  it('loads Agent Phase 1 dashboard from /api/dashboard/agent and displays greeting and attention queue', async () => {
    seedAuthSession({ userId: 4, name: 'Arjun Nair', email: 'arjun@test.com', role: 'AGENT' })

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/agent') {
        return Promise.resolve({
          data: {
            kpi: {
              assignedTickets: 2,
              openTickets: 1,
              inProgressTickets: 1,
              resolvedTickets: 0,
              closedTickets: 0,
              overdueTickets: null,
              overdueSupported: false,
              avgResponseHours: 0.5,
              responseSampleCount: 1,
              avgResolutionHours: null,
              resolutionSampleCount: 0,
              customerSatisfactionRating: 4.7,
              customerRatingCount: 2,
            },
            recentTickets: [
              {
                ticketId: 1024,
                subject: 'Resolve billing discrepancy',
                customerName: 'Priya Sharma',
                priority: 'HIGH',
                status: 'IN_PROGRESS',
                updatedAt: new Date().toISOString(),
              },
            ],
            attentionTickets: [
              {
                ticketId: 1024,
                subject: 'Resolve billing discrepancy',
                customerName: 'Priya Sharma',
                priority: 'HIGH',
                status: 'IN_PROGRESS',
                reason: 'High priority',
                updatedAt: new Date().toISOString(),
              },
            ],
            statusDistribution: [
              { status: 'OPEN', count: 1 },
              { status: 'IN_PROGRESS', count: 1 },
              { status: 'RESOLVED', count: 0 },
              { status: 'CLOSED', count: 0 },
            ],
            weeklyTrend: [],
            recentActivity: [],
            generatedAt: new Date().toISOString(),
          },
        })
      }
      if (url === '/notifications') return Promise.resolve({ data: { content: [], totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      return Promise.resolve({ data: [] })
    })

    render(
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter>
            <AgentDashboard />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    )

    expect(await screen.findByText(/Good (morning|afternoon|evening), Arjun/i)).toBeInTheDocument()
    expect(await screen.findByText(/#1024 Resolve billing discrepancy/i)).toBeInTheDocument()
    expect(screen.getByText('4.7 / 5')).toBeInTheDocument()
  })

  it('displays Admin System Health widget, System Health tab, and Reports tab', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 1, name: 'Super Admin', email: 'admin@test.com', role: 'ADMIN' })

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: {
            totalUsers: 12,
            totalCustomers: 9,
            totalAgents: 2,
            totalTickets: 5,
            openTickets: 1,
            inProgressTickets: 1,
            resolvedTickets: 2,
            closedTickets: 1,
            unassignedTickets: 1,
            averageRating: 4.8,
          },
        })
      }
      if (url === '/tickets/paged' || url === '/users/paged') {
        return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      }
      if (url === '/ai/status') {
        return Promise.resolve({ data: { configured: false, model: 'gpt-4o-mini' } })
      }
      if (url === '/ai/metrics') {
        return Promise.resolve({
          data: {
            configured: false,
            model: 'gpt-4o-mini',
            totalCalls: 4,
            successfulCalls: 3,
            failedCalls: 0,
            fallbackCalls: 1,
            totalTokens: 320,
          },
        })
      }
      if (url === '/bootstrap/status') {
        return Promise.resolve({ data: { bootstrapAvailable: false } })
      }
      if (url === '/admin/system-health') {
        return Promise.resolve({
          data: {
            overallStatus: 'UP',
            backend: {
              status: 'UP',
              uptimeSeconds: 3600,
              appVersion: '0.0.1-SNAPSHOT',
              activeProfiles: ['test'],
              jvmName: 'OpenJDK',
              javaVersion: '25',
              heapUsedMb: 120,
              heapMaxMb: 512,
              availableProcessors: 8,
              systemCpuLoadPercent: 12.5,
            },
            database: {
              status: 'UP',
              productName: 'H2',
              productVersion: '2.5',
              poolActive: 1,
              poolIdle: 4,
              poolTotal: 5,
              poolMax: 10,
              flywayStatus: 'Success',
              schemaVersion: '6',
            },
            api: { status: 'UP', dbCheckLatencyMs: 2 },
            ai: {
              status: 'NOT_CONFIGURED',
              configured: false,
              model: 'gpt-4o-mini',
              fallbackActive: true,
              totalCalls: 4,
              successfulCalls: 3,
              failedCalls: 0,
              fallbackCalls: 1,
              lastFailureError: null,
              lastFailureAt: null,
            },
            email: { status: 'NOT_CONFIGURED', smtpConfigured: false, lastDeliveryStatus: 'NOT_TRACKED' },
            security: { bootstrapAvailable: false, jwtStateless: true },
            checkedAt: '2026-12-21T10:15:00',
          },
        })
      }
      if (url === '/dashboard/admin-reports') {
        return Promise.resolve({
          data: {
            reportType: 'TICKET_SUMMARY',
            title: 'Ticket Summary Report',
            description: 'Created vs. resolved ticket volume trend and cohort KPI snapshot.',
            calculationDefinition: 'Reuses Admin Analytics aggregation.',
            fromDate: '2026-11-22',
            toDate: '2026-12-21',
            rangeDays: 30,
            generatedAt: '2026-12-21T10:15:00',
            totalRecords: 0,
            truncated: false,
            summaryMetrics: [],
            columns: [
              { key: 'date', label: 'Interval Start' },
              { key: 'createdCount', label: 'Created Tickets' },
            ],
            rows: [],
          },
        })
      }
      if (url === '/ai/insights') {
        return Promise.resolve({
          data: {
            insufficientData: false,
            totalTicketsAnalyzed: 5,
            categoryDistribution: { Billing: 3, Technical: 2 },
            sentimentDistribution: { POSITIVE: 3, NEUTRAL: 2 },
          },
        })
      }
      if (url === '/notifications/summary') {
        return Promise.resolve({
          data: { totalCount: 2, unreadCount: 2, readCount: 0 },
        })
      }
      if (url === '/notifications') {
        return Promise.resolve({
          data: {
            content: [
              {
                notificationId: 1,
                ticketId: 1024,
                eventType: 'TICKET_RESOLVED',
                title: 'Ticket #1024 has been resolved',
                message: 'Your support request "Login issue on mobile" was marked as Resolved.',
                read: false,
                createdAt: nowIso,
              },
              {
                notificationId: 2,
                ticketId: 1025,
                eventType: 'TICKET_CREATED',
                title: 'Ticket #1025 created',
                message: 'Your support request "Payment delayed" has been submitted.',
                read: false,
                createdAt: nowIso,
              },
            ],
            page: 0,
            size: 5,
            totalPages: 1,
            totalElements: 2,
          },
        })
      }
      if (url === '/kb') {
        return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    api.patch.mockImplementation((url) => {
      if (url === '/notifications/read-all') {
        return Promise.resolve({ data: { totalCount: 2, unreadCount: 0, readCount: 2 } })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter>
          <AdminDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('Welcome, Super!')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'System Health' })).toBeInTheDocument()
    expect(await screen.findByText('Online', {}, { timeout: 4000 })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'System Health' }))
    expect(await screen.findByText('System Health & Diagnostics')).toBeInTheDocument()
    expect(screen.getByText('Locked (Admin Exists)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reports' }))
    expect(await screen.findByRole('heading', { name: 'Reports & Exports' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export JSON' })).toBeInTheDocument()
  })

  it('NotificationBell renders empty state cleanly when notifications list is empty', async () => {
    const user = userEvent.setup()
    render(<NotificationBell notifications={[]} readIds={[]} />)
    await user.click(screen.getByRole('button', { name: 'Open notifications' }))
    expect(screen.getByText(/you're all caught up/i)).toBeInTheDocument()
  })
})
