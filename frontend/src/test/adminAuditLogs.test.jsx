import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminAuditLogsPage } from '../components/admin/AdminAuditLogsPage'
import { ToastProvider } from '../components/ui/ToastProvider'

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
  },
  getApiError: (err, fallback) =>
    err?.response?.data?.message || err?.message || fallback,
}))

import { api } from '../api/client'

const SUMMARY = {
  totalEvents: 42,
  successfulEvents: 37,
  failedEvents: 5,
  uniqueActors: 8,
}

const LOGS = [
  {
    auditId: 901,
    actorUserId: 1,
    actorNameSnapshot: 'Elena Vance',
    actorRole: 'ADMIN',
    actionType: 'USER_ROLE_CHANGED',
    resourceType: 'USER',
    resourceId: '14',
    description: 'Updated role for Priya Nair',
    oldValue: 'CUSTOMER',
    newValue: 'AGENT',
    outcome: 'SUCCESS',
    ipAddress: '127.0.0.1',
    createdAt: new Date().toISOString(),
  },
  {
    auditId: 900,
    actorUserId: null,
    actorNameSnapshot: 'Anonymous',
    actorRole: 'ANONYMOUS',
    actionType: 'LOGIN_FAILED',
    resourceType: 'USER',
    resourceId: null,
    description: 'Failed login attempt for unrecognized account',
    oldValue: null,
    newValue: null,
    outcome: 'FAILURE',
    ipAddress: '127.0.0.1',
    createdAt: new Date(Date.now() - 3600000).toISOString(),
  },
]

function mockOk() {
  api.get.mockImplementation((url) => {
    if (url === '/audit-logs/summary') return Promise.resolve({ data: SUMMARY })
    if (url === '/audit-logs/paged') {
      return Promise.resolve({
        data: {
          content: LOGS,
          page: 0,
          size: 15,
          totalPages: 1,
          totalElements: 2,
        },
      })
    }
    if (url === '/audit-logs/export') {
      return Promise.resolve({ data: 'Audit ID,Timestamp\r\n901,2026-12-21T10:00:00' })
    }
    return Promise.resolve({ data: {} })
  })
}

function renderPage() {
  return render(
    <ToastProvider>
      <AdminAuditLogsPage />
    </ToastProvider>
  )
}

describe('AdminAuditLogsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-audit')
    window.URL.revokeObjectURL = vi.fn()
    HTMLAnchorElement.prototype.click = vi.fn()
  })

  it('renders KPI summary, immutable table, before/after diff modal, and policy note', async () => {
    mockOk()
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Audit Logs & Security Activity' })).toBeInTheDocument()
    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getByText('37')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
    expect(screen.getByText('8')).toBeInTheDocument()
    expect(screen.getByText(/Immutability & Privacy Notice/i)).toBeInTheDocument()

    const table = screen.getByRole('table')
    const roleRow = within(table).getByText('Elena Vance').closest('tr')
    fireEvent.click(within(roleRow).getByRole('button', { name: 'Details' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Previous Value')).toBeInTheDocument()
    expect(within(dialog).getByText('CUSTOMER')).toBeInTheDocument()
    expect(within(dialog).getByText('AGENT')).toBeInTheDocument()
    expect(within(dialog).getByText('127.0.0.1')).toBeInTheDocument()
  })

  it('filters by action/outcome, validates inverted date ranges, and exports CSV', async () => {
    mockOk()
    renderPage()
    await screen.findByRole('table')

    fireEvent.change(screen.getByLabelText('Filter by outcome'), { target: { value: 'FAILURE' } })
    await waitFor(() => {
      const calls = api.get.mock.calls.filter(([u]) => u === '/audit-logs/paged')
      expect(calls[calls.length - 1][1].params.outcome).toBe('FAILURE')
    })

    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/audit-logs/export',
        expect.objectContaining({ responseType: 'blob' })
      )
    })

    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-12-20' } })
    await waitFor(() => {
      const calls = api.get.mock.calls.filter(([u]) => u === '/audit-logs/paged')
      expect(calls[calls.length - 1][1].params.fromDate).toBe('2026-12-20')
    })
    const countBefore = api.get.mock.calls.filter(([u]) => u === '/audit-logs/paged').length
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-12-10' } })
    expect(await screen.findByText('Start date must be on or before end date.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    expect(api.get.mock.calls.filter(([u]) => u === '/audit-logs/paged').length).toBe(countBefore)
  })

  it('handles empty state and API error retry state cleanly', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/audit-logs/summary') return Promise.resolve({ data: SUMMARY })
      return Promise.resolve({ data: { content: [], page: 0, size: 15, totalPages: 0, totalElements: 0 } })
    })
    const { unmount } = renderPage()
    expect(await screen.findByText('No audit events recorded yet')).toBeInTheDocument()
    unmount()

    api.get.mockImplementation((url) => {
      if (url === '/audit-logs/summary') return Promise.reject({ message: 'offline' })
      return Promise.reject({ response: { data: { message: 'Audit service offline' } } })
    })
    renderPage()
    expect(await screen.findByText('Audit service offline')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(4)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})
