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

function makeNotifs() {
  return [
    {
      notificationId: 10,
      ticketId: 101,
      eventType: 'TICKET_ASSIGNED',
      title: 'Ticket #101 assigned to you',
      message: 'Support ticket "VPN tunnel drops" has been assigned to your queue.',
      read: false,
      readAt: null,
      createdAt: nowIso,
    },
    {
      notificationId: 11,
      ticketId: 102,
      eventType: 'CUSTOMER_REPLIED',
      title: 'Customer replied on ticket #102',
      message: 'A customer posted a public reply on "Invoice mismatch".',
      read: false,
      readAt: null,
      createdAt: nowIso,
    },
    {
      notificationId: 12,
      ticketId: 103,
      eventType: 'TICKET_RESOLVED',
      title: 'Ticket #103 status updated',
      message: 'Ticket "SSO callback error" status changed to RESOLVED.',
      read: true,
      readAt: nowIso,
      createdAt: nowIso,
    },
  ]
}

function renderNotifications() {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/agent/notifications']}>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

describe('Agent Portal Phase 9 – Notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })
  })

  it('renders notifications, filters by read status and search, marks one and all as read, and syncs unread count', async () => {
    const store = makeNotifs()

    api.get.mockImplementation((url, cfg) => {
      if (url === '/notifications/agent/unread-count') {
        const unread = store.filter((n) => !n.read).length
        const read = store.length - unread
        return Promise.resolve({ data: { totalCount: store.length, unreadCount: unread, readCount: read } })
      }
      if (url === '/notifications/agent') {
        const readParam = cfg?.params?.read
        const q = (cfg?.params?.search || '').toLowerCase()
        const eventType = cfg?.params?.eventType || ''
        const filtered = store.filter((n) => {
          if (readParam === false && n.read) return false
          if (readParam === true && !n.read) return false
          if (eventType && n.eventType !== eventType) return false
          if (q && !n.title.toLowerCase().includes(q) && !n.message.toLowerCase().includes(q)) {
            return false
          }
          return true
        })
        return Promise.resolve({
          data: {
            content: filtered,
            page: cfg?.params?.page ?? 0,
            size: cfg?.params?.size ?? 10,
            totalElements: filtered.length,
            totalPages: filtered.length > 0 ? 1 : 0,
            first: true,
            last: true,
          },
        })
      }
      return Promise.resolve({ data: [] })
    })

    api.patch.mockImplementation((url) => {
      const m = url.match(/\/notifications\/agent\/(\d+)\/read/)
      if (m) {
        const target = store.find((n) => n.notificationId === Number(m[1]))
        if (target) target.read = true
        return Promise.resolve({ data: { ...target } })
      }
      if (url === '/notifications/agent/read-all') {
        store.forEach((n) => { n.read = true })
        return Promise.resolve({ data: { totalCount: store.length, unreadCount: 0, readCount: store.length } })
      }
      return Promise.resolve({ data: {} })
    })

    renderNotifications()

    expect(await screen.findByRole('heading', { level: 1, name: 'Notifications' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'Notifications' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(breadcrumb).getByText('Notifications')).toBeInTheDocument()

    expect(await screen.findByText('Ticket #101 assigned to you')).toBeInTheDocument()
    expect(screen.getByText('Customer replied on ticket #102')).toBeInTheDocument()
    expect(screen.getByText(/2 unread of 3 total/i)).toBeInTheDocument()

    // Mark first unread notification as read
    const markBtns = screen.getAllByRole('button', { name: 'Mark as read' })
    fireEvent.click(markBtns[0])
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notifications/agent/10/read')
      expect(screen.getByText(/1 unread of 3 total/i)).toBeInTheDocument()
    })

    // Filter by Unread tab
    fireEvent.click(screen.getByRole('tab', { name: /Unread/i }))
    await waitFor(() => {
      expect(screen.queryByText('Ticket #101 assigned to you')).not.toBeInTheDocument()
      expect(screen.getByText('Customer replied on ticket #102')).toBeInTheDocument()
    })

    // Switch back to All and search
    fireEvent.click(screen.getByRole('tab', { name: /All/i }))
    fireEvent.change(screen.getByLabelText('Search notifications'), { target: { value: 'SSO' } })
    await waitFor(
      () => {
        expect(screen.getByText('Ticket #103 status updated')).toBeInTheDocument()
        expect(screen.queryByText('Customer replied on ticket #102')).not.toBeInTheDocument()
      },
      { timeout: 1000 }
    )

    // Clear filters & Mark all as read
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
    expect(await screen.findByText('Customer replied on ticket #102')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notifications/agent/read-all')
      expect(screen.getByText(/0 unread of 3 total/i)).toBeInTheDocument()
    })
  })

  it('handles API errors with retry and empty state honestly', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/notifications/agent') {
        return Promise.reject({ response: { status: 500, data: { message: 'Notifications API error' } } })
      }
      if (url === '/notifications/agent/unread-count') {
        return Promise.resolve({ data: { totalCount: 0, unreadCount: 0, readCount: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    renderNotifications()
    expect(await screen.findByText('Notifications API error')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/notifications/agent') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true },
        })
      }
      if (url === '/notifications/agent/unread-count') {
        return Promise.resolve({ data: { totalCount: 0, unreadCount: 0, readCount: 0 } })
      }
      return Promise.resolve({ data: [] })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No notifications yet')).toBeInTheDocument()
  })
})
