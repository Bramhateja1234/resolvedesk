import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
  { categoryId: 1, categoryName: 'Billing', active: true },
  { categoryId: 2, categoryName: 'Technical', active: true },
]

const STATS = {
  totalTickets: 12,
  openTickets: 5,
  inProgressTickets: 3,
  resolvedTickets: 4,
}

const SAMPLE_ROWS = [
  {
    ticketId: 101,
    subject: 'VPN fails on macOS',
    customerName: 'Priya Sharma',
    categoryName: 'Technical',
    priority: 'URGENT',
    status: 'OPEN',
    createdAt: '2026-12-18T10:00:00',
    updatedAt: '2026-12-21T08:00:00',
  },
  {
    ticketId: 102,
    subject: 'Duplicate invoice charge',
    customerName: 'Arjun Patel',
    categoryName: 'Billing',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-19T09:00:00',
    updatedAt: '2026-12-20T14:30:00',
  },
]

const DASHBOARD_STUB = {
  kpi: {
    assignedTickets: 12,
    openTickets: 5,
    inProgressTickets: 3,
    resolvedTickets: 4,
    closedTickets: 0,
    overdueTickets: null,
    overdueSupported: false,
    avgResponseHours: 1.2,
    responseSampleCount: 4,
    avgResolutionHours: 5.5,
    resolutionSampleCount: 3,
    customerSatisfactionRating: 4.5,
    customerRatingCount: 2,
  },
  recentTickets: [],
  attentionTickets: [],
  statusDistribution: [],
  weeklyTrend: [],
  recentActivity: [],
  generatedAt: nowIso,
}

function makePageResponse(params = {}, rows = SAMPLE_ROWS, totalElements = 2, totalPages = 1) {
  return {
    data: {
      content: rows,
      page: Number(params.page || 0),
      size: Number(params.size || 10),
      totalElements,
      totalPages,
      first: Number(params.page || 0) === 0,
      last: Number(params.page || 0) + 1 >= totalPages,
    },
  }
}

function renderAgent(initialPath = '/agent/my-tickets') {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

function getTicketCalls() {
  return api.get.mock.calls.filter(([url]) => url === '/tickets/agent/my-tickets')
}

describe('Agent Portal Phase 2 – My Tickets Management', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent') return Promise.resolve({ data: DASHBOARD_STUB })
      if (url === '/dashboard/statistics') return Promise.resolve({ data: STATS })
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/users/agents') return Promise.resolve({ data: [] })
      if (url === '/notifications') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0, totalCount: 0, readCount: 0 } })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve(makePageResponse(config?.params))
      if (url === '/tickets/agent/101/workspace') {
        return Promise.resolve({
          data: {
            ticket: {
              ticketId: 101,
              customerId: 10,
              customerName: 'Priya Sharma',
              customerEmail: 'priya@example.test',
              categoryId: 2,
              categoryName: 'Technical',
              assignedAgentId: 2,
              assignedAgentName: 'Maya Lin',
              subject: 'VPN fails on macOS',
              description: 'Cannot connect after Sequoia upgrade',
              priority: 'URGENT',
              status: 'OPEN',
              createdAt: '2026-12-18T10:00:00',
              updatedAt: '2026-12-21T08:00:00',
            },
            customer: {
              userId: 10,
              name: 'Priya Sharma',
              email: 'priya@example.test',
              phone: '+1-555-0142',
              active: true,
              createdAt: '2026-10-01T10:00:00',
            },
            customerTicketHistory: [],
            assignmentHistory: [],
          },
        })
      }
      if (url === '/tickets/101') {
        return Promise.resolve({
          data: {
            ticketId: 101,
            customerId: 10,
            customerName: 'Priya Sharma',
            categoryId: 2,
            categoryName: 'Technical',
            assignedAgentId: 2,
            assignedAgentName: 'Maya Lin',
            subject: 'VPN fails on macOS',
            description: 'Cannot connect after Sequoia upgrade',
            priority: 'URGENT',
            status: 'OPEN',
            createdAt: '2026-12-18T10:00:00',
            updatedAt: '2026-12-21T08:00:00',
          },
        })
      }
      if (url === '/comments/ticket/101') return Promise.resolve({ data: [] })
      if (url === '/tickets/101/summary') return Promise.resolve({ data: { summary: null } })
      return Promise.resolve({ data: [] })
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders active My Tickets navigation, breadcrumb, summary cards, and ticket rows', async () => {
    renderAgent('/agent/my-tickets')

    expect(await screen.findByRole('heading', { level: 1, name: 'My Tickets' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'My Tickets' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumb).getByText('Agent')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('My Tickets')).toBeInTheDocument()

    // Summary cards from GET /api/dashboard/statistics
    const summarySection = screen.getByLabelText('Ticket summary filters')
    expect(await within(summarySection).findByText('12')).toBeInTheDocument()
    expect(within(summarySection).getByText('5')).toBeInTheDocument()
    expect(within(summarySection).getByText('3')).toBeInTheDocument()
    expect(within(summarySection).getByText('4')).toBeInTheDocument()

    // Ticket rows rendered
    expect(await screen.findByText('VPN fails on macOS')).toBeInTheDocument()
    expect(screen.getByText('Duplicate invoice charge')).toBeInTheDocument()
    expect(screen.getByText('Priya Sharma')).toBeInTheDocument()
    expect(screen.getByText('Arjun Patel')).toBeInTheDocument()
  })

  it('supports summary card status filter, search debounce, combined filters, date validation, and clear filters', async () => {
    renderAgent('/agent/my-tickets')
    expect(await screen.findByText('VPN fails on macOS')).toBeInTheDocument()

    // Click Open summary card
    const summarySection = screen.getByLabelText('Ticket summary filters')
    const openCard = within(summarySection).getByRole('button', { name: /Open/i })
    fireEvent.click(openCard)

    await waitFor(() => {
      const lastCall = getTicketCalls().at(-1)
      expect(lastCall[1].params.status).toBe('OPEN')
      expect(lastCall[1].params.page).toBe(0)
    })
    expect(openCard).toHaveAttribute('aria-pressed', 'true')
    expect(within(screen.getByLabelText('Active filters')).getByText('Status: OPEN')).toBeInTheDocument()

    // Inverted date range blocked client-side
    const callsBeforeInvalid = getTicketCalls().length
    fireEvent.change(screen.getByLabelText('From Date'), { target: { value: '2026-12-21' } })
    fireEvent.change(screen.getByLabelText('To Date'), { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))
    expect(await screen.findByText('From date must be on or before To date.')).toBeInTheDocument()
    expect(getTicketCalls().length).toBe(callsBeforeInvalid)

    // Fix date range + priority + category and apply
    fireEvent.change(screen.getByLabelText('From Date'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('To Date'), { target: { value: '2026-12-21' } })
    fireEvent.change(screen.getByLabelText('Filter by priority'), { target: { value: 'URGENT' } })
    fireEvent.change(screen.getByLabelText('Filter by category'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))

    await waitFor(() => {
      const lastCall = getTicketCalls().at(-1)
      expect(lastCall[1].params).toMatchObject({
        status: 'OPEN',
        priority: 'URGENT',
        categoryId: 2,
        fromDate: '2026-12-01',
        toDate: '2026-12-21',
        page: 0,
      })
    })
    const chips = screen.getByLabelText('Active filters')
    expect(within(chips).getByText('Priority: URGENT')).toBeInTheDocument()
    expect(within(chips).getByText('Category: Technical')).toBeInTheDocument()

    // Debounced search
    const searchInput = screen.getByLabelText('Search tickets')
    fireEvent.change(searchInput, { target: { value: '  #101  ' } })
    await waitFor(
      () => {
        const lastCall = getTicketCalls().at(-1)
        expect(lastCall[1].params.search).toBe('#101')
      },
      { timeout: 1500 }
    )
    expect(screen.getByRole('button', { name: 'Clear search' })).toBeInTheDocument()

    // Clear all filters
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
    await waitFor(() => {
      const lastCall = getTicketCalls().at(-1)
      expect(lastCall[1].params.search).toBeUndefined()
      expect(lastCall[1].params.status).toBeUndefined()
      expect(lastCall[1].params.priority).toBeUndefined()
      expect(lastCall[1].params.categoryId).toBeUndefined()
      expect(lastCall[1].params.fromDate).toBeUndefined()
      expect(lastCall[1].params.toDate).toBeUndefined()
    })
    expect(screen.queryByLabelText('Active filters')).not.toBeInTheDocument()
  })

  it('supports server-side sorting, pagination, page-size selector, refresh, and View Details modal', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent') return Promise.resolve({ data: DASHBOARD_STUB })
      if (url === '/dashboard/statistics') return Promise.resolve({ data: STATS })
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/users/agents') return Promise.resolve({ data: [] })
      if (url === '/notifications') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0, totalCount: 0, readCount: 0 } })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve(makePageResponse(config?.params, SAMPLE_ROWS, 25, 3))
      if (url === '/tickets/agent/101/workspace') {
        return Promise.resolve({
          data: {
            ticket: {
              ticketId: 101,
              customerId: 10,
              customerName: 'Priya Sharma',
              customerEmail: 'priya@example.test',
              categoryId: 2,
              categoryName: 'Technical',
              assignedAgentId: 2,
              assignedAgentName: 'Maya Lin',
              subject: 'VPN fails on macOS',
              description: 'Cannot connect after Sequoia upgrade',
              priority: 'URGENT',
              status: 'OPEN',
              createdAt: '2026-12-18T10:00:00',
              updatedAt: '2026-12-21T08:00:00',
            },
            customer: {
              userId: 10,
              name: 'Priya Sharma',
              email: 'priya@example.test',
              phone: '+1-555-0142',
              active: true,
              createdAt: '2026-10-01T10:00:00',
            },
            customerTicketHistory: [],
            assignmentHistory: [],
          },
        })
      }
      if (url === '/tickets/101') {
        return Promise.resolve({
          data: {
            ticketId: 101,
            customerId: 10,
            customerName: 'Priya Sharma',
            categoryId: 2,
            categoryName: 'Technical',
            assignedAgentId: 2,
            assignedAgentName: 'Maya Lin',
            subject: 'VPN fails on macOS',
            description: 'Cannot connect after Sequoia upgrade',
            priority: 'URGENT',
            status: 'OPEN',
            createdAt: '2026-12-18T10:00:00',
            updatedAt: '2026-12-21T08:00:00',
          },
        })
      }
      if (url === '/comments/ticket/101') return Promise.resolve({ data: [] })
      if (url === '/tickets/101/summary') return Promise.resolve({ data: { summary: null } })
      return Promise.resolve({ data: [] })
    })

    renderAgent('/agent/my-tickets')
    expect(await screen.findByText('VPN fails on macOS')).toBeInTheDocument()

    // Sorting toggles desc -> asc and resets page
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Subject' }))
    await waitFor(() => {
      expect(getTicketCalls().at(-1)[1].params).toMatchObject({ sortBy: 'subject', sortDirection: 'desc', page: 0 })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Subject' }))
    await waitFor(() => {
      expect(getTicketCalls().at(-1)[1].params).toMatchObject({ sortBy: 'subject', sortDirection: 'asc', page: 0 })
    })

    // Pagination buttons
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => {
      expect(getTicketCalls().at(-1)[1].params.page).toBe(1)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Last' }))
    await waitFor(() => {
      expect(getTicketCalls().at(-1)[1].params.page).toBe(2)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    await waitFor(() => {
      expect(getTicketCalls().at(-1)[1].params.page).toBe(1)
    })
    fireEvent.click(screen.getByRole('button', { name: 'First' }))
    await waitFor(() => {
      expect(getTicketCalls().at(-1)[1].params.page).toBe(0)
    })

    // Page size resets to page 0
    fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '20' } })
    await waitFor(() => {
      expect(getTicketCalls().at(-1)[1].params).toMatchObject({ size: 20, page: 0 })
    })

    // Refresh
    const callsBeforeRefresh = getTicketCalls().length
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    await waitFor(() => {
      expect(getTicketCalls().length).toBeGreaterThan(callsBeforeRefresh)
    })

    // View Details navigates to dedicated Phase 3 ticket workspace (/agent/tickets/101)
    const firstRow = screen.getByText('VPN fails on macOS').closest('tr')
    fireEvent.click(within(firstRow).getByRole('button', { name: 'View Details' }))
    expect(await screen.findByText('Cannot connect after Sequoia upgrade')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to My Tickets' })).toBeInTheDocument()
  })

  it('handles empty results, error retry state, and unavailable stats honestly', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/agent') return Promise.resolve({ data: DASHBOARD_STUB })
      if (url === '/dashboard/statistics') return Promise.reject(new Error('Stats down'))
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/tickets/agent/my-tickets') return Promise.reject({ response: { data: { message: 'Tickets endpoint failed' } } })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    renderAgent('/agent/my-tickets')
    expect(await screen.findByText('Tickets endpoint failed')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(4)

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent') return Promise.resolve({ data: DASHBOARD_STUB })
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0 } })
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve(makePageResponse(config?.params, [], 0, 0))
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No assigned tickets yet')).toBeInTheDocument()
  })

  it('switches from Dashboard to My Tickets via sidebar navigation', async () => {
    renderAgent('/agent')
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(await screen.findByText(/Good (morning|afternoon|evening), Maya/i)).toBeInTheDocument()

    fireEvent.click(within(nav).getByRole('button', { name: 'My Tickets' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'My Tickets' })).toBeInTheDocument()
    expect(within(nav).getByRole('button', { name: 'My Tickets' })).toHaveAttribute('aria-current', 'page')
  })
})
