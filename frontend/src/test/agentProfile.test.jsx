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

const PROFILE = {
  userId: 2,
  name: 'Maya Lin',
  email: 'maya@resolvedesk.test',
  phone: '+1 555 0101',
  role: 'AGENT',
  active: true,
  createdAt: nowIso,
}

const SEC_INFO = {
  lastLoginAt: nowIso,
  accountActive: true,
  passwordChangeSupported: true,
  twoFactorSupported: false,
  sessionManagementSupported: false,
  profilePhotoSupported: false,
  emailChangeSupported: false,
}

function renderProfile() {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/agent/profile']}>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

describe('Agent Portal Phase 10 – My Profile', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })
  })

  it('displays profile details, validates edit form, handles cancel, prevents duplicate submits, and updates AuthContext', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/users/me') return Promise.resolve({ data: PROFILE })
      if (url === '/users/me/security-info') return Promise.resolve({ data: SEC_INFO })
      if (url === '/notifications/agent/unread-count') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications/agent') return Promise.resolve({ data: { content: [] } })
      return Promise.resolve({ data: [] })
    })

    let resolveSave
    api.put.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve
        })
    )

    renderProfile()

    expect(await screen.findByRole('heading', { level: 1, name: 'My Profile' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'My Profile' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(breadcrumb).getByText('My Profile')).toBeInTheDocument()

    expect((await screen.findAllByText('maya@resolvedesk.test')).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('+1 555 0101')).toBeInTheDocument()
    expect(screen.getByText(/Profile photo upload is not supported/i)).toBeInTheDocument()
    expect(screen.getByText('Not configured in current data model')).toBeInTheDocument()

    // Open edit mode and verify Cancel restores values
    fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }))
    const nameInput = screen.getByLabelText(/Full Name/i)
    const emailInput = screen.getByLabelText(/Email Address/i)
    expect(emailInput).toBeDisabled()

    fireEvent.change(nameInput, { target: { value: 'Temp Name' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Maya Lin' })).toBeInTheDocument()

    // Validation errors on edit
    fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }))
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'A' } })
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(await screen.findByText('Full name must be at least 2 characters.')).toBeInTheDocument()
    expect(screen.getByText(/Enter a valid mobile number/i)).toBeInTheDocument()
    expect(api.put).not.toHaveBeenCalled()

    // Valid save prevents duplicate submissions and refreshes profile + AuthContext
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: '  Maya Lin-Chen  ' } })
    fireEvent.change(screen.getByLabelText(/Mobile Number/i), { target: { value: '  +1 555 0999  ' } })
    const saveBtn = screen.getByRole('button', { name: 'Save Changes' })
    fireEvent.click(saveBtn)
    fireEvent.click(saveBtn) // duplicate click while pending

    expect(api.put).toHaveBeenCalledTimes(1)
    expect(api.put).toHaveBeenCalledWith('/users/me', {
      name: 'Maya Lin-Chen',
      phone: '+1 555 0999',
    })

    resolveSave({ data: { ...PROFILE, name: 'Maya Lin-Chen', phone: '+1 555 0999' } })
    expect(await screen.findByText('Your profile has been updated.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Maya Lin-Chen' })).toBeInTheDocument()
    })
  })

  it('handles load error with retry and preserves form inputs on save error', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/users/me') {
        return Promise.reject({ response: { status: 500, data: { message: 'Profile service down' } } })
      }
      return Promise.resolve({ data: { unreadCount: 0, content: [] } })
    })

    renderProfile()
    expect(await screen.findByText('Profile service down')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/users/me') return Promise.resolve({ data: PROFILE })
      if (url === '/users/me/security-info') return Promise.resolve({ data: SEC_INFO })
      return Promise.resolve({ data: { unreadCount: 0, content: [] } })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Maya Lin' })).toBeInTheDocument()

    api.put.mockRejectedValueOnce({ response: { status: 500, data: { message: 'Save failed' } } })
    fireEvent.click(screen.getByRole('button', { name: 'Edit Profile' }))
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Maya Draft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }))
    expect(await screen.findByText('Save failed')).toBeInTheDocument()
    expect(screen.getByLabelText(/Full Name/i)).toHaveValue('Maya Draft')
  })
})
