import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { CustomerContactSupportPage } from '../components/customer/CustomerContactSupportPage'
import { ProtectedRoute } from '../components/ProtectedRoute'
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

function setupContactMocks() {
  api.get.mockImplementation((url) => {
    if (url === '/dashboard/statistics') {
      return Promise.resolve({
        data: {
          totalUsers: 0,
          totalTickets: 3,
          openTickets: 1,
          inProgressTickets: 1,
          resolvedTickets: 1,
          closedTickets: 0,
        },
      })
    }
    if (url === '/categories') {
      return Promise.resolve({
        data: [
          { categoryId: 1, categoryName: 'Billing' },
          { categoryId: 2, categoryName: 'Technical Support' },
        ],
      })
    }
    if (url === '/kb') {
      return Promise.resolve({
        data: {
          content: [
            {
              articleId: 12,
              title: 'How to Track Your Support Ticket',
              categoryName: 'Tickets',
              published: true,
            },
            {
              articleId: 99,
              title: 'Internal Draft Runbook',
              categoryName: 'Internal',
              published: false,
            },
          ],
          page: 0,
          size: 3,
          totalPages: 1,
          totalElements: 2,
        },
      })
    }
    if (url === '/kb/12') {
      return Promise.resolve({
        data: {
          articleId: 12,
          title: 'How to Track Your Support Ticket',
          content: 'Open My Tickets to review your request.',
          categoryName: 'Tickets',
          published: true,
        },
      })
    }
    if (url === '/users/me') {
      return Promise.resolve({
        data: {
          userId: 5,
          name: 'Alice Carter',
          email: 'alice@example.com',
          role: 'CUSTOMER',
          active: true,
        },
      })
    }
    if (url === '/tickets/my/paged') {
      return Promise.resolve({
        data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
      })
    }
    if (url === '/notifications/summary') {
      return Promise.resolve({ data: { totalCount: 0, unreadCount: 0, readCount: 0 } })
    }
    if (url === '/notifications') {
      return Promise.resolve({
        data: { content: [], page: 0, size: 15, totalPages: 0, totalElements: 0 },
      })
    }
    return Promise.resolve({ data: [] })
  })
}

describe('Customer Contact Support (Phase 10)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('renders all 6 sections with real published KB articles, customer-scoped counts, and no invented contact details', async () => {
    seedAuthSession({ userId: 5, name: 'Alice Carter', email: 'alice@example.com', role: 'CUSTOMER' })
    setupContactMocks()

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/contact-support']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contact Support' })
    ).toBeInTheDocument()

    // Sidebar Contact Support button is active on this route
    expect(screen.getByRole('button', { name: /Contact Support/i })).toHaveAttribute(
      'aria-current',
      'page'
    )

    // B. Submit a Support Request with real categories
    const submitSection = screen.getByRole('region', { name: 'Submit a Support Request' })
    expect(within(submitSection).getByText('Billing')).toBeInTheDocument()
    expect(within(submitSection).getByText('Technical Support')).toBeInTheDocument()

    // C. Knowledge Base shows published article only (draft filtered defensively)
    const kbSection = screen.getByRole('region', { name: 'Knowledge Base' })
    expect(
      await within(kbSection).findByText('How to Track Your Support Ticket')
    ).toBeInTheDocument()
    expect(within(kbSection).queryByText('Internal Draft Runbook')).not.toBeInTheDocument()

    // D. My Existing Requests shows strictly customer-scoped ticket counts
    const reqSection = screen.getByRole('region', { name: 'My Existing Requests' })
    expect(await within(reqSection).findByLabelText('Your personal ticket counts')).toBeInTheDocument()
    expect(within(reqSection).getByText('3')).toBeInTheDocument()

    // E. Support Contact Information discloses no fabricated phone/email/address/hours
    const infoSection = screen.getByRole('region', { name: 'Support Contact Information' })
    expect(within(infoSection).getByText('Portal-based support only')).toBeInTheDocument()
    expect(infoSection.textContent).not.toMatch(/no-reply@|support@resolvedesk|\+1\s*555|9am|Mon-Fri/i)

    // F. Helpful Guidance checklist
    const guidanceSection = screen.getByRole('region', { name: 'Helpful Guidance' })
    expect(within(guidanceSection).getByText('Explain the issue clearly')).toBeInTheDocument()
    expect(within(guidanceSection).getByText('Select the appropriate category')).toBeInTheDocument()
    expect(within(guidanceSection).getByText('Choose an accurate priority')).toBeInTheDocument()
    expect(within(guidanceSection).getByText('Include relevant details')).toBeInTheDocument()
    expect(within(guidanceSection).getByText('Check the ticket for agent replies')).toBeInTheDocument()
  })

  it('supports every required navigation action across the Customer Portal via React Router', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 5, name: 'Alice Carter', email: 'alice@example.com', role: 'CUSTOMER' })
    setupContactMocks()

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    // Navigate from Dashboard to Contact Support via sidebar button
    await user.click(await screen.findByRole('button', { name: /Contact Support/i }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contact Support' })
    ).toBeInTheDocument()

    // -> Create Support Ticket (/customer/create)
    const submitSection = screen.getByRole('region', { name: 'Submit a Support Request' })
    await user.click(within(submitSection).getByRole('button', { name: 'Create Support Ticket' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()

    // Back -> Browse Knowledge Base (/customer/kb)
    await user.click(screen.getByRole('button', { name: /Contact Support/i }))
    await user.click(await screen.findByRole('button', { name: 'Browse Knowledge Base' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Knowledge Base' })
    ).toBeInTheDocument()

    // Back -> View My Tickets (/customer/tickets)
    await user.click(screen.getByRole('button', { name: /Contact Support/i }))
    await user.click(await screen.findByRole('button', { name: 'View My Tickets' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'My Tickets' })
    ).toBeInTheDocument()

    // Back -> View Notifications (/customer/notifications)
    await user.click(screen.getByRole('button', { name: /Contact Support/i }))
    await user.click(await screen.findByRole('button', { name: 'View Notifications' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Notifications' })
    ).toBeInTheDocument()

    // Back -> View Profile (/customer/profile)
    await user.click(screen.getByRole('button', { name: /Contact Support/i }))
    await user.click(await screen.findByRole('button', { name: 'View Profile' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'My Profile' })
    ).toBeInTheDocument()
  })

  it('handles loading, empty, and API error retry states cleanly', async () => {
    const user = userEvent.setup()
    api.get
      .mockRejectedValueOnce({ response: { data: { message: 'KB offline' } } })
      .mockResolvedValueOnce({ data: { content: [], page: 0, size: 3, totalPages: 0, totalElements: 0 } })

    const onRetryStats = vi.fn()
    render(
      <AuthProvider>
        <MemoryRouter>
          <CustomerContactSupportPage
            stats={null}
            statsLoading={false}
            statsError="Stats unavailable"
            onRetryStats={onRetryStats}
          />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(screen.getByText(/Loading published articles/i)).toBeInTheDocument()
    expect(await screen.findByText('KB offline')).toBeInTheDocument()
    expect(screen.getByText('Stats unavailable')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Try again' })[0])
    expect(await screen.findByText('No published articles yet')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetryStats).toHaveBeenCalledTimes(1)
  })

  it('blocks unauthenticated and non-CUSTOMER access to /customer/contact-support', async () => {
    const { unmount } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/contact-support']}>
          <Routes>
            <Route
              path="/customer/*"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login View</div>} />
            <Route path="/unauthorized" element={<div>Unauthorized View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Login View')).toBeInTheDocument()
    unmount()

    seedAuthSession({ userId: 2, name: 'Agent One', email: 'agent@example.com', role: 'AGENT' })
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/contact-support']}>
          <Routes>
            <Route
              path="/customer/*"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login View</div>} />
            <Route path="/unauthorized" element={<div>Unauthorized View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Unauthorized View')).toBeInTheDocument()
  })
})
