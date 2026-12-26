import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { AdminAssignmentsPage } from '../components/admin/AdminAssignmentsPage'
import { ToastProvider } from '../components/ui/ToastProvider'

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

const STATS = { totalTickets: 10, unassignedTickets: 3 }
const WORKLOAD = [
  { agentId: 2, agentName: 'Maya Lin', agentEmail: 'maya@test.com', active: true, assignedCount: 4, openCount: 1, inProgressCount: 2, resolvedCount: 1, closedCount: 0 },
  { agentId: 3, agentName: 'Arjun Nair', agentEmail: 'arjun@test.com', active: true, assignedCount: 3, openCount: 0, inProgressCount: 1, resolvedCount: 2, closedCount: 0 },
  { agentId: 4, agentName: 'Old Agent', agentEmail: 'old@test.com', active: false, assignedCount: 0, openCount: 0, inProgressCount: 0, resolvedCount: 0, closedCount: 0 },
]
const UNASSIGNED = [
  { ticketId: 101, subject: 'Billing crash', customerName: 'Alice Carter', priority: 'HIGH', categoryName: 'Billing', status: 'OPEN', assignedAgentId: null, createdAt: '2026-12-20T09:00:00' },
]
const HISTORY = [
  { assignmentId: 9, ticketId: 99, ticketSubject: 'VPN reset', ticketStatus: 'IN_PROGRESS', ticketPriority: 'URGENT', categoryName: 'Technical', customerName: 'Bob', previousAgentId: 2, previousAgentName: 'Maya Lin', agentId: 3, agentName: 'Arjun Nair', assignedByName: 'Root Admin', assignedAt: '2026-12-20T09:30:00', assignmentStatus: 'ASSIGNED' },
]

function renderPage() {
  return render(
    <ToastProvider>
      <AdminAssignmentsPage categories={[{ categoryId: 1, categoryName: 'Billing' }]} />
    </ToastProvider>
  )
}

describe('Admin Assignments Management (Phase 4)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('displays KPI metrics, workload chart, excludes inactive agents from assignment dropdown, and confirms assignment with workload context', async () => {
    const user = userEvent.setup()
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: STATS })
      if (url === '/dashboard/agent-workload') return Promise.resolve({ data: WORKLOAD })
      if (url === '/tickets/paged') return Promise.resolve({ data: { content: UNASSIGNED, page: 0, size: 8, totalPages: 1, totalElements: 1 } })
      if (url === '/assignments/paged') return Promise.resolve({ data: { content: HISTORY, page: 0, size: 10, totalPages: 1, totalElements: 1 } })
      return Promise.resolve({ data: [] })
    })
    api.post.mockResolvedValue({ data: { assignmentId: 10, ticketId: 101, agentId: 2, ticketStatus: 'IN_PROGRESS' } })

    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Assignments Management' })).toBeInTheDocument()
    const metrics = screen.getByRole('region', { name: 'Assignment summary metrics' })
    expect(within(metrics).getByText('7')).toBeInTheDocument() // Total Assigned = 10 - 3
    expect(within(metrics).getByText('3')).toBeInTheDocument() // Unassigned
    expect(within(metrics).getByText('2.0')).toBeInTheDocument() // Avg load = (3 + 1) / 2 active agents

    // Assignment picker includes active agents WITH workload, and EXCLUDES inactive agents
    const picker = await screen.findAllByLabelText('Select agent for ticket 101')
    expect(within(picker[0]).getByRole('option', { name: 'Maya Lin (3 active)' })).toBeInTheDocument()
    expect(within(picker[0]).queryByRole('option', { name: /Old Agent/i })).not.toBeInTheDocument()

    // Assign triggers confirmation dialog detailing ticket, current/new agent, history & OPEN -> IN_PROGRESS
    await user.selectOptions(picker[0], '2')
    const assignBtns = screen.getAllByRole('button', { name: 'Assign' })
    await user.click(assignBtns[0])
    const dialog = await screen.findByRole('dialog', { name: 'Confirm Ticket Assignment' })
    expect(within(dialog).getByText(/Maya Lin \(3 active tickets\)/i)).toBeInTheDocument()
    expect(within(dialog).getByText(/OPEN, its status will automatically move to IN_PROGRESS/i)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Confirm Assign' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/assignments', { ticketId: 101, agentId: 2 })
    })

    // Assignment history displays derived previous agent
    expect(await screen.findAllByText(/#99 VPN reset/i)).not.toHaveLength(0)

    // Filter history hits /api/assignments/paged
    await user.selectOptions(screen.getByLabelText('History filter by assignment status'), 'REASSIGNED')
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/assignments/paged',
        expect.objectContaining({ params: expect.objectContaining({ assignmentStatus: 'REASSIGNED' }) })
      )
    })
  })

  it('shows honest Unavailable KPI and error retry states when backend APIs fail', async () => {
    api.get.mockRejectedValue({ response: { data: { message: 'Backend unreachable' } } })

    renderPage()

    expect((await screen.findAllByText('Unavailable')).length).toBe(4)
    expect((await screen.findAllByText('Backend unreachable')).length).toBeGreaterThanOrEqual(1)
  })
})
