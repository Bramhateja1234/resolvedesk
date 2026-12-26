import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { AuthProvider } from '../context/AuthContext'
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

function renderCustomerPortal() {
  return render(
    <AuthProvider>
      <MemoryRouter>
        <CustomerDashboard />
      </MemoryRouter>
    </AuthProvider>
  )
}

describe('Customer Portal Workflows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    seedAuthSession({ userId: 5, name: 'Alice', email: 'alice@test.com', role: 'CUSTOMER' })
  })

  it('shows loading and API error states gracefully', async () => {
    api.get.mockRejectedValueOnce({ response: { data: { message: 'Service unavailable' } } })

    renderCustomerPortal()

    expect(screen.getByText(/loading tickets/i)).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable')
  })

  it('supports AI preview, ticket creation, filtering, pagination, close, and reopen', async () => {
    const user = userEvent.setup()
    let currentStatus = 'OPEN'

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: {
            totalTickets: 2,
            openTickets: currentStatus === 'OPEN' ? 1 : 0,
            inProgressTickets: 0,
            resolvedTickets: 0,
            closedTickets: currentStatus === 'CLOSED' ? 1 : 0,
          },
        })
      }
      if (url === '/categories') {
        return Promise.resolve({
          data: [
            { categoryId: 1, categoryName: 'Billing' },
            { categoryId: 2, categoryName: 'Technical' },
          ],
        })
      }
      if (url === '/kb/suggest') {
        return Promise.resolve({
          data: [{ articleId: 11, title: 'Refund Guide', content: 'Refunds take 5 days.' }],
        })
      }
      if (url === '/tickets/103') {
        return Promise.resolve({
          data: {
            ticketId: 103,
            customerId: 5,
            customerName: 'Alice',
            subject: 'Double charge',
            description: 'Charged twice today',
            categoryId: 1,
            categoryName: 'Billing',
            priority: 'CRITICAL',
            status: 'OPEN',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        })
      }
      if (url === '/comments/ticket/103') {
        return Promise.resolve({ data: [] })
      }
      if (url === '/tickets/my/paged') {
        const page = config?.params?.page ?? 0
        const search = config?.params?.search ?? ''
        if (search === 'missing') {
          return Promise.resolve({
            data: { content: [], page: 0, totalPages: 0, totalElements: 0 },
          })
        }
        return Promise.resolve({
          data: {
            content: [
              {
                ticketId: page === 0 ? 101 : 102,
                subject: page === 0 ? 'Invoice error' : 'Second page ticket',
                description: 'Billing mismatch',
                categoryName: 'Billing',
                priority: 'HIGH',
                status: currentStatus,
              },
            ],
            page,
            totalPages: 2,
            totalElements: 2,
          },
        })
      }
      return Promise.resolve({ data: [] })
    })

    api.post.mockImplementation((url) => {
      if (url === '/ai/classify-preview') {
        return Promise.resolve({
          data: {
            predictedCategoryId: 1,
            predictedCategoryName: 'Billing',
            predictedPriority: 'CRITICAL',
            issueSummary: 'Billing charge error',
          },
        })
      }
      if (url === '/tickets') {
        return Promise.resolve({ data: { ticketId: 103, status: 'OPEN' } })
      }
      if (url === '/tickets/101/close') {
        currentStatus = 'CLOSED'
        return Promise.resolve({ data: { ticketId: 101, status: 'CLOSED' } })
      }
      if (url === '/tickets/101/reopen') {
        currentStatus = 'OPEN'
        return Promise.resolve({ data: { ticketId: 101, status: 'OPEN' } })
      }
      return Promise.resolve({ data: {} })
    })

    renderCustomerPortal()

    expect(await screen.findByRole('heading', { name: 'My Requests' })).toBeInTheDocument()

    // AI Suggest & Help + Create ticket
    await user.click(screen.getByRole('button', { name: 'Create New Ticket' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()
    await user.type(screen.getByLabelText(/subject/i), 'Double charge')
    await user.type(screen.getByLabelText(/description/i), 'Charged twice today')
    await user.click(screen.getByRole('button', { name: /ai suggest & help/i }))

    expect(await screen.findByText(/ai classification/i)).toBeInTheDocument()
    expect(screen.getByText(/refund guide/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /apply category & priority/i }))
    await user.click(screen.getByRole('button', { name: 'Submit Ticket', exact: true }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets',
        expect.objectContaining({ subject: 'Double charge', categoryId: 1, priority: 'CRITICAL' })
      )
    })

    // Navigates to created ticket details, then navigates cleanly to My Tickets pagination
    expect(await screen.findByRole('heading', { level: 1, name: 'Double charge' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back to My Tickets' }))
    expect(await screen.findByText('#101')).toBeInTheDocument()

    // Pagination Next/Previous buttons on My Tickets
    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(await screen.findByText('#102')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /previous/i }))
    expect(await screen.findByText('#101')).toBeInTheDocument()
  })

  it('supports Phase 2 My Tickets search by ID/subject, KPI & combined filters, sorting, pagination, states, and URL safety', async () => {
    const user = userEvent.setup()
    const nowIso = new Date().toISOString()

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: {
            totalTickets: 3,
            openTickets: 1,
            inProgressTickets: 1,
            resolvedTickets: 1,
            closedTickets: 0,
            averageRating: null,
          },
        })
      }
      if (url === '/categories') {
        return Promise.resolve({
          data: [
            { categoryId: 1, categoryName: 'Billing & Payments' },
            { categoryId: 2, categoryName: 'Technical Support' },
          ],
        })
      }
      if (url === '/tickets/105') {
        return Promise.resolve({
          data: {
            ticketId: 105,
            subject: 'VPN access blocked',
            categoryId: 2,
            categoryName: 'Technical Support',
            priority: 'URGENT',
            status: 'OPEN',
            assignedAgentName: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        })
      }
      if (url === '/tickets/103') {
        return Promise.resolve({
          data: {
            ticketId: 103,
            customerId: 5,
            customerName: 'Alice',
            subject: 'Double charge',
            description: 'Charged twice today',
            categoryId: 1,
            categoryName: 'Billing',
            priority: 'CRITICAL',
            status: 'OPEN',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        })
      }
      if (url === '/comments/ticket/103') {
        return Promise.resolve({ data: [] })
      }
      if (url === '/tickets/my/paged') {
        const p = config?.params || {}
        if (p.search === 'nomatch') {
          return Promise.resolve({
            data: { content: [], page: 0, size: p.size || 10, totalPages: 0, totalElements: 0 },
          })
        }
        if (p.page === 1) {
          return Promise.resolve({
            data: {
              content: [
                {
                  ticketId: 106,
                  subject: 'Second page billing inquiry',
                  categoryId: 1,
                  categoryName: 'Billing & Payments',
                  priority: 'LOW',
                  status: 'RESOLVED',
                  assignedAgentName: 'Maya Lin',
                  createdAt: nowIso,
                  updatedAt: nowIso,
                },
              ],
              page: 1,
              size: p.size || 10,
              totalPages: 2,
              totalElements: 6,
            },
          })
        }
        return Promise.resolve({
          data: {
            content: [
              {
                ticketId: 104,
                subject: 'Invoice Tax Question',
                categoryId: 1,
                categoryName: 'Billing & Payments',
                priority: 'HIGH',
                status: 'IN_PROGRESS',
                assignedAgentName: 'Maya Lin',
                createdAt: nowIso,
                updatedAt: nowIso,
              },
            ],
            page: 0,
            size: p.size || 10,
            totalPages: 2,
            totalElements: 6,
          },
        })
      }
      return Promise.resolve({ data: [] })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/tickets']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'My Tickets' })).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('#104')).toBeInTheDocument()
    expect(within(table).getByText('Maya Lin')).toBeInTheDocument()
    expect(within(table).getByText('In Progress')).toBeInTheDocument()
    expect(within(table).getByText('High')).toBeInTheDocument()

    // Clicking Open KPI card toggles status filter cleanly
    await user.click(screen.getByRole('button', { name: 'Open: 1' }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/tickets/my/paged',
        expect.objectContaining({
          params: expect.objectContaining({ status: 'OPEN', page: 0 }),
        })
      )
    })

    // Combined filters + date range + numeric #ID search
    await user.selectOptions(screen.getByLabelText('Filter by priority'), 'URGENT')
    await user.selectOptions(screen.getByLabelText('Filter by category'), '2')
    await user.selectOptions(screen.getByLabelText('Filter by date range'), '7D')
    const searchBox = screen.getByLabelText('Search tickets by ID or subject')
    await user.type(searchBox, '#105')

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/tickets/105')
      expect(screen.getByText('#105')).toBeInTheDocument()
    })

    // Clear search button resets search, then test No matching tickets found
    await user.click(screen.getByRole('button', { name: 'Clear search' }))
    await user.type(searchBox, 'nomatch')
    expect(await screen.findByText('No matching tickets found')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Clear Filters' })[0])

    // Column sorting & page size selector
    await user.click(screen.getByRole('button', { name: /ticket id/i }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/tickets/my/paged',
        expect.objectContaining({
          params: expect.objectContaining({ sortBy: 'ticketId', page: 0 }),
        })
      )
    })

    await user.selectOptions(screen.getByLabelText('Rows per page'), '5')
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/tickets/my/paged',
        expect.objectContaining({
          params: expect.objectContaining({ size: 5, page: 0 }),
        })
      )
    })

    await user.click(screen.getByRole('button', { name: /next/i }))
    expect(await screen.findByText('#106')).toBeInTheDocument()

    // Invalid URL ticket ID guard prevents bogus /api/tickets/invalid calls
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/tickets/not-a-number']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )
    expect(screen.getByText('Invalid ticket ID')).toBeInTheDocument()
  })

  it('shows No tickets yet empty state on My Tickets when customer has zero tickets', async () => {
    const user = userEvent.setup()
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/103') {
        return Promise.resolve({
          data: {
            ticketId: 103,
            customerId: 5,
            customerName: 'Alice',
            subject: 'Double charge',
            description: 'Charged twice today',
            categoryId: 1,
            categoryName: 'Billing',
            priority: 'CRITICAL',
            status: 'OPEN',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        })
      }
      if (url === '/comments/ticket/103') {
        return Promise.resolve({ data: [] })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      return Promise.resolve({ data: [] })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/tickets']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('No tickets yet')).toBeInTheDocument()
    expect(screen.getByText("You haven't submitted any support requests.")).toBeInTheDocument()

    // Create Ticket button in header/empty state switches to Create Ticket view cleanly
    await user.click(screen.getAllByRole('button', { name: 'Create Ticket' })[0])
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()
  })

  it('supports Phase 3 Ticket Details direct route, overview, public conversation, internal filter, reply validation/submit, close, reopen, and feedback', async () => {
    const user = userEvent.setup()
    const nowIso = new Date().toISOString()

    let currentTicket = {
      ticketId: 204,
      customerId: 5,
      customerName: 'Alice',
      categoryId: 1,
      categoryName: 'Technical Support',
      assignedAgentName: 'Maya Lin',
      subject: 'VPN Gateway Drop Issue',
      description: 'Connection drops every 15 minutes over corporate Wi-Fi.',
      priority: 'HIGH',
      status: 'RESOLVED',
      feedbackRating: null,
      feedbackComment: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      resolvedAt: nowIso,
      closedAt: null,
    }

    let currentComments = [
      {
        commentId: 1,
        ticketId: 204,
        userId: 9,
        authorName: 'Maya Lin',
        authorRole: 'AGENT',
        comment: 'Secret internal handoff must never appear',
        commentType: 'INTERNAL',
        createdAt: nowIso,
      },
      {
        commentId: 2,
        ticketId: 204,
        userId: 9,
        authorName: 'Maya Lin',
        authorRole: 'AGENT',
        comment: 'We reset your VPN certificate. Please retry now.',
        commentType: 'PUBLIC',
        createdAt: nowIso,
      },
    ]

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 1, openTickets: 0, inProgressTickets: 0, resolvedTickets: 1, closedTickets: 0 },
        })
      }
      if (url === '/tickets/103') {
        return Promise.resolve({
          data: {
            ticketId: 103,
            customerId: 5,
            customerName: 'Alice',
            subject: 'Double charge',
            description: 'Charged twice today',
            categoryId: 1,
            categoryName: 'Billing',
            priority: 'CRITICAL',
            status: 'OPEN',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        })
      }
      if (url === '/comments/ticket/103') {
        return Promise.resolve({ data: [] })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [currentTicket], page: 0, size: 10, totalPages: 1, totalElements: 1 },
        })
      }
      if (url === '/tickets/204') {
        return Promise.resolve({ data: currentTicket })
      }
      if (url === '/comments/ticket/204') {
        return Promise.resolve({ data: currentComments })
      }
      return Promise.resolve({ data: [] })
    })

    api.post.mockImplementation((url, body) => {
      if (url === '/comments') {
        const added = {
          commentId: 3,
          ticketId: 204,
          userId: 5,
          authorName: 'Alice',
          authorRole: 'CUSTOMER',
          comment: body.comment,
          commentType: 'PUBLIC',
          createdAt: nowIso,
        }
        currentComments = [...currentComments, added]
        return Promise.resolve({ data: added })
      }
      if (url === '/tickets/204/feedback') {
        currentTicket = {
          ...currentTicket,
          feedbackRating: body.rating,
          feedbackComment: body.comment || 'Rated 5/5',
        }
        return Promise.resolve({ data: currentTicket })
      }
      if (url === '/tickets/204/close') {
        currentTicket = { ...currentTicket, status: 'CLOSED', closedAt: nowIso }
        return Promise.resolve({ data: currentTicket })
      }
      if (url === '/tickets/204/reopen') {
        currentTicket = { ...currentTicket, status: 'OPEN', resolvedAt: null, closedAt: null }
        return Promise.resolve({ data: currentTicket })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/tickets/204']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(screen.getByText(/loading ticket details/i)).toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'VPN Gateway Drop Issue' })
    ).toBeInTheDocument()
    expect(screen.getByText('Ticket Details')).toBeInTheDocument()
    expect(screen.getByText('Connection drops every 15 minutes over corporate Wi-Fi.')).toBeInTheDocument()
    expect(screen.getByText('No attachments on this ticket.')).toBeInTheDocument()

    // Public reply visible, defensive INTERNAL exclusion holds
    expect(
      screen.getByText('We reset your VPN certificate. Please retry now.')
    ).toBeInTheDocument()
    expect(screen.queryByText(/Secret internal handoff must never appear/i)).not.toBeInTheDocument()

    // Reply validation blocks empty submit
    await user.click(screen.getByRole('button', { name: 'Send Reply' }))
    expect(screen.getByText('Please enter a message before sending.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalledWith('/comments', expect.anything())

    // Valid reply submits & refreshes conversation
    await user.type(screen.getByLabelText('Reply to Ticket'), 'Confirmed VPN works cleanly now.')
    await user.click(screen.getByRole('button', { name: 'Send Reply' }))
    expect(await screen.findByText('Confirmed VPN works cleanly now.')).toBeInTheDocument()

    // Feedback submission updates summary cleanly & prevents duplicate form
    await user.click(screen.getByRole('button', { name: '5 stars' }))
    await user.type(screen.getByLabelText('Optional feedback comment'), 'Fast resolution!')
    await user.click(screen.getByRole('button', { name: 'Submit Feedback' }))
    expect(await screen.findByText(/Customer Rating:/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit Feedback' })).not.toBeInTheDocument()

    // Close ticket confirmation -> Reopen ticket -> Back to My Tickets
    await user.click(screen.getByRole('button', { name: 'Close Ticket' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close Ticket' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/tickets/204/close')
    })

    await user.click(screen.getByRole('button', { name: 'Reopen Ticket' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/tickets/204/reopen')
    })

    await user.click(screen.getByRole('button', { name: 'Back to My Tickets' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'My Tickets' })).toBeInTheDocument()
  })

  it('handles Phase 3 Ticket Details 404, 403 ownership denial, empty conversation, and 503 Retry states', async () => {
    const user = userEvent.setup()

    // 1. Not found (404)
    api.get.mockImplementation((url) => {
      if (url === '/tickets/999') {
        return Promise.reject({ response: { status: 404, data: { message: 'Ticket not found' } } })
      }
      return Promise.resolve({ data: [] })
    })

    const { unmount } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/tickets/999']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Ticket not found')).toBeInTheDocument()
    unmount()

    // 2. Forbidden cross-customer access (403)
    api.get.mockImplementation((url) => {
      if (url === '/tickets/1') {
        return Promise.reject({
          response: { status: 403, data: { message: 'You do not have permission to access this ticket' } },
        })
      }
      return Promise.resolve({ data: [] })
    })

    const view403 = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/tickets/1']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Access denied')).toBeInTheDocument()
    view403.unmount()

    // 3. API 503 failure -> Retry -> Empty conversation & Unassigned agent
    let shouldFail = true
    const nowIso = new Date().toISOString()
    api.get.mockImplementation((url) => {
      if (url === '/tickets/205') {
        if (shouldFail) {
          shouldFail = false
          return Promise.reject({ response: { status: 503, data: { message: 'Temporary error' } } })
        }
        return Promise.resolve({
          data: {
            ticketId: 205,
            subject: 'Unassigned Empty Ticket',
            description: 'Initial message only',
            categoryName: 'General',
            priority: 'LOW',
            status: 'OPEN',
            assignedAgentName: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        })
      }
      if (url === '/comments/ticket/205') {
        return Promise.resolve({ data: [] })
      }
      return Promise.resolve({ data: [] })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/tickets/205']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('Unable to load ticket details')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Unassigned Empty Ticket' })
    ).toBeInTheDocument()
    expect(screen.getByText('No replies yet')).toBeInTheDocument()
    expect(screen.getAllByText(/Unassigned/).length).toBeGreaterThanOrEqual(1)
  })

  it('supports Phase 4 Create Ticket validation, priority levels, duplicate submit prevention, ticket navigation, and Cancel navigation', async () => {
    const user = userEvent.setup()
    const nowIso = new Date().toISOString()

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 1, openTickets: 1, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/categories') {
        return Promise.resolve({
          data: [
            { categoryId: 1, categoryName: 'Billing & Payments' },
            { categoryId: 2, categoryName: 'Technical Support' },
          ],
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      if (url === '/tickets/309') {
        return Promise.resolve({
          data: {
            ticketId: 309,
            customerId: 5,
            customerName: 'Alice',
            categoryId: 2,
            categoryName: 'Technical Support',
            subject: 'VPN MFA token sync error',
            description: 'Authenticator code rejected after password change.',
            priority: 'URGENT',
            status: 'OPEN',
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        })
      }
      if (url === '/comments/ticket/309') {
        return Promise.resolve({ data: [] })
      }
      return Promise.resolve({ data: [] })
    })

    // First verify Cancel when form is pristine returns cleanly to My Tickets
    const cancelRender = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/create']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()
    const breadcrumbNav = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumbNav).getByText('Customer Portal')).toBeInTheDocument()
    expect(within(breadcrumbNav).getByText('Create Ticket')).toBeInTheDocument()
    expect(
      screen.getByText('Tell us what you need help with, and our support team will assist you.')
    ).toBeInTheDocument()
    expect(screen.getByText('File uploads are not supported yet.')).toBeInTheDocument()

    // Supported priority values exist in select
    const prioritySelect = screen.getByRole('combobox', { name: /^priority/i })
    expect(within(prioritySelect).getAllByRole('option').map((o) => o.value)).toEqual([
      'LOW',
      'MEDIUM',
      'HIGH',
      'CRITICAL',
      'URGENT',
    ])

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'My Tickets' })).toBeInTheDocument()
    cancelRender.unmount()

    // Second render at /customer/create to verify validation, duplicate prevention, and redirect
    let resolveSubmit
    const submitPromise = new Promise((resolve) => {
      resolveSubmit = resolve
    })
    api.post.mockImplementationOnce(() => submitPromise)

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/create']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()

    // Wait for categories to populate
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Technical Support' })).toBeInTheDocument()
    })

    // Empty submit triggers required field errors without calling API
    await user.click(screen.getByRole('button', { name: 'Submit Ticket' }))
    expect(screen.getByText('Subject is required.')).toBeInTheDocument()
    expect(screen.getByText('Please select a category.')).toBeInTheDocument()
    expect(screen.getByText('Description is required.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    // Too-short inputs after trimming trigger min-length validation
    const subjectInput = screen.getByLabelText(/subject/i)
    const descInput = screen.getByLabelText(/description/i)
    await user.type(subjectInput, '  hi  ')
    await user.type(descInput, '  ab  ')
    await user.click(screen.getByRole('button', { name: 'Submit Ticket' }))
    expect(screen.getByText('Subject must be at least 3 characters.')).toBeInTheDocument()
    expect(screen.getByText('Description must be at least 5 characters.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    // Fill valid values and test duplicate submit prevention while request is in flight
    await user.clear(subjectInput)
    await user.type(subjectInput, '  VPN MFA token sync error  ')
    await user.selectOptions(screen.getByLabelText(/category/i), '2')
    await user.selectOptions(screen.getByRole('combobox', { name: /^priority/i }), 'URGENT')
    await user.clear(descInput)
    await user.type(descInput, '  Authenticator code rejected after password change.  ')

    const submitBtn = screen.getByRole('button', { name: 'Submit Ticket' })
    await user.click(submitBtn)

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(1)
    })
    expect(api.post).toHaveBeenCalledWith('/tickets', {
      subject: 'VPN MFA token sync error',
      description: 'Authenticator code rejected after password change.',
      categoryId: 2,
      priority: 'URGENT',
    })
    // Payload must never supply arbitrary customerId
    expect(api.post.mock.calls[0][1]).not.toHaveProperty('customerId')

    const submittingBtn = screen.getByRole('button', { name: /submitting/i })
    expect(submittingBtn).toBeDisabled()
    await user.click(submittingBtn)
    expect(api.post).toHaveBeenCalledTimes(1)

    resolveSubmit({
      data: {
        ticketId: 309,
        subject: 'VPN MFA token sync error',
        status: 'OPEN',
        priority: 'URGENT',
      },
    })

    // Automatically navigates to Ticket Details page for ticket #309
    expect(
      await screen.findByRole('heading', { level: 1, name: 'VPN MFA token sync error' })
    ).toBeInTheDocument()
    expect(screen.getAllByText('#309').length).toBeGreaterThanOrEqual(1)
  })

  it('handles Phase 4 Create Ticket category API loading, category failure retry, and failed submission preserving draft values', async () => {
    const user = userEvent.setup()

    let categoryAttempts = 0
    let resolveDelayedCategories
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      if (url === '/categories') {
        categoryAttempts += 1
        if (categoryAttempts === 1) {
          return new Promise((resolve, reject) => {
            resolveDelayedCategories = { resolve, reject }
          })
        }
        return Promise.resolve({
          data: [{ categoryId: 7, categoryName: 'Account Security' }],
        })
      }
      return Promise.resolve({ data: [] })
    })

    api.post.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          message: 'Validation failed',
          fieldErrors: {
            subject: 'Subject already matches an open duplicate alert.',
          },
        },
      },
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/create']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()

    // While /categories is pending, category dropdown shows loading state
    const categorySelect = screen.getByLabelText(/category/i)
    expect(categorySelect).toBeDisabled()
    expect(screen.getByText('Loading available support categories...')).toBeInTheDocument()

    // Reject first /categories request -> inline error + Retry Categories button
    resolveDelayedCategories.reject({
      response: { status: 503, data: { message: 'Category service temporarily down' } },
    })

    expect(await screen.findByText('Category service temporarily down')).toBeInTheDocument()
    const retryBtn = screen.getByRole('button', { name: 'Retry Categories' })
    await user.click(retryBtn)

    // Recovery populates categories
    expect(await screen.findByRole('option', { name: 'Account Security' })).toBeInTheDocument()

    // Enter draft values & trigger submission error -> draft values MUST remain preserved
    const subjectInput = screen.getByLabelText(/subject/i)
    const descInput = screen.getByLabelText(/description/i)
    await user.type(subjectInput, 'Suspicious sign-in alert')
    await user.selectOptions(categorySelect, '7')
    await user.selectOptions(screen.getByRole('combobox', { name: /^priority/i }), 'HIGH')
    await user.type(descInput, 'Saw an unrecognized sign-in from another region.')

    await user.click(screen.getByRole('button', { name: 'Submit Ticket' }))

    expect(
      await screen.findByText('Subject already matches an open duplicate alert.')
    ).toBeInTheDocument()
    expect(subjectInput).toHaveValue('Suspicious sign-in alert')
    expect(descInput).toHaveValue('Saw an unrecognized sign-in from another region.')
    expect(categorySelect).toHaveValue('7')
    expect(screen.getByRole('combobox', { name: /^priority/i })).toHaveValue('HIGH')

    // Dirty cancel prompts confirmation dialog before discarding input
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    const discardDialog = screen.getByRole('dialog')
    expect(discardDialog).toBeInTheDocument()
    expect(screen.getByText('Discard Ticket Draft?')).toBeInTheDocument()
    await user.click(within(discardDialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(subjectInput).toHaveValue('Suspicious sign-in alert')
  })

  it('supports Phase 5 Knowledge Base browse, dynamic categories, combined search/category filtering, pagination, empty states, and Create Ticket navigation', async () => {
    const user = userEvent.setup()
    const nowIso = new Date().toISOString()

    const billingGuide = {
      articleId: 401,
      title: 'How to Download Monthly Invoices',
      content: 'Open Billing Settings and export PDF invoices for any month.',
      categoryId: 1,
      categoryName: 'Billing & Payments',
      tags: 'invoice, pdf',
      published: true,
      authorName: 'Support Editor',
      updatedAt: nowIso,
    }
    const vpnGuide = {
      articleId: 402,
      title: 'Resetting Corporate VPN Certificates',
      content: 'Use the device portal to renew expired certificates.',
      categoryId: 2,
      categoryName: 'Technical Support',
      tags: 'vpn, security',
      published: true,
      authorName: 'Support Editor',
      updatedAt: nowIso,
    }

    let kbLoadShouldFail = true
    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      if (url === '/categories') {
        return Promise.resolve({
          data: [
            { categoryId: 1, categoryName: 'Billing & Payments' },
            { categoryId: 2, categoryName: 'Technical Support' },
          ],
        })
      }
      if (url === '/kb') {
        if (kbLoadShouldFail) {
          kbLoadShouldFail = false
          return Promise.reject({ response: { status: 503, data: { message: 'KB search outage' } } })
        }
        const p = config?.params || {}
        if (p.query === 'nomatch') {
          return Promise.resolve({
            data: { content: [], page: 0, size: 8, totalPages: 0, totalElements: 0 },
          })
        }
        if (p.categoryId === 1 && p.query === 'invoice') {
          return Promise.resolve({
            data: { content: [billingGuide], page: 0, size: 8, totalPages: 1, totalElements: 1 },
          })
        }
        if (p.categoryId === 2) {
          return Promise.resolve({
            data: { content: [vpnGuide], page: 0, size: 8, totalPages: 1, totalElements: 1 },
          })
        }
        if (p.page === 1) {
          return Promise.resolve({
            data: { content: [vpnGuide], page: 1, size: 8, totalPages: 2, totalElements: 9 },
          })
        }
        return Promise.resolve({
          data: { content: [billingGuide, vpnGuide], page: 0, size: 8, totalPages: 2, totalElements: 9 },
        })
      }
      return Promise.resolve({ data: [] })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/kb']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(screen.getByText('Loading knowledge base articles...')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Knowledge Base' })).toBeInTheDocument()

    // Breadcrumb & Callout rendered properly without fabricated Featured/Popular claims
    const breadcrumbNav = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumbNav).getByText('Customer Portal')).toBeInTheDocument()
    expect(within(breadcrumbNav).getByText('Knowledge Base')).toBeInTheDocument()
    expect(screen.getByText("Couldn't find the answer?")).toBeInTheDocument()
    expect(screen.queryByText(/popular/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/featured/i)).not.toBeInTheDocument()

    // 503 failure + Retry recovers cleanly
    expect(await screen.findByText('KB search outage')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('How to Download Monthly Invoices')).toBeInTheDocument()
    expect(screen.getByText('Resetting Corporate VPN Certificates')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'All Articles' })).toBeInTheDocument()

    // Dynamic category chips render & filter cleanly
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Billing & Payments' })).toBeInTheDocument()
    })
    await user.click(screen.getByRole('button', { name: 'Technical Support' }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/kb',
        expect.objectContaining({ params: expect.objectContaining({ categoryId: 2, page: 0 }) })
      )
    })

    // Combined category + search filtering
    await user.click(screen.getByRole('button', { name: 'Billing & Payments' }))
    const kbSearchInput = screen.getByLabelText('Search knowledge base articles')
    await user.type(kbSearchInput, 'invoice')
    await user.click(screen.getByRole('button', { name: 'Search', exact: true }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/kb',
        expect.objectContaining({
          params: expect.objectContaining({ categoryId: 1, query: 'invoice', page: 0 }),
        })
      )
    })

    // No matching search results -> Clear Filters
    await user.clear(kbSearchInput)
    await user.type(kbSearchInput, 'nomatch')
    await user.click(screen.getByRole('button', { name: 'Search', exact: true }))
    expect(await screen.findByText('No matching articles found')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Clear Filters' })[0])
    expect(await screen.findByText('How to Download Monthly Invoices')).toBeInTheDocument()

    // Pagination Next button
    await user.click(screen.getByRole('button', { name: /next/i }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/kb',
        expect.objectContaining({ params: expect.objectContaining({ page: 1 }) })
      )
    })

    // Support ticket CTA navigates to Create Ticket
    await user.click(screen.getByRole('button', { name: 'Create Support Ticket' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()
  })

  it('supports Phase 5 Article Details safe rendering, XSS mitigation, related articles, invalid ID, 404, and 403 restriction', async () => {
    const user = userEvent.setup()
    const nowIso = new Date().toISOString()

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      if (url === '/categories') {
        return Promise.resolve({ data: [{ categoryId: 2, categoryName: 'Technical Support' }] })
      }
      if (url === '/kb/501') {
        return Promise.resolve({
          data: {
            articleId: 501,
            title: 'Configuring Two-Factor Authentication',
            categoryId: 2,
            categoryName: 'Technical Support',
            tags: '2fa, security',
            published: true,
            authorName: 'Security Team',
            updatedAt: nowIso,
            content: [
              '## Setup Steps',
              '1. Open Security Settings.',
              '2. Scan QR using [Security Docs](https://docs.example.com/2fa).',
              '- Backup codes should be saved.',
              '<script>window.__xssInjected = true</script>',
              '[BadLink](javascript:alert(1))',
            ].join('\n'),
          },
        })
      }
      if (url === '/kb/suggest') {
        return Promise.resolve({
          data: [
            { articleId: 501, title: 'Configuring Two-Factor Authentication', published: true },
            {
              articleId: 502,
              title: 'Recovering Lost Backup Codes',
              categoryName: 'Technical Support',
              published: true,
            },
          ],
        })
      }
      if (url === '/kb/999') {
        return Promise.reject({ response: { status: 404, data: { message: 'Knowledge article not found' } } })
      }
      if (url === '/kb/777') {
        return Promise.reject({
          response: { status: 403, data: { message: 'This knowledge base article is not published' } },
        })
      }
      if (url === '/kb') {
        return Promise.resolve({ data: { content: [], page: 0, size: 8, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    // 1. Direct article render with XSS & markdown safety + related articles + honest feedback note
    const view501 = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/kb/501']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Configuring Two-Factor Authentication' })
    ).toBeInTheDocument()
    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumb).getByText('Knowledge Base')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Configuring Two-Factor Authentication')).toBeInTheDocument()

    // Safe rendering: heading, ordered list, bullet list, safe https link, no script tag or javascript: URL
    expect(screen.getByRole('heading', { level: 3, name: 'Setup Steps' })).toBeInTheDocument()
    const docsLink = screen.getByRole('link', { name: 'Security Docs' })
    expect(docsLink).toHaveAttribute('href', 'https://docs.example.com/2fa')
    expect(docsLink).toHaveAttribute('rel', 'noopener noreferrer')
    expect(view501.container.querySelectorAll('script').length).toBe(0)
    expect(view501.container.querySelectorAll('a[href^="javascript:"]').length).toBe(0)

    // Related article renders (current #501 excluded), honest feedback note displayed
    expect(await screen.findByText('Recovering Lost Backup Codes')).toBeInTheDocument()
    expect(screen.getByText('Was this article helpful?')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Yes' })).not.toBeInTheDocument()

    // Back to Knowledge Base returns cleanly
    await user.click(screen.getByRole('button', { name: 'Back to Knowledge Base' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Knowledge Base' })).toBeInTheDocument()
    view501.unmount()

    // 2. Invalid article ID short-circuits cleanly without fetching /kb/not-an-id
    const viewInvalid = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/kb/not-an-id']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )
    expect(screen.getByText('Invalid article ID')).toBeInTheDocument()
    expect(api.get).not.toHaveBeenCalledWith('/kb/not-an-id')
    viewInvalid.unmount()

    // 3. Not found (404) & Unpublished (403)
    const view404 = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/kb/999']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Article not found')).toBeInTheDocument()
    view404.unmount()

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/kb/777']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Article unavailable')).toBeInTheDocument()
  })

  it('supports Phase 6 Notifications summary, filtering, mark as read, mark all as read, delete, clear all, and valid ticket navigation', async () => {
    const user = userEvent.setup()
    const nowIso = new Date().toISOString()

    let serverNotifs = [
      {
        notificationId: 10,
        ticketId: 505,
        eventType: 'AGENT_REPLIED',
        title: 'New reply on ticket #505',
        message: 'Maya Lin posted a public reply on "VPN Certificate Renewal".',
        read: false,
        createdAt: nowIso,
      },
      {
        notificationId: 11,
        ticketId: null,
        eventType: 'STATUS_CHANGED',
        title: 'Account alert update',
        message: 'System notification with no linked ticket.',
        read: false,
        createdAt: nowIso,
      },
      {
        notificationId: 12,
        ticketId: 505,
        eventType: 'TICKET_CREATED',
        title: 'Ticket #505 created',
        message: 'Your support request "VPN Certificate Renewal" has been submitted.',
        read: true,
        readAt: nowIso,
        createdAt: nowIso,
      },
    ]

    function buildSummary() {
      const total = serverNotifs.length
      const unread = serverNotifs.filter((n) => !n.read).length
      return { totalCount: total, unreadCount: unread, readCount: total - unread }
    }

    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 1, openTickets: 1, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      if (url === '/notifications/summary') {
        return Promise.resolve({ data: buildSummary() })
      }
      if (url === '/notifications') {
        const p = config?.params || {}
        const filtered = serverNotifs.filter((n) => {
          if (typeof p.read === 'boolean' && n.read !== p.read) return false
          if (p.eventType && n.eventType !== p.eventType) return false
          return true
        })
        return Promise.resolve({
          data: {
            content: filtered,
            page: p.page || 0,
            size: p.size || 15,
            totalPages: filtered.length > 0 ? 1 : 0,
            totalElements: filtered.length,
          },
        })
      }
      if (url === '/tickets/505') {
        return Promise.resolve({
          data: {
            ticketId: 505,
            subject: 'VPN Certificate Renewal',
            description: 'Renewing corporate certificate.',
            categoryName: 'Technical Support',
            priority: 'HIGH',
            status: 'IN_PROGRESS',
            assignedAgentName: 'Maya Lin',
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        })
      }
      if (url === '/comments/ticket/505') {
        return Promise.resolve({ data: [] })
      }
      return Promise.resolve({ data: [] })
    })

    api.patch.mockImplementation((url) => {
      if (url === '/notifications/10/read') {
        serverNotifs = serverNotifs.map((n) =>
          n.notificationId === 10 ? { ...n, read: true, readAt: nowIso } : n
        )
        return Promise.resolve({ data: serverNotifs.find((n) => n.notificationId === 10) })
      }
      if (url === '/notifications/read-all') {
        serverNotifs = serverNotifs.map((n) => ({ ...n, read: true, readAt: nowIso }))
        return Promise.resolve({ data: buildSummary() })
      }
      return Promise.resolve({ data: {} })
    })

    api.delete.mockImplementation((url) => {
      if (url === '/notifications/11') {
        serverNotifs = serverNotifs.filter((n) => n.notificationId !== 11)
        return Promise.resolve({ data: buildSummary() })
      }
      if (url === '/notifications') {
        serverNotifs = []
        return Promise.resolve({ data: buildSummary() })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/notifications']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(screen.getByText('Loading notifications...')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument()
    expect(screen.getByText('Stay updated on your support requests.')).toBeInTheDocument()

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumb).getByText('Customer Portal')).toBeInTheDocument()
    expect(within(breadcrumb).getByText('Notifications')).toBeInTheDocument()

    // Server-backed summary cards & bell badge accuracy
    expect(screen.getByRole('button', { name: 'Total Notifications: 3' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unread: 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Read: 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /open notifications \(2 unread\)/i })).toBeInTheDocument()

    // Notification #11 without ticketId must NOT show View Ticket button
    const accountItem = screen.getByText('Account alert update').closest('li')
    expect(within(accountItem).queryByRole('button', { name: 'View Ticket' })).not.toBeInTheDocument()

    // Filter by Unread & Event Type
    await user.click(screen.getByRole('button', { name: 'Unread: 2' }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/notifications',
        expect.objectContaining({ params: expect.objectContaining({ read: false }) })
      )
    })

    await user.selectOptions(screen.getByLabelText('Filter by event type'), 'AGENT_REPLIED')
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/notifications',
        expect.objectContaining({
          params: expect.objectContaining({ read: false, eventType: 'AGENT_REPLIED' }),
        })
      )
    })

    await user.click(screen.getByRole('button', { name: 'Clear Filters' }))
    expect(await screen.findByText('Account alert update')).toBeInTheDocument()

    // Per-notification Mark as Read updates summary cleanly
    const vpnReplyItem = screen.getByText('New reply on ticket #505').closest('li')
    await user.click(within(vpnReplyItem).getByRole('button', { name: 'Mark as Read' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notifications/10/read')
      expect(screen.getByRole('button', { name: 'Unread: 1' })).toBeInTheDocument()
    })

    // Mark All as Read updates unread to 0
    await user.click(screen.getByRole('button', { name: 'Mark All as Read' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notifications/read-all')
      expect(screen.getByRole('button', { name: 'Unread: 0' })).toBeInTheDocument()
    })

    // Delete single notification with confirmation
    await user.click(
      screen.getByRole('button', { name: 'Delete notification: Account alert update' })
    )
    const delDialog = screen.getByRole('dialog')
    expect(screen.getByText('Delete Notification?')).toBeInTheDocument()
    await user.click(within(delDialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/notifications/11')
      expect(screen.getByRole('button', { name: 'Total Notifications: 2' })).toBeInTheDocument()
    })

    // Valid ticket notification opens /customer/tickets/505
    const ticketNotifItem = screen.getByText('New reply on ticket #505').closest('li')
    await user.click(within(ticketNotifItem).getByRole('button', { name: 'View Ticket' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'VPN Certificate Renewal' })
    ).toBeInTheDocument()
  })

  it('handles Phase 6 Notifications 503 Retry recovery, empty state, Mark-as-Read failure, Delete failure, and Clear All', async () => {
    const user = userEvent.setup()
    const nowIso = new Date().toISOString()

    let notifOutage = true
    let listItems = [
      {
        notificationId: 21,
        ticketId: 601,
        eventType: 'TICKET_RESOLVED',
        title: 'Ticket #601 resolved',
        message: 'Resolved issue.',
        read: false,
        createdAt: nowIso,
      },
    ]

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      if (url === '/notifications/summary') {
        if (notifOutage) {
          return Promise.reject({ response: { status: 503, data: { message: 'Notifications down' } } })
        }
        return Promise.resolve({
          data: {
            totalCount: listItems.length,
            unreadCount: listItems.filter((n) => !n.read).length,
            readCount: listItems.filter((n) => n.read).length,
          },
        })
      }
      if (url === '/notifications') {
        if (notifOutage) {
          return Promise.reject({ response: { status: 503, data: { message: 'Notifications down' } } })
        }
        return Promise.resolve({
          data: {
            content: listItems,
            page: 0,
            size: 15,
            totalPages: listItems.length > 0 ? 1 : 0,
            totalElements: listItems.length,
          },
        })
      }
      return Promise.resolve({ data: [] })
    })

    api.patch.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Could not mark read right now' } },
    })
    api.delete.mockImplementation((url) => {
      if (url === '/notifications/21') {
        return Promise.reject({
          response: { status: 500, data: { message: 'Could not delete notification' } },
        })
      }
      if (url === '/notifications') {
        listItems = []
        return Promise.resolve({ data: { totalCount: 0, unreadCount: 0, readCount: 0 } })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/notifications']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('Notifications down')).toBeInTheDocument()
    notifOutage = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Ticket #601 resolved')).toBeInTheDocument()

    // Mark as read failure preserves unread item cleanly with alert
    await user.click(screen.getByRole('button', { name: 'Mark as Read' }))
    expect(await screen.findByText('Could not mark read right now')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark as Read' })).toBeInTheDocument()

    // Delete failure shows safe error without falsely removing notification
    await user.click(
      screen.getByRole('button', { name: 'Delete notification: Ticket #601 resolved' })
    )
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Could not delete notification')).toBeInTheDocument()
    expect(screen.getByText('Ticket #601 resolved')).toBeInTheDocument()

    // Clear All confirmation removes notifications cleanly -> empty state
    await user.click(screen.getByRole('button', { name: 'Clear All' }))
    const clearDialog = screen.getByRole('dialog')
    expect(screen.getByText('Clear All Notifications?')).toBeInTheDocument()
    await user.click(within(clearDialog).getByRole('button', { name: 'Clear All' }))

    expect(await screen.findByText('No notifications yet')).toBeInTheDocument()
  })

  it('renders Phase 7 AI Assistant with live status, real AI chat, KB suggestions, recent tickets, and clear conversation', async () => {
    const user = userEvent.setup()

    api.get.mockImplementation((url, config) => {
      if (url === '/ai/status') {
        return Promise.resolve({ data: { configured: true, model: 'gpt-4o-mini' } })
      }
      if (url === '/kb/suggest') {
        expect(config?.params?.query).toBeTruthy()
        return Promise.resolve({
          data: [
            {
              articleId: 12,
              title: 'Create Ticket Step Guide',
              categoryName: 'Tickets',
              helpfulCount: 15,
            },
          ],
        })
      }
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 1, openTickets: 1, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my' || url === '/tickets/my/paged') {
        const items = [
          {
            ticketId: 101,
            subject: 'Invoice duplicate charge',
            status: 'OPEN',
            priority: 'HIGH',
            updatedAt: '2026-12-20T05:00:00Z',
          },
        ]
        if (url === '/tickets/my/paged') {
          return Promise.resolve({
            data: { content: items, page: 0, size: 10, totalPages: 1, totalElements: 1 },
          })
        }
        return Promise.resolve({ data: items })
      }
      if (url === '/notifications/summary') {
        return Promise.resolve({ data: { totalCount: 0, unreadCount: 0, readCount: 0 } })
      }
      if (url === '/notifications') {
        return Promise.resolve({ data: { content: [], page: 0, size: 15, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    api.post.mockImplementation((url, body) => {
      if (url === '/ai/chat') {
        return Promise.resolve({
          data: { response: `Helpful guidance for: ${body.message}` },
        })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/ai-assistant']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'AI Assistant' })).toBeInTheDocument()
    expect(await screen.findByText('AI Online · gpt-4o-mini')).toBeInTheDocument()
    expect(screen.getByText(/current session only/i)).toBeInTheDocument()
    expect(screen.getByText('Invoice duplicate charge')).toBeInTheDocument()
    expect(screen.getByText('Suggested Questions (6 of 30)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /How do I create a new support ticket\?/i }))

    expect(
      await screen.findByText('Helpful guidance for: How do I create a new support ticket?')
    ).toBeInTheDocument()
    expect(await screen.findByText('Create Ticket Step Guide')).toBeInTheDocument()
    expect(api.post).toHaveBeenCalledWith(
      '/ai/chat',
      { message: 'How do I create a new support ticket?' },
      { timeout: 20000 }
    )

    await user.click(screen.getByRole('button', { name: 'Clear Conversation' }))
    expect(screen.getByText(/How can ResolveDesk AI assist you today\?/i)).toBeInTheDocument()
  })

  it('validates AI Assistant input, prevents duplicate sends, switches to Fallback Mode on 503 with Retry AI, and flags deterministic fallback triage', async () => {
    const user = userEvent.setup()

    api.get.mockImplementation((url) => {
      if (url === '/ai/status') {
        return Promise.resolve({ data: { configured: true, model: 'gpt-4o-mini' } })
      }
      if (url === '/kb/suggest') {
        return Promise.resolve({ data: [] })
      }
      if (url === '/dashboard/statistics') {
        return Promise.resolve({
          data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
        })
      }
      if (url === '/tickets/my/paged') {
        return Promise.resolve({ data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 } })
      }
      if (url === '/notifications/summary') {
        return Promise.resolve({ data: { totalCount: 0, unreadCount: 0, readCount: 0 } })
      }
      if (url === '/notifications') {
        return Promise.resolve({ data: { content: [], page: 0, size: 15, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    let rejectDeferredChat
    api.post.mockImplementationOnce((url) => {
      if (url === '/ai/chat') {
        return new Promise((_resolve, reject) => {
          rejectDeferredChat = reject
        })
      }
      return Promise.resolve({ data: {} })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/ai-assistant']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('AI Online · gpt-4o-mini')).toBeInTheDocument()

    // Empty message validation
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Please enter a support question before sending.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    // Too long (> 4000 chars) validation
    const input = screen.getByLabelText('Ask a support question')
    const oversized = 'A'.repeat(4005)
    fireEvent.change(input, { target: { value: oversized } })
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Message must be 4,000 characters or fewer.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    // Valid custom send + duplicate submission lock while request is in flight
    fireEvent.change(input, { target: { value: 'Custom diagnostic code XYZ-987 anomaly' } })
    const sendBtn = screen.getByRole('button', { name: 'Send' })
    await user.click(sendBtn)

    expect(await screen.findByText('Generating AI response...')).toBeInTheDocument()
    const busyBtn = screen.getByRole('button', { name: 'Sending...' })
    expect(busyBtn).toBeDisabled()
    expect(api.post).toHaveBeenCalledTimes(1)

    // 503 unavailability activates Mode B fallback + Retry AI -> recovery
    rejectDeferredChat({
      response: {
        status: 503,
        data: { message: 'AI assistant is temporarily unavailable. Please try again later.' },
      },
    })

    expect(
      await screen.findByText(
        'AI Assistant is temporarily unavailable. You can still use our predefined help questions and answers.'
      )
    ).toBeInTheDocument()
    expect(screen.getByText('Offline Predefined Help Mode (AI Unavailable)')).toBeInTheDocument()
    expect(screen.getByText('All Help Questions (30)')).toBeInTheDocument()

    // Retry AI failure remains in fallback cleanly
    api.post.mockRejectedValueOnce({ response: { status: 429, data: { message: 'Quota exceeded' } } })
    const retryButtons = screen.getAllByRole('button', { name: 'Retry AI' })
    await user.click(retryButtons[0])
    expect(await screen.findByText(/quota limit reached/i)).toBeInTheDocument()
    expect(screen.getByText('Offline Predefined Help Mode (AI Unavailable)')).toBeInTheDocument()

    // Retry AI success returns to real AI mode and recovers the failed prompt cleanly
    api.post.mockResolvedValueOnce({ data: { response: 'Recovered reply after retry!' } })
    const retryButtonsAgain = screen.getAllByRole('button', { name: 'Retry AI' })
    await user.click(retryButtonsAgain[0])
    expect(await screen.findByText('Recovered reply after retry!')).toBeInTheDocument()
    expect(screen.getByText('AI Online · gpt-4o-mini')).toBeInTheDocument()
    expect(screen.getAllByText('Custom diagnostic code XYZ-987 anomaly')).toHaveLength(1)

    // Ticket Draft Triage deterministic fallback labeling
    api.post.mockResolvedValueOnce({
      data: {
        predictedCategoryName: 'Billing',
        predictedPriority: 'HIGH',
        issueSummary: 'Pending card authorization issue',
        aiGenerated: false,
        fallbackUsed: true,
      },
    })
    fireEvent.change(screen.getByLabelText('Draft subject'), {
      target: { value: 'Pending payment card issue' },
    })
    fireEvent.change(screen.getByLabelText('Draft details'), {
      target: { value: 'Card charge shows pending twice after checkout retry.' },
    })
    await user.click(screen.getByRole('button', { name: 'Analyze Draft' }))

    expect(await screen.findByText('Deterministic Fallback Used')).toBeInTheDocument()
    expect(screen.getByText(/keyword fallback rules rather than OpenAI/i)).toBeInTheDocument()
  })
})
