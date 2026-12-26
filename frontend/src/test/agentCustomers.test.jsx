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

const SUMMARY = {
  totalCustomers: 6,
  customersWithOpenTickets: 3,
  customersWithInProgressTickets: 2,
  customersWithResolvedTickets: 4,
}

const CUSTOMERS = [
  {
    customerId: 11,
    customerName: 'Alice Mercer',
    active: true,
    totalTickets: 3,
    openTickets: 1,
    inProgressTickets: 1,
    resolvedTickets: 1,
    closedTickets: 0,
    latestActivity: '2026-12-25T09:00:00',
  },
  {
    customerId: 12,
    customerName: 'Bob Lin',
    active: true,
    totalTickets: 2,
    openTickets: 0,
    inProgressTickets: 1,
    resolvedTickets: 1,
    closedTickets: 0,
    latestActivity: '2026-12-24T12:00:00',
  },
]

function makePage(params = {}, content = CUSTOMERS, totalElements = 2, totalPages = 1) {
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

function renderCustomers(path = '/agent/customers') {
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

function getCustomerCalls() {
  return api.get.mock.calls.filter(([url]) => url === '/customers/agent')
}

describe('Agent Portal Phase 6 – Customers Directory', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent') {
        return Promise.resolve({
          data: {
            kpi: { assignedTickets: 5, openTickets: 1, inProgressTickets: 2, resolvedTickets: 2, closedTickets: 0 },
            recentTickets: [],
            attentionTickets: [],
            statusDistribution: [],
            weeklyTrend: [],
            recentActivity: [],
            generatedAt: nowIso,
          },
        })
      }
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 3, openTickets: 1, inProgressTickets: 1, resolvedTickets: 1, closedTickets: 0 } })
      if (url === '/customers/agent/summary') return Promise.resolve({ data: SUMMARY })
      if (url === '/customers/agent') return Promise.resolve(makePage(config?.params))
      if (url === '/tickets/agent/my-tickets') return Promise.resolve({ data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true } })
      if (url === '/categories') return Promise.resolve({ data: [] })
      if (url === '/users/agents') return Promise.resolve({ data: [] })
      if (url === '/notifications') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      return Promise.resolve({ data: [] })
    })
  })

  it('renders active nav, breadcrumb, 4 summary cards, privacy notice, and customer rows without email/phone', async () => {
    renderCustomers('/agent/customers')

    expect(await screen.findByRole('heading', { level: 1, name: 'Customers' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'Customers' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumb).getByText('Agent')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Customers')).toBeInTheDocument()

    const summary = screen.getByLabelText('Customer directory summary')
    expect(await within(summary).findByText('6')).toBeInTheDocument()
    expect(within(summary).getByText('3')).toBeInTheDocument()
    expect(within(summary).getByText('4')).toBeInTheDocument()

    expect(await screen.findByText('Alice Mercer')).toBeInTheDocument()
    expect(screen.getByText('Bob Lin')).toBeInTheDocument()
    expect(screen.getByText(/Email addresses, phone numbers, and internal notes are hidden/i)).toBeInTheDocument()
  })

  it('supports summary card filter, search debounce, sorting, pagination, Clear Filters, and View Tickets navigation', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/customers/agent/summary') return Promise.resolve({ data: SUMMARY })
      if (url === '/customers/agent') return Promise.resolve(makePage(config?.params, CUSTOMERS, 24, 3))
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 3, openTickets: 1, inProgressTickets: 1, resolvedTickets: 1, closedTickets: 0 } })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve({ data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true } })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    renderCustomers('/agent/customers')
    expect(await screen.findByText('Alice Mercer')).toBeInTheDocument()

    // Click With Open Tickets card
    const summary = screen.getByLabelText('Customer directory summary')
    fireEvent.click(within(summary).getByRole('button', { name: /With Open Tickets/i }))
    await waitFor(() => {
      expect(getCustomerCalls().at(-1)[1].params.status).toBe('OPEN')
    })

    // Sort by name ascending
    fireEvent.change(screen.getByLabelText('Sort customers'), { target: { value: 'name:asc' } })
    await waitFor(() => {
      expect(getCustomerCalls().at(-1)[1].params).toMatchObject({ sortBy: 'name', sortDirection: 'asc', page: 0 })
    })

    // Search debounce
    fireEvent.change(screen.getByLabelText('Search customers'), { target: { value: '  #11  ' } })
    await waitFor(() => {
      expect(getCustomerCalls().at(-1)[1].params.search).toBe('#11')
    }, { timeout: 1500 })

    // Pagination + Rows selector
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => {
      expect(getCustomerCalls().at(-1)[1].params.page).toBe(1)
    })
    fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '20' } })
    await waitFor(() => {
      expect(getCustomerCalls().at(-1)[1].params).toMatchObject({ size: 20, page: 0 })
    })

    // Clear Filters
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
    await waitFor(() => {
      const p = getCustomerCalls().at(-1)[1].params
      expect(p.search).toBeUndefined()
      expect(p.status).toBeUndefined()
      expect(p.sortBy).toBe('latestActivity')
    })

    // View Tickets navigates to Assigned Tickets filtered by exact customerId
    const aliceRow = screen.getByText('Alice Mercer').closest('tr')
    fireEvent.click(within(aliceRow).getByRole('button', { name: 'View Tickets' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Assigned Tickets' })).toBeInTheDocument()
    await waitFor(() => {
      const ticketCall = api.get.mock.calls.filter(([u]) => u === '/tickets/agent/my-tickets').at(-1)
      expect(ticketCall[1].params.customerId).toBe(11)
    })
    expect(within(screen.getByLabelText('Active filters')).getByText('Customer: Alice Mercer (#11)')).toBeInTheDocument()
  })

  it('handles error retry, unavailable summary, empty state, and no-results state', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/customers/agent/summary') return Promise.reject(new Error('down'))
      if (url === '/customers/agent') return Promise.reject({ response: { data: { message: 'Customers API error' } } })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    renderCustomers('/agent/customers')
    expect(await screen.findByText('Customers API error')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(4)

    api.get.mockImplementation((url, config) => {
      if (url === '/customers/agent/summary') return Promise.resolve({ data: { totalCustomers: 0, customersWithOpenTickets: 0, customersWithInProgressTickets: 0, customersWithResolvedTickets: 0 } })
      if (url === '/customers/agent') return Promise.resolve(makePage(config?.params, [], 0, 0))
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No assigned customers yet')).toBeInTheDocument()

    // No-results state when filter is active
    fireEvent.change(screen.getByLabelText('Filter by ticket status'), { target: { value: 'OPEN' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))
    expect(await screen.findByText('No matching customers')).toBeInTheDocument()
  })
})
