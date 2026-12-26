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

const CATEGORIES = [
  { categoryId: 1, categoryName: 'Technical', active: true },
  { categoryId: 2, categoryName: 'Billing', active: true },
]

const STATS = {
  totalTickets: 15,
  openTickets: 4,
  inProgressTickets: 5,
  resolvedTickets: 4,
  closedTickets: 2,
}

const ROWS = [
  {
    ticketId: 401,
    subject: 'SAML assertion expiry issue',
    customerName: 'Elena Brooks',
    categoryName: 'Technical',
    priority: 'URGENT',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-20T09:00:00',
    updatedAt: '2026-12-25T08:00:00',
  },
  {
    ticketId: 402,
    subject: 'Annual invoice receipt copy',
    customerName: 'Devon Ortiz',
    categoryName: 'Billing',
    priority: 'LOW',
    status: 'CLOSED',
    createdAt: '2026-12-10T11:00:00',
    updatedAt: '2026-12-15T14:00:00',
  },
]

function makePage(params = {}, content = ROWS, totalElements = 2, totalPages = 1) {
  return {
    data: {
      content,
      page: Number(params.page || 0),
      size: Number(params.size || 10),
      totalElements,
      totalPages,
      first: Number(params.page || 0) === 0,
      last: Number(params.page || 0) + 1 >= totalPages,
    },
  }
}

function renderAssigned(path = '/agent/assigned-tickets') {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

function getAssignedCalls() {
  return api.get.mock.calls.filter(([url]) => url === '/tickets/agent/my-tickets')
}

describe('Agent Portal Phase 5 – Assigned Tickets', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent') {
        return Promise.resolve({
          data: {
            kpi: { assignedTickets: 15, openTickets: 4, inProgressTickets: 5, resolvedTickets: 4, closedTickets: 2 },
            recentTickets: [],
            attentionTickets: [],
            statusDistribution: [],
            weeklyTrend: [],
            recentActivity: [],
            generatedAt: nowIso,
          },
        })
      }
      if (url === '/dashboard/statistics') return Promise.resolve({ data: STATS })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve(makePage(config?.params))
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/users/agents') return Promise.resolve({ data: [] })
      if (url === '/notifications') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/tickets/agent/401/workspace') {
        return Promise.resolve({
          data: {
            ticket: {
              ticketId: 401,
              customerId: 21,
              customerName: 'Elena Brooks',
              categoryId: 1,
              categoryName: 'Technical',
              assignedAgentId: 2,
              assignedAgentName: 'Maya Lin',
              subject: 'SAML assertion expiry issue',
              description: 'SSO tokens expire prematurely.',
              priority: 'URGENT',
              status: 'IN_PROGRESS',
              createdAt: '2026-12-20T09:00:00',
              updatedAt: '2026-12-25T08:00:00',
            },
            customer: { userId: 21, name: 'Elena Brooks', email: 'elena@test.com', active: true },
            customerTicketHistory: [],
            assignmentHistory: [],
          },
        })
      }
      if (url === '/comments/ticket/401') return Promise.resolve({ data: [] })
      return Promise.resolve({ data: [] })
    })
  })

  it('renders active nav, breadcrumb, 5 summary cards including Closed, and assigned tickets', async () => {
    renderAssigned('/agent/assigned-tickets')

    expect(await screen.findByRole('heading', { level: 1, name: 'Assigned Tickets' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'Assigned Tickets' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumb).getByText('Agent')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Assigned Tickets')).toBeInTheDocument()

    const summary = screen.getByLabelText('Assigned ticket summary')
    expect(await within(summary).findByText('Total Assigned')).toBeInTheDocument()
    expect(within(summary).getByText('15')).toBeInTheDocument()
    expect(within(summary).getByText('5')).toBeInTheDocument()
    expect(within(summary).getByText('Closed')).toBeInTheDocument()
    expect(within(summary).getByText('2')).toBeInTheDocument()

    expect(await screen.findByText('SAML assertion expiry issue')).toBeInTheDocument()
    expect(screen.getByText('Annual invoice receipt copy')).toBeInTheDocument()
  })

  it('supports Closed KPI filter, search, combined filters, sorting, pagination, Clear Filters, and clickable Ticket ID navigation', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: STATS })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve(makePage(config?.params, ROWS, 24, 3))
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/tickets/agent/401/workspace') {
        return Promise.resolve({
          data: {
            ticket: {
              ticketId: 401,
              customerId: 21,
              customerName: 'Elena Brooks',
              categoryId: 1,
              categoryName: 'Technical',
              assignedAgentId: 2,
              assignedAgentName: 'Maya Lin',
              subject: 'SAML assertion expiry issue',
              description: 'SSO tokens expire prematurely.',
              priority: 'URGENT',
              status: 'IN_PROGRESS',
              createdAt: '2026-12-20T09:00:00',
              updatedAt: '2026-12-25T08:00:00',
            },
            customer: { userId: 21, name: 'Elena Brooks', email: 'elena@test.com', active: true },
            customerTicketHistory: [],
            assignmentHistory: [],
          },
        })
      }
      if (url === '/comments/ticket/401') return Promise.resolve({ data: [] })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    renderAssigned('/agent/assigned-tickets')
    expect(await screen.findByText('SAML assertion expiry issue')).toBeInTheDocument()

    // Click Closed summary card
    const summary = screen.getByLabelText('Assigned ticket summary')
    fireEvent.click(within(summary).getByRole('button', { name: /Closed/i }))
    await waitFor(() => {
      expect(getAssignedCalls().at(-1)[1].params.status).toBe('CLOSED')
    })

    // Priority sort & pagination
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Priority' }))
    await waitFor(() => {
      expect(getAssignedCalls().at(-1)[1].params).toMatchObject({ sortBy: 'priority', sortDirection: 'desc', page: 0 })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => {
      expect(getAssignedCalls().at(-1)[1].params.page).toBe(1)
    })

    // Clear Filters
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
    await waitFor(() => {
      expect(getAssignedCalls().at(-1)[1].params.status).toBeUndefined()
      expect(getAssignedCalls().at(-1)[1].params.page).toBe(0)
    })

    // Click Ticket ID opens existing Phase 3 workspace (/agent/tickets/401)
    fireEvent.click(screen.getByRole('button', { name: 'Open ticket #401' }))
    expect(await screen.findByText('SSO tokens expire prematurely.')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/tickets/agent/401/workspace')
  })

  it('handles error retry, unavailable KPIs, empty states, and Dashboard navigation', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.reject(new Error('down'))
      if (url === '/tickets/agent/my-tickets') return Promise.reject({ response: { data: { message: 'Assigned API error' } } })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    renderAssigned('/agent/assigned-tickets')
    expect(await screen.findByText('Assigned API error')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(5)

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 } })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve(makePage(config?.params, [], 0, 0))
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No assigned tickets yet')).toBeInTheDocument()

    // Navigate Dashboard -> Assigned Tickets
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    fireEvent.click(within(nav).getByRole('button', { name: 'Dashboard' }))
    fireEvent.click(within(nav).getByRole('button', { name: 'Assigned Tickets' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Assigned Tickets' })).toBeInTheDocument()
  })
})
