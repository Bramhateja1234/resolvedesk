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
const twoHoursAgoIso = new Date(Date.now() - 2 * 3600000).toISOString()

const CATEGORIES = [
  { categoryId: 1, categoryName: 'Technical', active: true },
  { categoryId: 2, categoryName: 'Billing', active: true },
]

const SUMMARY = {
  totalUnassigned: 6,
  highPriority: 2,
  criticalOrUrgent: 2,
  awaitingAssignment: 4,
  closedUnassigned: 1,
}

const ROWS = [
  {
    ticketId: 301,
    subject: 'SSO outage in EU cluster',
    customerName: 'Nora Patel',
    categoryName: 'Technical',
    priority: 'URGENT',
    status: 'OPEN',
    createdAt: twoHoursAgoIso,
    updatedAt: twoHoursAgoIso,
  },
  {
    ticketId: 302,
    subject: 'Invoice refund delay',
    customerName: 'Owen Park',
    categoryName: 'Billing',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    createdAt: twoHoursAgoIso,
    updatedAt: twoHoursAgoIso,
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

function renderUnassigned(path = '/agent/unassigned-tickets') {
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

function getQueueCalls() {
  return api.get.mock.calls.filter(([url]) => url === '/tickets/agent/unassigned')
}

describe('Agent Portal Phase 4 – Unassigned Tickets Queue & Claiming', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent') {
        return Promise.resolve({
          data: {
            kpi: { assignedTickets: 4, openTickets: 1, inProgressTickets: 2, resolvedTickets: 1, closedTickets: 0 },
            recentTickets: [],
            attentionTickets: [],
            statusDistribution: [],
            weeklyTrend: [],
            recentActivity: [],
            generatedAt: nowIso,
          },
        })
      }
      if (url === '/dashboard/agent/unassigned-summary') return Promise.resolve({ data: SUMMARY })
      if (url === '/tickets/agent/unassigned') return Promise.resolve(makePage(config?.params))
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/users/agents') return Promise.resolve({ data: [] })
      if (url === '/notifications') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/tickets/agent/unassigned/301/preview') {
        return Promise.resolve({
          data: {
            ticketId: 301,
            subject: 'SSO outage in EU cluster',
            description: 'Cluster users cannot log in.',
            categoryName: 'Technical',
            priority: 'URGENT',
            status: 'OPEN',
            customerName: 'Nora Patel',
            createdAt: twoHoursAgoIso,
            updatedAt: twoHoursAgoIso,
            claimable: true,
          },
        })
      }
      if (url === '/tickets/agent/301/workspace') {
        return Promise.resolve({
          data: {
            ticket: {
              ticketId: 301,
              customerId: 12,
              customerName: 'Nora Patel',
              categoryId: 1,
              categoryName: 'Technical',
              assignedAgentId: 2,
              assignedAgentName: 'Maya Lin',
              subject: 'SSO outage in EU cluster',
              description: 'Cluster users cannot log in.',
              priority: 'URGENT',
              status: 'IN_PROGRESS',
              createdAt: twoHoursAgoIso,
              updatedAt: nowIso,
            },
            customer: { userId: 12, name: 'Nora Patel', email: 'nora@test.com', active: true },
            customerTicketHistory: [],
            assignmentHistory: [],
          },
        })
      }
      if (url === '/comments/ticket/301') return Promise.resolve({ data: [] })
      return Promise.resolve({ data: [] })
    })
  })

  it('renders active sidebar nav, breadcrumb, summary cards, waiting time, and unassigned rows', async () => {
    renderUnassigned('/agent/unassigned-tickets')

    expect(await screen.findByRole('heading', { level: 1, name: 'Unassigned Tickets' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'Unassigned Tickets' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumb).getByText('Agent')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Unassigned Tickets')).toBeInTheDocument()

    const summary = screen.getByLabelText('Unassigned ticket summary')
    expect(await within(summary).findByText('6')).toBeInTheDocument()
    expect(within(summary).getByText('4')).toBeInTheDocument()
    expect(within(summary).getByText(/1 closed excluded/i)).toBeInTheDocument()

    expect(await screen.findByText('SSO outage in EU cluster')).toBeInTheDocument()
    expect(screen.getByText('Invoice refund delay')).toBeInTheDocument()
    expect(screen.getAllByText(/2h/).length).toBeGreaterThanOrEqual(1)
  })

  it('supports summary click filter, 300ms search debounce, filters, sorting, chips, pagination, and Clear All', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent/unassigned-summary') return Promise.resolve({ data: SUMMARY })
      if (url === '/tickets/agent/unassigned') return Promise.resolve(makePage(config?.params, ROWS, 25, 3))
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    renderUnassigned('/agent/unassigned-tickets')
    expect(await screen.findByText('SSO outage in EU cluster')).toBeInTheDocument()

    // Click Critical / Urgent card -> priority CRITICAL,URGENT
    const summary = screen.getByLabelText('Unassigned ticket summary')
    fireEvent.click(within(summary).getByRole('button', { name: /Critical \/ Urgent/i }))
    await waitFor(() => {
      expect(getQueueCalls().at(-1)[1].params.priority).toBe('CRITICAL,URGENT')
      expect(getQueueCalls().at(-1)[1].params.status).toBeUndefined()
    })
    expect(within(screen.getByLabelText('Active filters')).getByText('Priority: CRITICAL / URGENT')).toBeInTheDocument()

    // Click Awaiting Assignment card -> status OPEN
    fireEvent.click(within(summary).getByRole('button', { name: /Awaiting Assignment/i }))
    await waitFor(() => {
      expect(getQueueCalls().at(-1)[1].params.status).toBe('OPEN')
    })

    // Inverted date blocked
    const callsBeforeInvalid = getQueueCalls().length
    fireEvent.change(screen.getByLabelText('From Date'), { target: { value: '2026-12-21' } })
    fireEvent.change(screen.getByLabelText('To Date'), { target: { value: '2026-12-10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))
    expect(await screen.findByText('From date must be on or before To date.')).toBeInTheDocument()
    expect(getQueueCalls().length).toBe(callsBeforeInvalid)

    // Priority + category + valid dates
    fireEvent.change(screen.getByLabelText('From Date'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('To Date'), { target: { value: '2026-12-21' } })
    fireEvent.change(screen.getByLabelText('Filter by priority'), { target: { value: 'HIGH' } })
    fireEvent.change(screen.getByLabelText('Filter by category'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))
    await waitFor(() => {
      expect(getQueueCalls().at(-1)[1].params).toMatchObject({
        status: 'OPEN',
        priority: 'HIGH',
        categoryId: 2,
        fromDate: '2026-12-01',
        toDate: '2026-12-21',
      })
    })
    expect(within(screen.getByLabelText('Active filters')).getByText('Category: Billing')).toBeInTheDocument()

    // Sorting Highest priority -> priority desc
    fireEvent.change(screen.getByLabelText('Sort tickets'), { target: { value: 'priority:desc' } })
    await waitFor(() => {
      expect(getQueueCalls().at(-1)[1].params).toMatchObject({ sortBy: 'priority', sortDirection: 'desc', page: 0 })
    })

    // Search debounce
    fireEvent.change(screen.getByLabelText('Search unassigned tickets'), { target: { value: '  #301  ' } })
    await waitFor(() => {
      expect(getQueueCalls().at(-1)[1].params.search).toBe('#301')
    }, { timeout: 1500 })

    // Pagination + page size
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => {
      expect(getQueueCalls().at(-1)[1].params.page).toBe(1)
    })
    fireEvent.change(screen.getByLabelText('Rows per page'), { target: { value: '20' } })
    await waitFor(() => {
      expect(getQueueCalls().at(-1)[1].params).toMatchObject({ size: 20, page: 0 })
    })

    // Clear All
    fireEvent.click(screen.getByRole('button', { name: 'Clear All' }))
    await waitFor(() => {
      const params = getQueueCalls().at(-1)[1].params
      expect(params.search).toBeUndefined()
      expect(params.status).toBeUndefined()
      expect(params.priority).toBeUndefined()
      expect(params.sortBy).toBe('createdAt')
    })
  })

  it('claims a ticket via confirmation dialog, refreshes queue/summary, opens workspace, and handles 409 conflicts honestly', async () => {
    renderUnassigned('/agent/unassigned-tickets')
    expect(await screen.findByText('SSO outage in EU cluster')).toBeInTheDocument()

    const row301 = screen.getByText('SSO outage in EU cluster').closest('tr')
    fireEvent.click(within(row301).getByRole('button', { name: 'Claim Ticket' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(/move its status from OPEN to IN_PROGRESS/i)).toBeInTheDocument()

    const summaryCallsBefore = api.get.mock.calls.filter(([u]) => u === '/dashboard/agent/unassigned-summary').length
    api.post.mockResolvedValueOnce({
      data: {
        ticketId: 301,
        assignmentId: 91,
        assignedAgentId: 2,
        assignedAgentName: 'Maya Lin',
        status: 'IN_PROGRESS',
        message: 'Ticket #301 has been successfully assigned to you.',
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Claim' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/tickets/agent/301/claim')
    })
    expect((await screen.findAllByText('Ticket #301 has been successfully assigned to you.')).length).toBeGreaterThanOrEqual(1)
    await waitFor(() => {
      const summaryCallsAfter = api.get.mock.calls.filter(([u]) => u === '/dashboard/agent/unassigned-summary').length
      expect(summaryCallsAfter).toBeGreaterThan(summaryCallsBefore)
    })

    // 409 conflict on claiming another ticket
    const row302 = screen.getByText('Invoice refund delay').closest('tr')
    fireEvent.click(within(row302).getByRole('button', { name: 'Claim Ticket' }))
    api.post.mockRejectedValueOnce({ response: { status: 409, data: { message: 'Already claimed' } } })
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm Claim' }))
    expect(
      (await screen.findAllByText('This ticket has already been claimed by another agent. Refreshing the list...')).length
    ).toBeGreaterThanOrEqual(1)

    // Action button opens restricted read-only preview (/agent/unassigned-tickets/301), NEVER /workspace before claiming
    fireEvent.click(within(row301).getByRole('button', { name: 'View Details' }))
    expect(await screen.findByText(/UNASSIGNED – READ-ONLY PREVIEW/i)).toBeInTheDocument()
    expect(screen.getByText('Cluster users cannot log in.')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/tickets/agent/unassigned/301/preview')
    expect(api.get).not.toHaveBeenCalledWith('/tickets/agent/301/workspace')
    expect(screen.queryByRole('button', { name: 'Send Reply' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add Note' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Update ticket status')).not.toBeInTheDocument()

    // Claiming from preview unlocks and redirects to the normal Phase 3 workspace (/agent/tickets/301)
    api.post.mockResolvedValueOnce({
      data: {
        ticketId: 301,
        assignmentId: 92,
        assignedAgentId: 2,
        assignedAgentName: 'Maya Lin',
        status: 'IN_PROGRESS',
        message: 'Ticket #301 has been successfully assigned to you.',
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Claim Ticket' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm Claim' }))
    expect(await screen.findByText('Conversation Timeline (0)')).toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/tickets/agent/301/workspace')
  })

  it('handles empty queue, error retry, unavailable summary, and navigation from Dashboard', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/agent/unassigned-summary') return Promise.reject(new Error('down'))
      if (url === '/tickets/agent/unassigned') return Promise.reject({ response: { data: { message: 'Queue API error' } } })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    renderUnassigned('/agent/unassigned-tickets')
    expect(await screen.findByText('Queue API error')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(4)

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/agent/unassigned-summary') {
        return Promise.resolve({ data: { totalUnassigned: 0, highPriority: 0, criticalOrUrgent: 0, awaitingAssignment: 0, closedUnassigned: 0 } })
      }
      if (url === '/tickets/agent/unassigned') return Promise.resolve(makePage(config?.params, [], 0, 0))
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Queue is all clear')).toBeInTheDocument()

    // Navigate back to Dashboard and verify sidebar click into Unassigned Tickets
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    fireEvent.click(within(nav).getByRole('button', { name: 'Dashboard' }))
    fireEvent.click(within(nav).getByRole('button', { name: 'Unassigned Tickets' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Unassigned Tickets' })).toBeInTheDocument()
  })
})
