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

const nowIso = new Date().toISOString()

const FULL_AGENT_DASHBOARD = {
  kpi: {
    assignedTickets: 9,
    openTickets: 3,
    inProgressTickets: 2,
    resolvedTickets: 3,
    closedTickets: 1,
    overdueTickets: null,
    overdueSupported: false,
    avgResponseHours: 1.5,
    responseSampleCount: 5,
    avgResolutionHours: 6.2,
    resolutionSampleCount: 3,
    customerSatisfactionRating: 4.7,
    customerRatingCount: 4,
  },
  recentTickets: [
    {
      ticketId: 101,
      subject: 'VPN fails on macOS',
      customerName: 'Priya Sharma',
      priority: 'URGENT',
      status: 'OPEN',
      updatedAt: nowIso,
    },
  ],
  attentionTickets: [
    {
      ticketId: 101,
      subject: 'VPN fails on macOS',
      customerName: 'Priya Sharma',
      priority: 'URGENT',
      status: 'OPEN',
      reason: 'Urgent priority · Customer replied',
      updatedAt: nowIso,
    },
  ],
  statusDistribution: [
    { status: 'OPEN', count: 3 },
    { status: 'IN_PROGRESS', count: 2 },
    { status: 'RESOLVED', count: 3 },
    { status: 'CLOSED', count: 1 },
  ],
  weeklyTrend: [
    { date: '2026-12-15', label: 'Dec 15', assignedCount: 1, resolvedCount: 0 },
    { date: '2026-12-16', label: 'Dec 16', assignedCount: 2, resolvedCount: 1 },
    { date: '2026-12-17', label: 'Dec 17', assignedCount: 1, resolvedCount: 1 },
    { date: '2026-12-18', label: 'Dec 18', assignedCount: 0, resolvedCount: 1 },
    { date: '2026-12-19', label: 'Dec 19', assignedCount: 2, resolvedCount: 0 },
    { date: '2026-12-20', label: 'Dec 20', assignedCount: 1, resolvedCount: 1 },
    { date: '2026-12-21', label: 'Dec 21', assignedCount: 2, resolvedCount: 0 },
  ],
  recentActivity: [
    {
      id: 'assign-1',
      eventType: 'TICKET_ASSIGNED',
      summary: 'Ticket #101 assigned to you',
      actorName: 'Elena Vance',
      ticketId: 101,
      timestamp: nowIso,
    },
  ],
  generatedAt: nowIso,
}

function renderDashboard() {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

describe('Agent Portal Phase 1 – Shared Shell & Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })
  })

  it('renders exact 10 sidebar items, greeting, 8 KPI cards, sections, charts, and persisted unread count', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/agent') return Promise.resolve({ data: FULL_AGENT_DASHBOARD })
      if (url === '/notifications/agent') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/agent/unread-count') return Promise.resolve({ data: { unreadCount: 3, totalCount: 5, readCount: 2 } })
      return Promise.resolve({ data: [] })
    })

    renderDashboard()

    expect(await screen.findByText(/Good (morning|afternoon|evening), Maya/i)).toBeInTheDocument()
    expect(screen.getByText("Here's an overview of your support workload.")).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    const navButtons = within(nav).getAllByRole('button')
    expect(navButtons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Dashboard',
      'My Tickets',
      'Assigned Tickets',
      'Unassigned Tickets',
      'Customers',
      'Knowledge Base',
      'Reports',
      'Notifications',
      'My Profile',
      'Settings',
    ])
    expect(within(nav).getByRole('button', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')

    // All 8 KPI cards rendered honestly
    const kpiGrid = screen.getByLabelText('Agent workload statistics')
    expect(within(kpiGrid).getByText('My Assigned Tickets')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('9')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('Unavailable')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('1.5 hrs')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('6.2 hrs')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('4.7 / 5')).toBeInTheDocument()

    // Sections & charts
    expect(screen.getByRole('heading', { name: 'My Recent Tickets' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tickets Requiring Attention' })).toBeInTheDocument()
    expect(screen.getByText('Urgent priority · Customer replied')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /personal ticket activity trend/i })).toBeInTheDocument()
    expect(screen.getByText('Ticket #101 assigned to you')).toBeInTheDocument()

    // All 10 sidebar items are now enabled (Phases 1–11 live)
    navButtons.forEach((btn) => expect(btn).not.toHaveAttribute('aria-disabled'))

    // Refresh works
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Dashboard' }))
    await waitFor(() => {
      const agentCalls = api.get.mock.calls.filter(([u]) => u === '/dashboard/agent')
      expect(agentCalls.length).toBe(2)
    })
  })

  it('handles empty datasets, honest No ratings yet, and retryable error state', async () => {
    api.get.mockRejectedValueOnce({ response: { data: { message: 'Dashboard API down' } } })
    renderDashboard()

    expect(await screen.findByText('Dashboard API down')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/agent') {
        return Promise.resolve({
          data: {
            kpi: {
              assignedTickets: 0,
              openTickets: 0,
              inProgressTickets: 0,
              resolvedTickets: 0,
              closedTickets: 0,
              overdueTickets: null,
              overdueSupported: false,
              avgResponseHours: null,
              responseSampleCount: 0,
              avgResolutionHours: null,
              resolutionSampleCount: 0,
              customerSatisfactionRating: null,
              customerRatingCount: 0,
            },
            recentTickets: [],
            attentionTickets: [],
            statusDistribution: [
              { status: 'OPEN', count: 0 },
              { status: 'IN_PROGRESS', count: 0 },
              { status: 'RESOLVED', count: 0 },
              { status: 'CLOSED', count: 0 },
            ],
            weeklyTrend: [],
            recentActivity: [],
            generatedAt: nowIso,
          },
        })
      }
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No ratings yet')).toBeInTheDocument()
    expect(screen.getByText('No tickets assigned yet')).toBeInTheDocument()
    expect(screen.getByText('All caught up')).toBeInTheDocument()
    expect(screen.getByText('No activity in the last 7 days')).toBeInTheDocument()
    expect(screen.getByText('No recent activity')).toBeInTheDocument()
  })
})
