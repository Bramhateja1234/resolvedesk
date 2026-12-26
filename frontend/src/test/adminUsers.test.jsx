import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { AdminUsersPage } from '../components/admin/AdminUsersPage'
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

const SUMMARY = {
  totalUsers: 5,
  totalCustomers: 2,
  activeAgents: 1,
  inactiveUsers: 1,
}

const USERS = [
  { userId: 1, name: 'Root Admin', email: 'admin@test.com', phone: '+1 555-0100', role: 'ADMIN', active: true, createdAt: '2026-01-10T10:00:00' },
  { userId: 2, name: 'Maya Lin', email: 'maya@test.com', phone: '+1 555-0101', role: 'AGENT', active: true, createdAt: '2026-03-14T10:00:00' },
  { userId: 3, name: 'Alice Carter', email: 'alice@test.com', phone: '+1 555-0102', role: 'CUSTOMER', active: true, createdAt: '2026-05-20T10:00:00' },
  { userId: 4, name: 'Old Agent', email: 'old@test.com', phone: null, role: 'AGENT', active: false, createdAt: '2026-02-01T10:00:00' },
]

const ALICE_DETAIL = {
  userId: 3,
  name: 'Alice Carter',
  email: 'alice@test.com',
  phone: '+1 555-0102',
  role: 'CUSTOMER',
  active: true,
  createdAt: '2026-05-20T10:00:00',
  submittedTickets: { total: 4, open: 1, inProgress: 1, resolved: 1, closed: 1 },
  assignedTickets: { total: 0, open: 0, inProgress: 0, resolved: 0, closed: 0 },
}

function renderPage() {
  return render(
    <ToastProvider>
      <AdminUsersPage currentUser={{ userId: 1, name: 'Root Admin', email: 'admin@test.com', role: 'ADMIN' }} />
    </ToastProvider>
  )
}

describe('Admin Users Management (Phase 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads KPI counts, filters, sorts, opens User Details side panel, and prevents self/admin deactivation', async () => {
    const user = userEvent.setup()

    api.get.mockImplementation((url) => {
      if (url === '/users/summary') return Promise.resolve({ data: SUMMARY })
      if (url === '/users/paged') {
        return Promise.resolve({
          data: { content: USERS, page: 0, size: 10, totalPages: 1, totalElements: USERS.length },
        })
      }
      if (url === '/users/3') return Promise.resolve({ data: ALICE_DETAIL })
      return Promise.resolve({ data: {} })
    })
    api.patch.mockResolvedValue({ data: {} })
    api.put.mockResolvedValue({ data: {} })

    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'User Management' })).toBeInTheDocument()
    const metrics = screen.getByRole('region', { name: 'User summary metrics' })
    expect(within(metrics).getByText('5')).toBeInTheDocument()
    expect(within(metrics).getByText('2')).toBeInTheDocument()

    // Self admin deactivate disabled & role select locked to ADMIN only
    const table = screen.getByRole('table')
    const deactivateButtons = within(table).getAllByRole('button', { name: 'Deactivate' })
    expect(deactivateButtons[0]).toBeDisabled()
    const adminRoleSelect = within(table).getByLabelText('Role for admin@test.com')
    expect(adminRoleSelect).toBeDisabled()
    expect(within(adminRoleSelect).queryByRole('option', { name: 'CUSTOMER' })).not.toBeInTheDocument()

    // Non-admin role dropdown omits ADMIN (prevents arbitrary admin creation)
    const aliceRoleSelect = within(table).getByLabelText('Role for alice@test.com')
    expect(within(aliceRoleSelect).queryByRole('option', { name: 'ADMIN' })).not.toBeInTheDocument()

    // Role filter + sort + page size hit backend API
    await user.selectOptions(screen.getByLabelText('Filter by role'), 'CUSTOMER')
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/users/paged',
        expect.objectContaining({ params: expect.objectContaining({ role: 'CUSTOMER', page: 0 }) })
      )
    })

    await user.selectOptions(screen.getByLabelText('Sort users'), 'name:asc')
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/users/paged',
        expect.objectContaining({ params: expect.objectContaining({ sortBy: 'name', sortDir: 'asc' }) })
      )
    })

    // Open User Details right side panel (re-query table after sort re-fetch)
    const freshTable = await screen.findByRole('table')
    await user.click(within(freshTable).getByRole('button', { name: /Alice Carter/i }))
    const dialog = await screen.findByRole('dialog', { name: 'User details' })
    expect(within(dialog).getByText('+1 555-0102')).toBeInTheDocument()
    expect(within(dialog).getByText('Submitted Tickets')).toBeInTheDocument()
    expect(within(dialog).getByText('4')).toBeInTheDocument()
    expect(within(dialog).queryByText(/passwordHash|resetToken/i)).not.toBeInTheDocument()

    // Deactivate confirmation explains session invalidation
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate Account' }))
    const confirm = await screen.findByRole('dialog', { name: 'Deactivate Account' })
    expect(within(confirm).getByText(/active session will be invalidated immediately/i)).toBeInTheDocument()
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate Account' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/users/3/status', { active: false })
    })
  })

  it('shows honest unavailable KPI state and error retry when backend requests fail', async () => {
    const user = userEvent.setup()

    api.get.mockImplementation((url) => {
      if (url === '/users/summary') return Promise.reject({ response: { data: { message: 'Summary down' } } })
      if (url === '/users/paged') return Promise.reject({ response: { data: { message: 'Users API unavailable' } } })
      return Promise.resolve({ data: {} })
    })

    renderPage()

    expect((await screen.findAllByText('Unavailable')).length).toBe(4)
    expect(await screen.findByText('Users API unavailable')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/users/summary') return Promise.resolve({ data: SUMMARY })
      if (url === '/users/paged') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalPages: 0, totalElements: 0 },
        })
      }
      return Promise.resolve({ data: {} })
    })

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No users found')).toBeInTheDocument()
  })
})
