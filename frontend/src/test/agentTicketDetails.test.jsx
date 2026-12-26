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

const nowIso = '2026-12-21T10:00:00'

function makeWorkspace(overrides = {}) {
  return {
    ticket: {
      ticketId: 204,
      customerId: 11,
      customerName: 'Priya Sharma',
      customerEmail: 'priya@example.test',
      categoryId: 1,
      categoryName: 'Technical',
      assignedAgentId: 2,
      assignedAgentName: 'Maya Lin',
      subject: 'VPN authentication loop on macOS',
      description: 'SSO MFA prompt repeats indefinitely after OS upgrade.',
      priority: 'URGENT',
      status: 'OPEN',
      sentiment: 'NEGATIVE',
      predictedCategoryName: 'Technical',
      predictedPriority: 'HIGH',
      suggestedDepartment: 'Network Ops',
      aiKeywords: 'vpn, macos, mfa',
      createdAt: '2026-12-19T09:00:00',
      updatedAt: '2026-12-21T09:30:00',
      ...overrides,
    },
    customer: {
      userId: 11,
      name: 'Priya Sharma',
      email: 'priya@example.test',
      phone: '+1-555-0142',
      active: true,
      createdAt: '2026-09-12T08:00:00',
    },
    customerTicketHistory: [
      {
        ticketId: 190,
        subject: 'MFA recovery code request',
        status: 'RESOLVED',
        priority: 'LOW',
        updatedAt: '2026-12-10T11:00:00',
      },
    ],
    assignmentHistory: [
      {
        assignmentId: 50,
        agentName: 'Maya Lin',
        assignedByName: 'Elena Vance',
        assignmentStatus: 'ASSIGNED',
        assignedAt: '2026-12-19T09:15:00',
      },
    ],
  }
}

const SAMPLE_COMMENTS = [
  {
    commentId: 2,
    ticketId: 204,
    userId: 2,
    authorName: 'Maya Lin',
    authorRole: 'AGENT',
    comment: 'Checked IdP logs — token audience mismatch confirmed.',
    commentType: 'INTERNAL',
    createdAt: '2026-12-20T10:00:00',
  },
  {
    commentId: 1,
    ticketId: 204,
    userId: 11,
    authorName: 'Priya Sharma',
    authorRole: 'CUSTOMER',
    comment: 'It happens on both Wi-Fi and mobile hotspot.',
    commentType: 'PUBLIC',
    createdAt: '2026-12-19T12:00:00',
  },
  {
    commentId: 3,
    ticketId: 204,
    userId: 2,
    authorName: 'Maya Lin',
    authorRole: 'AGENT',
    comment: 'Thanks Priya, I am reviewing your authentication logs now.',
    commentType: 'PUBLIC',
    createdAt: '2026-12-20T12:00:00',
  },
]

function renderWorkspace(path = '/agent/tickets/204') {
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

describe('Agent Portal Phase 3 – Ticket Details & Conversation Workspace', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })

    api.get.mockImplementation((url) => {
      if (url === '/dashboard/agent') {
        return Promise.resolve({
          data: {
            kpi: { assignedTickets: 1, openTickets: 1, inProgressTickets: 0, resolvedTickets: 0, closedTickets: 0 },
            recentTickets: [],
            attentionTickets: [],
            statusDistribution: [],
            weeklyTrend: [],
            recentActivity: [],
            generatedAt: nowIso,
          },
        })
      }
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 1, openTickets: 1, inProgressTickets: 0, resolvedTickets: 0 } })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve({ data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true } })
      if (url === '/categories') return Promise.resolve({ data: [] })
      if (url === '/users/agents') return Promise.resolve({ data: [] })
      if (url === '/notifications') return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/tickets/agent/204/workspace') return Promise.resolve({ data: makeWorkspace() })
      if (url === '/comments/ticket/204') return Promise.resolve({ data: SAMPLE_COMMENTS })
      if (url === '/tickets/agent/190/workspace') return Promise.resolve({ data: makeWorkspace({ ticketId: 190, subject: 'MFA recovery code request', status: 'RESOLVED' }) })
      if (url === '/comments/ticket/190') return Promise.resolve({ data: [] })
      return Promise.resolve({ data: [] })
    })
  })

  it('renders header, breadcrumb, ticket details, customer info, assignment history, and chronological timeline with distinct internal notes', async () => {
    renderWorkspace('/agent/tickets/204')

    expect(await screen.findByRole('heading', { level: 1, name: 'VPN authentication loop on macOS' })).toBeInTheDocument()
    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i })
    expect(within(breadcrumb).getByText('Ticket #204')).toBeInTheDocument()

    // Right panel fields
    const side = screen.getByLabelText('Ticket and customer details')
    expect(within(side).getByText('Priya Sharma')).toBeInTheDocument()
    expect(within(side).getByText('Customer ID #11')).toBeInTheDocument()
    expect(within(side).getByText('priya@example.test')).toBeInTheDocument()
    expect(within(side).getByText('+1-555-0142')).toBeInTheDocument()
    expect(within(side).getByText('Active Account')).toBeInTheDocument()
    expect(within(side).getByText(/Elena Vance/i)).toBeInTheDocument()
    expect(within(side).getByText(/managed by platform administrators/i)).toBeInTheDocument()

    // Chronological order: comment #1 (Dec 19) -> #2 (Dec 20 10:00) -> #3 (Dec 20 12:00)
    const timeline = screen.getByLabelText('Conversation timeline')
    const articles = within(timeline).getAllByRole('article')
    expect(articles).toHaveLength(3)
    expect(articles[0]).toHaveTextContent('It happens on both Wi-Fi and mobile hotspot.')
    expect(articles[1]).toHaveTextContent('INTERNAL NOTE – PRIVATE')
    expect(articles[1]).toHaveTextContent('Checked IdP logs — token audience mismatch confirmed.')
    expect(articles[2]).toHaveTextContent('Thanks Priya, I am reviewing your authentication logs now.')

    // Related agent-scoped ticket navigation
    fireEvent.click(within(side).getByRole('button', { name: /#190 MFA recovery code request/i }))
    expect(await screen.findByRole('heading', { level: 1, name: 'MFA recovery code request' })).toBeInTheDocument()
  })

  it('validates and posts separate public replies and private internal notes with duplicate-submit prevention', async () => {
    let resolvePost
    api.post.mockImplementation((url) => {
      if (url === '/comments') {
        return new Promise((resolve) => {
          resolvePost = resolve
        })
      }
      return Promise.resolve({ data: {} })
    })

    renderWorkspace('/agent/tickets/204')
    expect(await screen.findByRole('heading', { level: 1, name: 'VPN authentication loop on macOS' })).toBeInTheDocument()

    // Empty public reply blocked
    fireEvent.click(screen.getByRole('button', { name: 'Send Reply' }))
    expect(await screen.findByText('Please enter a response before sending.')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    // Oversized public reply blocked
    fireEvent.change(screen.getByLabelText('Public reply'), { target: { value: 'a'.repeat(3001) } })
    fireEvent.click(screen.getByRole('button', { name: 'Send Reply' }))
    expect(await screen.findByText(/at most 3000 characters/i)).toBeInTheDocument()

    // Valid public reply + duplicate click blocked while in-flight
    fireEvent.change(screen.getByLabelText('Public reply'), { target: { value: 'Please clear your browser cache and retry.' } })
    const sendBtn = screen.getByRole('button', { name: 'Send Reply' })
    fireEvent.click(sendBtn)
    fireEvent.click(sendBtn)
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith('/comments', {
      ticketId: 204,
      comment: 'Please clear your browser cache and retry.',
      commentType: 'PUBLIC',
    })
    resolvePost({ data: { commentId: 10 } })
    expect(await screen.findByText('Public reply sent to the customer.')).toBeInTheDocument()

    // Private internal note uses INTERNAL commentType
    api.post.mockResolvedValueOnce({ data: { commentId: 11 } })
    fireEvent.click(screen.getByRole('button', { name: 'Add Note' }))
    expect(await screen.findByText('Please enter a note before adding it.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Internal note'), { target: { value: 'Escalating token issue to IAM team.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add Note' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/comments', {
        ticketId: 204,
        comment: 'Escalating token issue to IAM team.',
        commentType: 'INTERNAL',
      })
    })
    expect(await screen.findByText('Private internal note added.')).toBeInTheDocument()
  })

  it('confirms status and priority updates, restricts CLOSED transitions, and supports AI draft insertion and honest fallback', async () => {
    api.put.mockResolvedValue({ data: {} })
    renderWorkspace('/agent/tickets/204')
    expect(await screen.findByRole('heading', { level: 1, name: 'VPN authentication loop on macOS' })).toBeInTheDocument()

    // Status update confirmation dialog
    fireEvent.change(screen.getByLabelText('Update ticket status'), { target: { value: 'RESOLVED' } })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Status' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/tickets/204/status', null, { params: { status: 'RESOLVED' } })
    })

    // Priority update confirmation dialog
    fireEvent.change(screen.getByLabelText('Update ticket priority'), { target: { value: 'CRITICAL' } })
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Priority' }))
    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/tickets/204/priority', null, { params: { priority: 'CRITICAL' } })
    })

    // AI Response Assistant - real AI response edited and inserted WITHOUT auto-send
    api.post.mockResolvedValueOnce({
      data: {
        ticketId: 204,
        suggestedReply: 'Please reset your MFA session and reconnect.',
        troubleshootingSteps: ['Verify system clock'],
        relevantArticles: [{ articleId: 7, title: 'macOS VPN MFA Reset' }],
        aiGenerated: true,
        fallbackUsed: false,
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate AI Response' }))
    const aiTextarea = await screen.findByLabelText('Editable AI suggested response')
    expect(aiTextarea).toHaveValue('Please reset your MFA session and reconnect.')
    expect(screen.getByText('macOS VPN MFA Reset')).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalledWith('/comments', expect.anything())

    fireEvent.change(aiTextarea, { target: { value: 'Edited AI draft ready to review.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Insert into Public Reply' }))
    expect(screen.getByLabelText('Public reply')).toHaveValue('Edited AI draft ready to review.')

    // AI unavailable fallback shows honest warning and does NOT render editable fake AI draft
    api.post.mockResolvedValueOnce({
      data: {
        ticketId: 204,
        suggestedReply: 'Generic template',
        troubleshootingSteps: [],
        relevantArticles: [],
        aiGenerated: false,
        fallbackUsed: true,
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Generate AI Response' }))
    expect(await screen.findByText(/AI response generation is temporarily unavailable/i)).toBeInTheDocument()
    expect(screen.queryByLabelText('Editable AI suggested response')).not.toBeInTheDocument()

    // AI 503 failure keeps manual reply usable
    api.post.mockRejectedValueOnce({ response: { status: 503, data: { message: 'Service down' } } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate AI Response' }))
    expect(await screen.findByText(/temporarily unavailable or rate-limited/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Public reply')).toBeEnabled()
  })

  it('handles CLOSED status options, invalid IDs, empty conversation, error retry, and back navigation', async () => {
    const { unmount } = renderWorkspace('/agent/tickets/not-a-number')
    expect(await screen.findByText(/Invalid ticket ID/i)).toBeInTheDocument()
    unmount()

    api.get.mockImplementation((url) => {
      if (url === '/tickets/agent/204/workspace') return Promise.reject({ response: { status: 403, data: { message: 'Forbidden ticket access' } } })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })
    renderWorkspace('/agent/tickets/204')
    expect(await screen.findByText('Forbidden ticket access')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/tickets/agent/204/workspace') return Promise.resolve({ data: makeWorkspace({ status: 'CLOSED' }) })
      if (url === '/comments/ticket/204') return Promise.resolve({ data: [] })
      if (url === '/tickets/agent/my-tickets') return Promise.resolve({ data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true } })
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 0, openTickets: 0, inProgressTickets: 0, resolvedTickets: 0 } })
      return Promise.resolve({ data: { content: [], unreadCount: 0 } })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No conversation messages yet')).toBeInTheDocument()

    const statusOptions = within(screen.getByLabelText('Update ticket status')).getAllByRole('option').map((o) => o.value)
    expect(statusOptions).toEqual(['CLOSED', 'OPEN'])

    fireEvent.click(screen.getByRole('button', { name: 'Back to My Tickets' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'My Tickets' })).toBeInTheDocument()
  })
})
