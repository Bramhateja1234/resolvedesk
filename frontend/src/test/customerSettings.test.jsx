import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { CustomerSettingsPage } from '../components/customer/CustomerSettingsPage'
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

function setupSettingsMocks() {
  api.get.mockImplementation((url) => {
    if (url === '/users/me') {
      return Promise.resolve({
        data: {
          userId: 5,
          name: 'Alice Carter',
          email: 'alice@example.com',
          phone: '+1 555-0100',
          role: 'CUSTOMER',
          active: true,
          createdAt: '2026-01-15T09:30:00',
        },
      })
    }
    if (url === '/notifications/summary') {
      return Promise.resolve({
        data: { totalCount: 4, unreadCount: 2, readCount: 2 },
      })
    }
    if (url === '/notifications') {
      return Promise.resolve({
        data: { content: [], page: 0, size: 15, totalPages: 0, totalElements: 0 },
      })
    }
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
    return Promise.resolve({ data: [] })
  })
}

describe('Customer Settings (Phase 9)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('renders all 5 honest settings cards at /customer/settings with no decorative toggles or fake delete actions', async () => {
    seedAuthSession({ userId: 5, name: 'Alice Carter', email: 'alice@example.com', role: 'CUSTOMER' })
    setupSettingsMocks()

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/settings']}>
          <Routes>
            <Route path="/customer/*" element={<CustomerDashboard />} />
            <Route path="/login" element={<div>Login View</div>} />
            <Route path="/forgot-password" element={<div>Forgot Password View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()

    // All 5 required cards present
    const accountCard = screen.getByRole('region', { name: 'Account Preferences' })
    const notifCard = screen.getByRole('region', { name: 'Notification Preferences' })
    const securityCard = screen.getByRole('region', { name: 'Security' })
    const privacyCard = screen.getByRole('region', { name: 'Privacy and Account' })
    const sessionCard = screen.getByRole('region', { name: 'Session' })

    // A. Account Preferences
    expect(within(accountCard).getByText('Alice Carter')).toBeInTheDocument()
    expect(within(accountCard).getByText('alice@example.com')).toBeInTheDocument()
    expect(within(accountCard).getByText('Read-only')).toBeInTheDocument()
    expect(within(accountCard).getByText('+1 555-0100')).toBeInTheDocument()
    expect(within(accountCard).getByText('CUSTOMER')).toBeInTheDocument()

    // B. Notification Preferences — honest limitation, live counts, zero fake toggles
    expect(await within(notifCard).findByText('Not currently configurable')).toBeInTheDocument()
    expect(within(notifCard).getByText(/^Total:/i)).toHaveTextContent('Total: 4')
    expect(within(notifCard).getByText(/^Unread:/i)).toHaveTextContent('Unread: 2')
    expect(within(notifCard).getByText(/^Read:/i)).toHaveTextContent('Read: 2')
    expect(within(notifCard).queryAllByRole('switch')).toHaveLength(0)
    expect(within(notifCard).queryAllByRole('checkbox')).toHaveLength(0)

    // C. Security — no secret leakage
    expect(within(securityCard).getByText('Active')).toBeInTheDocument()
    expect(within(securityCard).getByText('January 15, 2026')).toBeInTheDocument()
    expect(within(securityCard).getByText('Stateless JWT bearer session')).toBeInTheDocument()
    expect(screen.queryByText(/Bearer\s+eyJ|resetToken|passwordHash|test-token/i)).not.toBeInTheDocument()

    // D. Privacy and Account — honest disclosure, no fake Delete Account button
    expect(
      within(privacyCard).getByText('Self-service account deletion is not supported')
    ).toBeInTheDocument()
    expect(
      within(privacyCard).queryByRole('button', { name: /delete account/i })
    ).not.toBeInTheDocument()

    // E. Session card displays current account context
    expect(within(sessionCard).getByText('alice@example.com')).toBeInTheDocument()
  })

  it('navigates cleanly to My Profile, Notification Center, Create Ticket, Change Password, and executes shared Sign Out', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 5, name: 'Alice Carter', email: 'alice@example.com', role: 'CUSTOMER' })
    setupSettingsMocks()

    const { unmount } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/settings']}>
          <Routes>
            <Route path="/customer/*" element={<CustomerDashboard />} />
            <Route path="/login" element={<div>Login View</div>} />
            <Route path="/forgot-password" element={<div>Forgot Password View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()

    // Open My Profile
    await user.click(screen.getByRole('button', { name: 'Open My Profile' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'My Profile' })).toBeInTheDocument()

    // Navigate back to Settings and open Notification Center
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    await user.click(await screen.findByRole('button', { name: 'Open Notification Center' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Notifications' })
    ).toBeInTheDocument()

    // Navigate back to Settings and open Create Ticket via Contact Support in Privacy card
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    const privacyCard = await screen.findByRole('region', { name: 'Privacy and Account' })
    await user.click(within(privacyCard).getByRole('button', { name: 'Contact Support' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create a Support Ticket' })
    ).toBeInTheDocument()

    // Navigate back to Settings and test Sign Out via Session card clears stored JWT
    await user.click(screen.getByRole('button', { name: 'Settings' }))
    const sessionCard = await screen.findByRole('region', { name: 'Session' })
    await user.click(within(sessionCard).getByRole('button', { name: 'Sign Out' }))
    expect(await screen.findByText('Login View')).toBeInTheDocument()
    expect(localStorage.getItem('supportUser')).toBeNull()
    expect(sessionStorage.getItem('supportUser')).toBeNull()
    unmount()

    // Separate render verifies Change Password routes to /forgot-password
    seedAuthSession({ userId: 5, name: 'Alice Carter', email: 'alice@example.com', role: 'CUSTOMER' })
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/settings']}>
          <Routes>
            <Route path="/customer/*" element={<CustomerDashboard />} />
            <Route path="/forgot-password" element={<div>Forgot Password View</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )
    const securityCard = await screen.findByRole('region', { name: 'Security' })
    await user.click(within(securityCard).getByRole('button', { name: 'Change Password' }))
    expect(await screen.findByText('Forgot Password View')).toBeInTheDocument()
  })

  it('shows loading and API error states with working retry', async () => {
    const user = userEvent.setup()
    api.get
      .mockRejectedValueOnce({ response: { data: { message: 'Settings API offline' } } })
      .mockResolvedValueOnce({
        data: {
          userId: 9,
          name: 'Sam Patel',
          email: 'sam@example.com',
          role: 'CUSTOMER',
          active: true,
        },
      })

    render(
      <AuthProvider>
        <MemoryRouter>
          <CustomerSettingsPage />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(screen.getByText(/Loading your account settings/i)).toBeInTheDocument()
    expect(await screen.findByText('Settings API offline')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Sam Patel')).toBeInTheDocument()
    expect(screen.getByText('Not provided')).toBeInTheDocument()
  })

  it('blocks unauthenticated and non-CUSTOMER access to /customer/settings', async () => {
    const { unmount } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/settings']}>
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
        <MemoryRouter initialEntries={['/customer/settings']}>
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
