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

const PREFS = {
  theme: 'LIGHT',
  language: 'en',
  timezone: 'UTC',
  dateFormat: 'YYYY-MM-DD',
  emailNotifications: true,
  inAppNotifications: true,
  ticketAssignmentAlerts: true,
  ticketStatusAlerts: true,
  systemAlerts: true,
  updatedAt: nowIso,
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

function renderSettings() {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/agent/settings']}>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

describe('Agent Portal Phase 11 – Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })
  })

  it('loads preferences, renders honest disclosures, supports cancel/save + compact theme, password change, and sign-out dialog', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/users/me/preferences') return Promise.resolve({ data: PREFS })
      if (url === '/users/me/security-info') return Promise.resolve({ data: SEC_INFO })
      if (url === '/notifications/agent/unread-count') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications/agent') return Promise.resolve({ data: { content: [] } })
      return Promise.resolve({ data: [] })
    })
    api.put.mockImplementation((url, body) => {
      if (url === '/users/me/preferences') {
        return Promise.resolve({ data: { ...body, updatedAt: nowIso } })
      }
      return Promise.resolve({ data: {} })
    })
    api.post.mockResolvedValue({ data: { message: 'Password changed successfully.' } })

    const { container } = renderSettings()

    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-current', 'page')
    within(nav).getAllByRole('button').forEach((btn) => {
      expect(btn).not.toHaveAttribute('aria-disabled')
    })

    // Honest disclosures present
    expect(screen.getByText(/Dark mode is not implemented/i)).toBeInTheDocument()
    expect(screen.getByText(/does not yet filter out alerts based on per-user mute flags/i)).toBeInTheDocument()
    expect(screen.getAllByText('Not supported in current release').length).toBeGreaterThanOrEqual(2)

    // Save disabled until dirty
    const saveBtn = screen.getByRole('button', { name: 'Save Preferences' })
    expect(saveBtn).toBeDisabled()

    // Change density and cancel restores LIGHT
    fireEvent.change(screen.getByLabelText(/Layout Density/i), { target: { value: 'COMPACT' } })
    expect(saveBtn).not.toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Changes' }))
    expect(screen.getByLabelText(/Layout Density/i)).toHaveValue('LIGHT')

    // Change density + timezone and save -> applies is-compact class
    fireEvent.change(screen.getByLabelText(/Layout Density/i), { target: { value: 'COMPACT' } })
    fireEvent.change(screen.getByLabelText(/Time Zone/i), { target: { value: 'Asia/Kolkata' } })
    fireEvent.click(saveBtn)
    expect(await screen.findByText('Preferences saved to your account.')).toBeInTheDocument()
    expect(api.put).toHaveBeenCalledWith('/users/me/preferences', {
      ...PREFS,
      theme: 'COMPACT',
      timezone: 'Asia/Kolkata',
      updatedAt: undefined,
    })
    await waitFor(() => {
      expect(container.querySelector('.agent-portal.is-compact')).not.toBeNull()
    })

    // Password change validation + valid submit
    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }))
    expect(await screen.findByText('Current password is required.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'AgentOld1!' } })
    fireEvent.change(screen.getByLabelText(/^New Password/i), { target: { value: 'weak' } })
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'weak' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }))
    expect(await screen.findByText(/New password must be 8–100 characters/i)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^New Password/i), { target: { value: 'AgentNew1!' } })
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'AgentNew1!' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }))
    expect(await screen.findByText('Password changed successfully.')).toBeInTheDocument()
    expect(screen.getByLabelText(/Current Password/i)).toHaveValue('')

    // Sign out opens confirmation dialog
    const signOutButtons = screen.getAllByRole('button', { name: 'Sign Out' })
    fireEvent.click(signOutButtons[signOutButtons.length - 1])
    expect(await screen.findByText('Sign out of ResolveDesk?')).toBeInTheDocument()
  })

  it('handles load error with retry cleanly', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/users/me/preferences') {
        return Promise.reject({ response: { status: 500, data: { message: 'Settings API offline' } } })
      }
      return Promise.resolve({ data: { unreadCount: 0, content: [] } })
    })

    renderSettings()
    expect(await screen.findByText('Settings API offline')).toBeInTheDocument()

    api.get.mockImplementation((url) => {
      if (url === '/users/me/preferences') return Promise.resolve({ data: PREFS })
      if (url === '/users/me/security-info') return Promise.resolve({ data: SEC_INFO })
      return Promise.resolve({ data: { unreadCount: 0, content: [] } })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: /Appearance & Locale/i })).toBeInTheDocument()
  })
})
