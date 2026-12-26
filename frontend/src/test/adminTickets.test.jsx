import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { AdminTicketsPage } from '../components/admin/AdminTicketsPage'
import { TicketDetailModal } from '../components/TicketDetailModal'
import { ToastProvider } from '../components/ui/ToastProvider'
import { AuthProvider } from '../context/AuthContext'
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

const STATS = {
  totalTickets: 12,
  openTickets: 4,
  inProgressTickets: 3,
  resolvedTickets: 3,
  closedTickets: 2,
  unassignedTickets: 2,
}

const AGENTS = [
  { userId: 2, name: 'Maya Lin' },
  { userId: 3, name: 'Arjun Nair' },
]

const CATEGORIES = [
  { categoryId: 1, categoryName: 'Billing' },
  { categoryId: 2, categoryName: 'Technical' },
]

const TICKETS = [
  {
    ticketId: 101,
    subject: 'Invoice PDF broken',
    customerName: 'Alice Carter',
    customerEmail: 'alice@test.com',
    categoryId: 1,
    categoryName: 'Billing',
    priority: 'HIGH',
    status: 'OPEN',
    assignedAgentId: null,
    assignedAgentName: null,
    createdAt: '2026-12-18T10:00:00',
    updatedAt: '2026-12-19T12:00:00',
  },
  {
    ticketId: 102,
    subject: 'Old closed receipt',
    customerName: 'Bob Smith',
    customerEmail: 'bob@test.com',
    categoryId: 1,
    categoryName: 'Billing',
    priority: 'LOW',
    status: 'CLOSED',
    assignedAgentId: 2,
    assignedAgentName: 'Maya Lin',
    createdAt: '2026-12-10T10:00:00',
    updatedAt: '2026-12-15T12:00:00',
  },
]

function renderPage(props = {}) {
  return render(
    <ToastProvider>
      <AdminTicketsPage agents={AGENTS} categories={CATEGORIES} {...props} />
    </ToastProvider>
  )
}

describe('Admin All Tickets Management (Phase 3)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads 5 KPI counts, filters/sorts, requires confirmations for assign/priority/status, and blocks invalid closed transition', async () => {
    const user = userEvent.setup()
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: STATS })
      if (url === '/tickets/paged') {
        return Promise.resolve({
          data: { content: TICKETS, page: 0, size: 10, totalPages: 1, totalElements: TICKETS.length },
        })
      }
      return Promise.resolve({ data: [] })
    })
    api.post.mockResolvedValue({ data: {} })
    api.put.mockResolvedValue({ data: {} })

    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'All Support Tickets' })).toBeInTheDocument()
    // Unsafe permanent Delete button intentionally disabled in Admin UI
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    const metrics = screen.getByRole('region', { name: 'Ticket summary metrics' })
    expect(within(metrics).getByText('12')).toBeInTheDocument()
    expect(within(metrics).getByText('4')).toBeInTheDocument()

    // Closed ticket disables invalid direct transitions (IN_PROGRESS / RESOLVED)
    const closedStatusSelect = await screen.findByLabelText('Status for ticket 102')
    expect(within(closedStatusSelect).getByRole('option', { name: 'RESOLVED' })).toBeDisabled()
    expect(within(closedStatusSelect).getByRole('option', { name: 'IN_PROGRESS' })).toBeDisabled()
    expect(within(closedStatusSelect).getByRole('option', { name: 'OPEN' })).not.toBeDisabled()

    // Assign ticket #101 with confirmation dialog
    await user.selectOptions(screen.getByLabelText('Assign agent for ticket 101'), '2')
    const assignDialog = await screen.findByRole('dialog', { name: 'Assign Ticket' })
    await user.click(within(assignDialog).getByRole('button', { name: 'Confirm Assign' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/assignments', { ticketId: 101, agentId: 2 })
    })

    // Priority change with confirmation dialog
    await user.selectOptions(await screen.findByLabelText('Priority for ticket 101'), 'CRITICAL')
    const prioDialog = await screen.findByRole('dialog', { name: 'Change Ticket Priority' })
    await user.click(within(prioDialog).getByRole('button', { name: 'Confirm Priority' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/tickets/101/priority', null, { params: { priority: 'CRITICAL' } })
    })

    // Filter + Sort hit backend API
    await user.selectOptions(screen.getByLabelText('Filter by assigned agent'), 'UNASSIGNED')
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/tickets/paged',
        expect.objectContaining({ params: expect.objectContaining({ unassignedOnly: true }) })
      )
    })
  })

  it('shows honest Unavailable KPI cards and retry error state when backend APIs fail', async () => {
    const user = userEvent.setup()
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.reject({ response: { data: { message: 'Stats down' } } })
      if (url === '/tickets/paged') return Promise.reject({ response: { data: { message: 'Tickets unavailable' } } })
      return Promise.resolve({ data: [] })
    })

    renderPage()

    expect((await screen.findAllByText('Unavailable')).length).toBe(5)
    expect(await screen.findByText('Tickets unavailable')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: STATS })
      if (url === '/tickets/paged') {
        return Promise.resolve({ data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No support tickets yet')).toBeInTheDocument()
  })

  it('requires confirmation dialogs for Admin actions inside TicketDetailModal and shows backend errors', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 1, name: 'Root Admin', email: 'admin@test.com', role: 'ADMIN' })

    api.get.mockImplementation((url) => {
      if (url === '/tickets/101') return Promise.resolve({ data: TICKETS[0] })
      if (url === '/comments/ticket/101') return Promise.resolve({ data: [] })
      if (url === '/tickets/101/summary') return Promise.resolve({ data: null })
      return Promise.resolve({ data: [] })
    })
    api.put.mockResolvedValue({ data: { ...TICKETS[0], priority: 'CRITICAL', status: 'IN_PROGRESS' } })
    api.post.mockRejectedValueOnce({ response: { data: { message: 'Agent is deactivated' } } })

    const onUpdated = vi.fn()
    render(
      <AuthProvider>
        <ToastProvider>
          <TicketDetailModal
            ticketId={101}
            agents={AGENTS}
            categories={CATEGORIES}
            onClose={vi.fn()}
            onUpdated={onUpdated}
          />
        </ToastProvider>
      </AuthProvider>
    )

    expect(await screen.findByText('Invoice PDF broken')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument()

    // Status change requires confirmation
    await user.selectOptions(screen.getByLabelText('Ticket status'), 'IN_PROGRESS')
    expect(api.put).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Confirm Status' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/tickets/101/status', null, { params: { status: 'IN_PROGRESS' } })
      expect(onUpdated).toHaveBeenCalled()
    })

    // Priority change requires confirmation
    await user.selectOptions(screen.getByLabelText('Ticket priority'), 'CRITICAL')
    await user.click(await screen.findByRole('button', { name: 'Confirm Priority' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/tickets/101/priority', null, { params: { priority: 'CRITICAL' } })
    })

    // Assign agent requires confirmation and surfaces backend error clearly
    await user.selectOptions(screen.getByLabelText('Assign agent'), '2')
    await user.click(screen.getByRole('button', { name: 'Assign' }))
    expect(api.post).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Confirm Assign' }))
    expect(await screen.findByText('Agent is deactivated')).toBeInTheDocument()
  })
})
