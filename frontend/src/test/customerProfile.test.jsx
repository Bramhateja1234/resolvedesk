import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { CustomerProfilePage } from '../components/customer/CustomerProfilePage'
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

function setupCommonDashboardMocks(profileStateRef) {
  api.get.mockImplementation((url) => {
    if (url === '/users/me') {
      return Promise.resolve({ data: { ...profileStateRef.current } })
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
      return Promise.resolve({ data: { content: [], page: 0, size: 5, totalPages: 0, totalElements: 0 } })
    }
    return Promise.resolve({ data: [] })
  })
}

describe('Customer My Profile (Phase 8)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('loads and displays real customer profile details at /customer/profile without exposing secrets', async () => {
    seedAuthSession({ userId: 5, name: 'Alice Carter', email: 'alice@example.com', role: 'CUSTOMER' })
    const profileRef = {
      current: {
        userId: 5,
        name: 'Alice Carter',
        email: 'alice@example.com',
        phone: '+1 555-0100',
        role: 'CUSTOMER',
        active: true,
        createdAt: '2026-01-15T09:30:00',
      },
    }
    setupCommonDashboardMocks(profileRef)

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/profile']}>
          <Routes>
            <Route path="/customer/*" element={<CustomerDashboard />} />
            <Route path="/forgot-password" element={<div>Password recovery view</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'My Profile' })).toBeInTheDocument()
    const summary = screen.getByRole('region', { name: 'Profile summary' })
    expect(within(summary).getByText('Alice Carter')).toBeInTheDocument()
    expect(within(summary).getByText('alice@example.com')).toBeInTheDocument()
    expect(within(summary).getByText('CUSTOMER')).toBeInTheDocument()
    expect(within(summary).getByText('Active')).toBeInTheDocument()
    expect(within(summary).getByText('Customer ID #5')).toBeInTheDocument()
    expect(screen.getByText('+1 555-0100')).toBeInTheDocument()
    expect(screen.getByText('January 15, 2026')).toBeInTheDocument()
    expect(screen.getByText(/Profile photo uploads are not currently supported/i)).toBeInTheDocument()
    expect(screen.queryByText(/Bearer|resetToken|passwordHash/i)).not.toBeInTheDocument()

    // Change Password uses the existing /forgot-password flow
    await userEvent.setup().click(screen.getByRole('button', { name: 'Change Password' }))
    expect(await screen.findByText('Password recovery view')).toBeInTheDocument()
  })

  it('validates edit form inputs, prevents duplicate submissions, saves via PUT /api/users/me, refreshes profile, and syncs AuthContext name', async () => {
    const user = userEvent.setup()
    seedAuthSession({ userId: 5, name: 'Alice Carter', email: 'alice@example.com', role: 'CUSTOMER' })
    const profileRef = {
      current: {
        userId: 5,
        name: 'Alice Carter',
        email: 'alice@example.com',
        phone: '+1 555-0100',
        role: 'CUSTOMER',
        active: true,
        createdAt: '2026-01-15T09:30:00',
      },
    }
    setupCommonDashboardMocks(profileRef)

    let resolvePut
    api.put.mockImplementationOnce((url, body) => {
      return new Promise((resolve) => {
        resolvePut = () => {
          profileRef.current = {
            ...profileRef.current,
            name: body.name,
            phone: body.phone ? body.phone : null,
          }
          resolve({ data: { ...profileRef.current } })
        }
      })
    })

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/profile']}>
          <CustomerDashboard />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'My Profile' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit Profile' }))

    const nameInput = screen.getByLabelText(/Full Name/i)
    const phoneInput = screen.getByLabelText(/Phone Number/i)
    const emailReadOnly = screen.getByLabelText(/Email Address/i)
    expect(emailReadOnly).toBeDisabled()

    // Invalid name and invalid phone
    fireEvent.change(nameInput, { target: { value: 'A' } })
    fireEvent.change(phoneInput, { target: { value: 'abc!!!' } })
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(screen.getByText('Name must be between 2 and 100 characters.')).toBeInTheDocument()
    expect(screen.getByText('Please enter a valid phone number.')).toBeInTheDocument()
    expect(api.put).not.toHaveBeenCalled()

    // Valid update + duplicate click guard
    fireEvent.change(nameInput, { target: { value: 'Alice Morgan' } })
    fireEvent.change(phoneInput, { target: { value: '+1 555-0199' } })
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    const savingBtn = await screen.findByRole('button', { name: 'Saving...' })
    expect(savingBtn).toBeDisabled()
    expect(api.put).toHaveBeenCalledTimes(1)
    expect(api.put).toHaveBeenCalledWith('/users/me', {
      name: 'Alice Morgan',
      phone: '+1 555-0199',
    })

    resolvePut()

    expect(await screen.findByText('Your profile has been updated successfully.')).toBeInTheDocument()
    const summary = screen.getByRole('region', { name: 'Profile summary' })
    expect(within(summary).getByText('Alice Morgan')).toBeInTheDocument()
    expect(screen.getByText('+1 555-0199')).toBeInTheDocument()

    // Sidebar user name updated from AuthContext sync
    expect(screen.getByRole('button', { name: 'Open profile for Alice Morgan' })).toBeInTheDocument()

    // Clear optional phone number cleanly
    api.put.mockImplementationOnce((_url, body) => {
      profileRef.current = { ...profileRef.current, name: body.name, phone: null }
      return Promise.resolve({ data: { ...profileRef.current } })
    })
    await user.click(screen.getByRole('button', { name: 'Edit Profile' }))
    fireEvent.change(screen.getByLabelText(/Phone Number/i), { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))
    await waitFor(() => expect(screen.getByText('Not provided')).toBeInTheDocument())
  })

  it('shows loading, error retry, empty state, and preserves inputs on API update errors', async () => {
    const user = userEvent.setup()
    api.get
      .mockRejectedValueOnce({ response: { data: { message: 'Profile service down' } } })
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({
        data: {
          userId: 8,
          name: 'Casey Ray',
          email: 'casey@example.com',
          role: 'CUSTOMER',
          active: true,
        },
      })

    api.put.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          message: 'Validation failed',
          fieldErrors: { phone: 'Phone number rejected by server' },
        },
      },
    })

    render(
      <AuthProvider>
        <MemoryRouter>
          <CustomerProfilePage />
        </MemoryRouter>
      </AuthProvider>
    )

    expect(screen.getByText(/Loading your profile/i)).toBeInTheDocument()
    expect(await screen.findByText('Profile service down')).toBeInTheDocument()

    // Retry yields empty payload -> honest empty state
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No profile details available')).toBeInTheDocument()

    // Retry yields valid profile -> edit failure preserves draft & shows field error
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findAllByText('Casey Ray')).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Edit Profile' }))
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Casey Updated' } })
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    expect(await screen.findByText('Phone number rejected by server')).toBeInTheDocument()
    expect(screen.getByLabelText(/Full Name/i)).toHaveValue('Casey Updated')
  })

  it('blocks unauthenticated and non-CUSTOMER access to /customer/profile', async () => {
    const { unmount } = render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/profile']}>
          <Routes>
            <Route
              path="/customer/*"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route path="/unauthorized" element={<div>Unauthorized Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Login Screen')).toBeInTheDocument()
    unmount()

    seedAuthSession({ userId: 2, name: 'Agent One', email: 'agent@example.com', role: 'AGENT' })
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/customer/profile']}>
          <Routes>
            <Route
              path="/customer/*"
              element={
                <ProtectedRoute allowedRoles={['CUSTOMER']}>
                  <CustomerDashboard />
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route path="/unauthorized" element={<div>Unauthorized Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    )
    expect(await screen.findByText('Unauthorized Screen')).toBeInTheDocument()
  })
})
