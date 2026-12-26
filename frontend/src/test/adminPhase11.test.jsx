import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { AdminProfilePage } from '../components/admin/AdminProfilePage'
import { AdminSettingsPage } from '../components/admin/AdminSettingsPage'
import { AdminSystemHealthPage } from '../components/admin/AdminSystemHealthPage'
import { ToastProvider } from '../components/ui/ToastProvider'
import { AuthProvider } from '../context/AuthContext'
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

const HEALTH_PAYLOAD = {
  overallStatus: 'UP',
  backend: {
    status: 'UP',
    uptimeSeconds: 7325,
    appVersion: '0.0.1-SNAPSHOT',
    activeProfiles: ['prod'],
    jvmName: 'OpenJDK 64-Bit Server VM',
    javaVersion: '25.0.3',
    heapUsedMb: 210,
    heapMaxMb: 1024,
    availableProcessors: 8,
    systemCpuLoadPercent: 18.4,
  },
  database: {
    status: 'UP',
    productName: 'MySQL',
    productVersion: '8.0.46',
    poolActive: 2,
    poolIdle: 8,
    poolTotal: 10,
    poolMax: 10,
    flywayStatus: 'Success',
    schemaVersion: '6',
  },
  api: { status: 'UP', dbCheckLatencyMs: 3 },
  ai: {
    status: 'NOT_CONFIGURED',
    configured: false,
    model: 'gpt-4o-mini',
    fallbackActive: true,
    totalCalls: 12,
    successfulCalls: 9,
    failedCalls: 1,
    fallbackCalls: 3,
    lastFailureError: 'TIMEOUT',
    lastFailureAt: '2026-12-21T09:00:00',
  },
  email: {
    status: 'NOT_CONFIGURED',
    smtpConfigured: false,
    lastDeliveryStatus: 'NOT_TRACKED',
  },
  security: { bootstrapAvailable: false, jwtStateless: true },
  checkedAt: '2026-12-21T11:20:00',
}

describe('Admin Phase 11 – System Health, Profile & Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 1, name: 'Elena Vance', email: 'elena@resolvedesk.test', role: 'ADMIN' })
  })

  it('renders sanitized System Health overview, refresh action, and error retry state', async () => {
    api.get.mockRejectedValueOnce({ response: { data: { message: 'Health endpoint unavailable' } } })
    render(
      <ToastProvider>
        <AdminSystemHealthPage />
      </ToastProvider>
    )

    expect(await screen.findByText('Health endpoint unavailable')).toBeInTheDocument()
    api.get.mockResolvedValueOnce({ data: HEALTH_PAYLOAD })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect((await screen.findAllByText('MySQL')).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('v6')).toBeInTheDocument()
    expect(screen.getByText('0.0.1-SNAPSHOT')).toBeInTheDocument()
    expect(screen.getByText('Locked (Admin Exists)')).toBeInTheDocument()
    expect(screen.getByText('2h 2m')).toBeInTheDocument()
    expect(screen.getByText(/TIMEOUT/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/jdbc:|OPENAI_API_KEY=\S/i)

    fireEvent.click(screen.getByRole('button', { name: 'Refresh Health' }))
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(3))
  })

  it('loads and updates Admin Profile while enforcing read-only email/role and password validation', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/users/me') {
        return Promise.resolve({
          data: {
            userId: 1,
            name: 'Elena Vance',
            email: 'elena@resolvedesk.test',
            phone: '+1 555 0100',
            role: 'ADMIN',
            active: true,
            createdAt: '2026-01-10T10:00:00',
          },
        })
      }
      return Promise.resolve({
        data: {
          lastLoginAt: '2026-12-21T08:00:00',
          accountActive: true,
          passwordChangeSupported: true,
          twoFactorSupported: false,
          sessionManagementSupported: false,
        },
      })
    })
    api.put.mockResolvedValue({
      data: {
        userId: 1,
        name: 'Elena K. Vance',
        email: 'elena@resolvedesk.test',
        phone: '+1 555 0199',
        role: 'ADMIN',
        active: true,
        createdAt: '2026-01-10T10:00:00',
      },
    })
    api.post.mockResolvedValue({ data: { message: 'Password changed successfully.' } })

    render(
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter>
            <AdminProfilePage />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    )

    expect(await screen.findByLabelText(/Email Address/i)).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Elena K. Vance' } })
    fireEvent.change(screen.getByLabelText(/Mobile \/ Phone/i), { target: { value: '+1 555 0199' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Profile' }))

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith('/users/me', {
        name: 'Elena K. Vance',
        phone: '+1 555 0199',
      })
    })
    expect(await screen.findByText('Profile updated successfully.')).toBeInTheDocument()

    // Weak password rejected client-side
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'OldPass!1' } })
    fireEvent.change(screen.getByLabelText(/^New Password/i), { target: { value: 'weak' } })
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'weak' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }))
    expect(await screen.findByText(/include uppercase, lowercase, and a number/i)).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()

    // Valid password change submits cleanly
    fireEvent.change(screen.getByLabelText(/^New Password/i), { target: { value: 'StrongPass!9' } })
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), { target: { value: 'StrongPass!9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/users/change-password', {
        currentPassword: 'OldPass!1',
        newPassword: 'StrongPass!9',
        confirmPassword: 'StrongPass!9',
      })
    })
    expect(await screen.findByText('Password changed successfully.')).toBeInTheDocument()
  })

  it('persists Admin Settings preferences and exposes read-only environment status without secret inputs', async () => {
    const onThemeChange = vi.fn()
    api.get.mockImplementation((url) => {
      if (url === '/users/me/preferences') {
        return Promise.resolve({
          data: {
            theme: 'LIGHT',
            language: 'en',
            timezone: 'UTC',
            dateFormat: 'YYYY-MM-DD',
            emailNotifications: true,
            inAppNotifications: true,
            ticketAssignmentAlerts: true,
            ticketStatusAlerts: true,
            systemAlerts: true,
            updatedAt: null,
          },
        })
      }
      if (url === '/admin/system-health') return Promise.resolve({ data: HEALTH_PAYLOAD })
      return Promise.resolve({
        data: { lastLoginAt: '2026-12-21T08:00:00', accountActive: true },
      })
    })
    api.put.mockImplementation((_url, body) =>
      Promise.resolve({ data: { ...body, updatedAt: '2026-12-21T11:30:00' } })
    )

    render(
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter>
            <AdminSettingsPage onThemeChange={onThemeChange} />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getAllByText('User-Specific')).toHaveLength(2)
    expect(screen.getByText('Global • Read-Only')).toBeInTheDocument()
    expect(document.querySelectorAll('input[type="password"]')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText(/Layout Theme/i), { target: { value: 'COMPACT' } })
    fireEvent.change(screen.getByLabelText(/Time Zone/i), { target: { value: 'Asia/Kolkata' } })
    fireEvent.change(screen.getByLabelText(/Date Format/i), { target: { value: 'DD/MM/YYYY' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Preferences' }))

    await waitFor(() => {
      expect(api.put).toHaveBeenCalledWith(
        '/users/me/preferences',
        expect.objectContaining({
          theme: 'COMPACT',
          timezone: 'Asia/Kolkata',
          dateFormat: 'DD/MM/YYYY',
        })
      )
    })
    expect(onThemeChange).toHaveBeenCalledWith('COMPACT')
    expect(await screen.findByText('Preferences saved to your account.')).toBeInTheDocument()
  })
})
