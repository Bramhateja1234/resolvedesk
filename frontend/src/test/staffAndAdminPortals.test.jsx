import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../components/ui/ToastProvider'
import { AdminDashboard } from '../pages/AdminDashboard'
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

describe('Agent and Admin Portals, AI Tools, and Knowledge Base', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('allows agent to open assigned ticket from Phase 1 dashboard, edit AI suggestion without auto-send, post internal note, and show fallback error', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 2, name: 'Agent One', email: 'agent@test.com', role: 'AGENT' })

    const ticket = {
      ticketId: 50,
      subject: 'Cannot access billing',
      description: 'Page shows 500 error',
      customerName: 'Alice',
      customerEmail: 'alice@test.com',
      categoryId: 1,
      categoryName: 'Billing',
      priority: 'HIGH',
      sentiment: 'NEGATIVE',
      status: 'IN_PROGRESS',
      assignedAgentId: 2,
      assignedAgentName: 'Agent One',
    }

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/agent') {
        return Promise.resolve({
          data: {
            kpi: {
              assignedTickets: 1,
              openTickets: 0,
              inProgressTickets: 1,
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
            recentTickets: [
              { ticketId: 50, subject: 'Cannot access billing', customerName: 'Alice', priority: 'HIGH', status: 'IN_PROGRESS', updatedAt: new Date().toISOString() },
            ],
            attentionTickets: [],
            statusDistribution: [
              { status: 'OPEN', count: 0 },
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
      if (url === '/notifications') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/categories') return Promise.resolve({ data: [{ categoryId: 1, categoryName: 'Billing' }] })
      if (url === '/users/agents') return Promise.resolve({ data: [{ userId: 2, name: 'Agent One' }] })
      if (url === '/tickets/50') return Promise.resolve({ data: ticket })
      if (url === '/comments/ticket/50') return Promise.resolve({ data: [] })
      if (url === '/tickets/50/summary') {
        return Promise.resolve({
          data: {
            mainProblem: 'Billing page returns HTTP 500',
            troubleshootingSteps: ['Check logs'],
            actionsTaken: ['Claimed'],
            pendingActions: ['Reply'],
            suggestedNextStep: 'Send status update',
            aiGenerated: true,
            cached: true,
          },
        })
      }
      return Promise.resolve({ data: [] })
    })

    api.post.mockImplementation((url) => {
      if (url === '/tickets/50/suggested-response') {
        return Promise.resolve({
          data: {
            suggestedReply: 'Draft AI reply',
            possibleResolution: 'Reset cache',
            relevantArticles: [{ articleId: 9, title: 'Cache Reset KB' }],
          },
        })
      }
      if (url === '/comments') return Promise.resolve({ data: { commentId: 99 } })
      return Promise.resolve({ data: {} })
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

    expect(await screen.findByText(/#50/i)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Open' }))

    expect(await screen.findByText(/Billing page returns HTTP 500/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /generate suggestion/i }))
    const editor = await screen.findByLabelText(/editable ai suggested reply/i)
    expect(editor).toHaveValue('Draft AI reply')
    expect(api.post).not.toHaveBeenCalledWith('/comments', expect.anything())

    await user.clear(editor)
    await user.type(editor, 'Edited reply by agent')
    await user.click(screen.getByRole('button', { name: /copy to reply box/i }))
    await user.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/comments', {
        ticketId: 50,
        comment: 'Edited reply by agent',
        commentType: 'PUBLIC',
      })
    })

    // Post internal note
    await user.selectOptions(screen.getByLabelText(/reply visibility/i), 'INTERNAL')
    await user.type(screen.getByPlaceholderText(/write a private staff note/i), 'Internal debug note')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/comments', {
        ticketId: 50,
        comment: 'Internal debug note',
        commentType: 'INTERNAL',
      })
    })

    // AI failure UI when regenerate fails
    api.post.mockRejectedValueOnce({ response: { data: { message: 'AI timeout fallback error' } } })
    await user.click(screen.getByRole('button', { name: /regenerate suggestion/i }))
    expect(await screen.findByText('AI timeout fallback error')).toBeInTheDocument()
  })

  it('allows admin to manage user roles/activation and publish knowledge base articles', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 1, name: 'Root Admin', email: 'admin@test.com', role: 'ADMIN' })

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalUsers: 2 } })
      if (url === '/tickets/paged') return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      if (url === '/users/paged') {
        return Promise.resolve({
          data: {
            content: [
              { userId: 1, name: 'Root Admin', email: 'admin@test.com', role: 'ADMIN', active: true },
              { userId: 7, name: 'Bob Cust', email: 'bob@test.com', role: 'CUSTOMER', active: true },
            ],
            page: 0,
            totalPages: 1,
            totalElements: 2,
          },
        })
      }
      if (url === '/users/agents') return Promise.resolve({ data: [] })
      if (url === '/categories') return Promise.resolve({ data: [{ categoryId: 1, categoryName: 'Billing' }] })
      if (url === '/dashboard/agent-workload') return Promise.resolve({ data: [] })
      if (url === '/kb') {
        return Promise.resolve({
          data: {
            content: [
              { articleId: 3, title: 'Draft Runbook', content: 'Internal steps...', published: false, tags: 'ops' },
            ],
            page: 0,
            totalPages: 1,
            totalElements: 1,
          },
        })
      }
      return Promise.resolve({ data: [] })
    })

    api.put.mockResolvedValue({ data: {} })
    api.patch.mockResolvedValue({ data: {} })

    render(
      <AuthProvider>
        <MemoryRouter>
          <AdminDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    // Admin Users tab
    await user.click(await screen.findByRole('button', { name: 'Users' }))
    expect(await screen.findByText('bob@test.com')).toBeInTheDocument()

    // Admin self-deactivate is disabled
    const deactivateButtons = screen.getAllByRole('button', { name: 'Deactivate' })
    expect(deactivateButtons[0]).toBeDisabled()

    await user.selectOptions(screen.getByLabelText('Role for bob@test.com'), 'AGENT')
    await user.click(await screen.findByRole('button', { name: 'Confirm Role Change' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/users/7/role', { role: 'AGENT' })
    })

    // Knowledge Base publish toggle
    await user.click(screen.getByRole('button', { name: 'Knowledge Base' }))
    await user.click(await screen.findByRole('button', { name: 'Publish' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/kb/3/publish', null, { params: { published: true } })
    })
  })

  it('announces the selected table or kanban view in the admin portal', async () => {
    const user = userEvent.setup()
    const emptyPage = { content: [], page: 0, totalPages: 0, totalElements: 0 }
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: {} })
      if (url.includes('/tickets/')) return Promise.resolve({ data: emptyPage })
      if (url === '/users/paged') return Promise.resolve({ data: emptyPage })
      return Promise.resolve({ data: [] })
    })

    seedAuthSession({ userId: 1, name: 'Root Admin', email: 'admin@test.com', role: 'ADMIN' })
    render(
      <AuthProvider>
        <MemoryRouter>
          <AdminDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByText('All Support Tickets')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Table' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'Kanban' }))
    expect(screen.getByRole('button', { name: 'Kanban' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Table' })).toHaveAttribute('aria-pressed', 'false')
  })
})
