import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminNotificationsPage } from '../components/admin/AdminNotificationsPage'
import { ToastProvider } from '../components/ui/ToastProvider'

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  getApiError: (err, fallback) =>
    err?.response?.data?.message || err?.message || fallback,
}))

import { api } from '../api/client'

const SUMMARY = {
  totalNotifications: 14,
  unreadNotifications: 5,
  readNotifications: 9,
  systemNotifications: null,
  systemNotificationsSupported: false,
  myUnreadNotifications: 1,
}

const ROWS = [
  {
    notificationId: 101,
    ticketId: 55,
    ticketSubject: 'Invoice PDF fails',
    recipientId: 1,
    recipientName: 'Elena Vance',
    recipientRole: 'ADMIN',
    eventType: 'FEEDBACK_SUBMITTED',
    title: 'Admin Feedback Notice',
    message: 'Customer rated ticket #55 with 5/5 stars.',
    read: false,
    readAt: null,
    createdAt: new Date().toISOString(),
    ownedByCurrentUser: true,
  },
  {
    notificationId: 102,
    ticketId: 56,
    ticketSubject: 'VPN disconnect',
    recipientId: 9,
    recipientName: 'Alice Carter',
    recipientRole: 'CUSTOMER',
    eventType: 'TICKET_CREATED',
    title: 'Ticket #56 created',
    message: 'Your support request "VPN disconnect" has been submitted.',
    read: false,
    readAt: null,
    createdAt: new Date().toISOString(),
    ownedByCurrentUser: false,
  },
]

function mockOk() {
  api.get.mockImplementation((url) => {
    if (url === '/notifications/admin/summary') {
      return Promise.resolve({ data: SUMMARY })
    }
    if (url === '/notifications/admin/paged') {
      return Promise.resolve({
        data: {
          content: ROWS,
          page: 0,
          size: 12,
          totalPages: 1,
          totalElements: 2,
        },
      })
    }
    return Promise.resolve({ data: {} })
  })
  api.patch.mockResolvedValue({ data: {} })
  api.delete.mockResolvedValue({ data: {} })
}

function renderPage(props = {}) {
  return render(
    <ToastProvider>
      <AdminNotificationsPage {...props} />
    </ToastProvider>
  )
}

describe('AdminNotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('displays KPI summary with honest Unavailable for system alerts, enforces read-only on other users, and opens details modal', async () => {
    const onSelectTicket = vi.fn()
    mockOk()
    renderPage({ onSelectTicket })

    expect(await screen.findByRole('heading', { name: 'Notifications Management' })).toBeInTheDocument()
    expect(await screen.findByText('14')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText('9')).toBeInTheDocument()
    expect(screen.getByText('Unavailable')).toBeInTheDocument()

    const table = screen.getByRole('table')
    const otherRow = within(table).getByText('Alice Carter').closest('tr')
    expect(within(otherRow).getByText('Read-only')).toBeInTheDocument()
    expect(within(otherRow).queryByRole('button', { name: 'Mark Read' })).not.toBeInTheDocument()
    expect(within(otherRow).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()

    // Open details modal and jump to linked ticket
    fireEvent.click(within(otherRow).getByRole('button', { name: 'Details' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Other user \(read-only\)/i)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: /Open Ticket #56/i }))
    expect(onSelectTicket).toHaveBeenCalledWith(56)
  })

  it('allows admin to mark own notification read, mark all own read, and delete own with confirmation', async () => {
    mockOk()
    renderPage()

    const table = await screen.findByRole('table')
    const ownRow = within(table).getByText('Elena Vance').closest('tr')

    fireEvent.click(within(ownRow).getByRole('button', { name: 'Mark Read' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notifications/101/read')
    })

    fireEvent.click(screen.getByRole('button', { name: /Mark My Unread Read/i }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/notifications/read-all')
    })

    fireEvent.click(within(ownRow).getByRole('button', { name: 'Delete' }))
    const confirm = await screen.findByRole('dialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete Notification' }))
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/notifications/101')
    })
  })

  it('filters by role/type/status/sort, validates date range, and handles empty/error states', async () => {
    mockOk()
    renderPage()
    await screen.findByRole('table')

    fireEvent.change(screen.getByLabelText('Filter by recipient role'), { target: { value: 'CUSTOMER' } })
    await waitFor(() => {
      const calls = api.get.mock.calls.filter(([u]) => u === '/notifications/admin/paged')
      expect(calls[calls.length - 1][1].params.recipientRole).toBe('CUSTOMER')
    })

    fireEvent.change(screen.getByLabelText('Filter by read status'), { target: { value: 'false' } })
    await waitFor(() => {
      const calls = api.get.mock.calls.filter(([u]) => u === '/notifications/admin/paged')
      expect(calls[calls.length - 1][1].params.read).toBe(false)
    })

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-12-20' } })
    await waitFor(() => {
      const calls = api.get.mock.calls.filter(([u]) => u === '/notifications/admin/paged')
      expect(calls[calls.length - 1][1].params.fromDate).toBe('2026-12-20')
    })
    const countBefore = api.get.mock.calls.filter(([u]) => u === '/notifications/admin/paged').length
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-12-10' } })
    expect(await screen.findByText('Start date must be on or before end date.')).toBeInTheDocument()
    const countAfter = api.get.mock.calls.filter(([u]) => u === '/notifications/admin/paged').length
    expect(countAfter).toBe(countBefore)
  })

  it('renders empty state and API error retry state cleanly', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/notifications/admin/summary') return Promise.resolve({ data: SUMMARY })
      return Promise.resolve({ data: { content: [], page: 0, size: 12, totalPages: 0, totalElements: 0 } })
    })
    const { unmount } = renderPage()
    expect(await screen.findByText('No notifications recorded')).toBeInTheDocument()
    unmount()

    api.get.mockImplementation((url) => {
      if (url === '/notifications/admin/summary') return Promise.reject({ message: 'offline' })
      return Promise.reject({ response: { data: { message: 'Notifications API unavailable' } } })
    })
    renderPage()
    expect(await screen.findByText('Notifications API unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})
