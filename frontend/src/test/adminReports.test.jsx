import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminReportsPage } from '../components/admin/AdminReportsPage'
import { ToastProvider } from '../components/ui/ToastProvider'

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
  },
  getApiError: (err, fallback) =>
    err?.response?.data?.message || err?.message || fallback,
}))

import { api } from '../api/client'

function buildSampleReport(reportType = 'TICKET_SUMMARY') {
  if (reportType === 'ASSIGNMENT') {
    return {
      reportType: 'ASSIGNMENT',
      title: 'Assignment Report',
      description: 'Persisted ticket assignment and reassignment audit records.',
      calculationDefinition: 'Queries ticket_assignments where assignedAt falls inside range.',
      fromDate: '2026-11-22',
      toDate: '2026-12-21',
      rangeDays: 30,
      generatedAt: '2026-12-21T10:15:00',
      totalRecords: 1,
      truncated: false,
      summaryMetrics: [
        { label: 'Assignments Recorded', value: '1', detail: 'Events with assignedAt in range' },
        { label: 'Reassigned', value: '1', detail: 'Marked REASSIGNED' },
      ],
      columns: [
        { key: 'assignmentId', label: 'Assignment ID' },
        { key: 'ticketId', label: 'Ticket ID' },
        { key: 'ticketSubject', label: 'Ticket Subject' },
        { key: 'agentName', label: 'Agent' },
        { key: 'assignmentStatus', label: 'Assignment Status' },
      ],
      rows: [
        {
          assignmentId: 44,
          ticketId: 109,
          ticketSubject: 'Invoice export error',
          agentName: 'Maya Lin',
          assignmentStatus: 'REASSIGNED',
        },
      ],
    }
  }
  return {
    reportType: 'TICKET_SUMMARY',
    title: 'Ticket Summary Report',
    description: 'Created vs. resolved ticket volume trend and cohort KPI snapshot.',
    calculationDefinition: 'Reuses Admin Analytics aggregation.',
    fromDate: '2026-11-22',
    toDate: '2026-12-21',
    rangeDays: 30,
    generatedAt: '2026-12-21T10:15:00',
    totalRecords: 2,
    truncated: false,
    summaryMetrics: [
      { label: 'Total Tickets (Created)', value: '12', detail: 'Tickets created in range' },
      { label: 'Resolution Rate', value: '58.3%', detail: '(Resolved + Closed) ÷ Total created cohort' },
    ],
    columns: [
      { key: 'date', label: 'Interval Start' },
      { key: 'label', label: 'Label' },
      { key: 'createdCount', label: 'Created Tickets' },
      { key: 'resolvedCount', label: 'Resolved Tickets' },
    ],
    rows: [
      { date: '2026-12-20', label: 'Dec 20', createdCount: 5, resolvedCount: 3 },
      { date: '2026-12-21', label: 'Dec 21', createdCount: 7, resolvedCount: 4 },
    ],
  }
}

function renderPage() {
  return render(
    <ToastProvider>
      <AdminReportsPage />
    </ToastProvider>
  )
}

describe('AdminReportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-report')
    window.URL.revokeObjectURL = vi.fn()
    HTMLAnchorElement.prototype.click = vi.fn()
  })

  it('renders catalogue of 7 reports, switches report type, and discloses non-persisted history', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/admin-reports') {
        return Promise.resolve({ data: buildSampleReport(config?.params?.reportType) })
      }
      return Promise.resolve({ data: {} })
    })

    renderPage()

    expect(await screen.findByRole('heading', { name: 'Reports & Exports' })).toBeInTheDocument()
    const catalogue = screen.getByRole('group', { name: 'Report catalogue' })
    expect(within(catalogue).getAllByRole('button').length).toBe(7)
    expect(screen.getByText('58.3%')).toBeInTheDocument()
    expect(screen.getByText(/Report generation history is not currently stored/i)).toBeInTheDocument()

    // Switch to Assignment Report
    fireEvent.click(within(catalogue).getByRole('button', { name: /Assignment Report/i }))
    expect(await screen.findByRole('heading', { name: 'Assignment Report' })).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Invoice export error')).toBeInTheDocument()
    expect(within(table).getByText('Maya Lin')).toBeInTheDocument()
  })

  it('supports Today/7/30/90 presets, blocks inverted date ranges, and exports CSV & JSON', async () => {
    api.get.mockImplementation((url, config) => {
      if (url === '/dashboard/admin-reports/export') {
        const isJson = config?.params?.format === 'json'
        return Promise.resolve({
          data: isJson ? JSON.stringify({ reportType: 'TICKET_SUMMARY' }) : 'Col1,Col2\r\n1,2',
        })
      }
      return Promise.resolve({ data: buildSampleReport(config?.params?.reportType) })
    })

    renderPage()
    await screen.findByText('58.3%')

    // Trigger CSV export
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/dashboard/admin-reports/export',
        expect.objectContaining({
          responseType: 'blob',
          params: expect.objectContaining({ reportType: 'TICKET_SUMMARY', format: 'csv' }),
        })
      )
    })

    // Trigger JSON export
    fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }))
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        '/dashboard/admin-reports/export',
        expect.objectContaining({
          responseType: 'blob',
          params: expect.objectContaining({ reportType: 'TICKET_SUMMARY', format: 'json' }),
        })
      )
    })

    // Switch to Today preset
    fireEvent.change(screen.getByLabelText('Date Range'), { target: { value: '1' } })
    await waitFor(() => {
      const reportCalls = api.get.mock.calls.filter(([u]) => u === '/dashboard/admin-reports')
      const last = reportCalls[reportCalls.length - 1][1].params
      expect(last.fromDate).toBe(last.toDate)
    })

    // Inverted range stops new requests and disables export buttons
    const countBefore = api.get.mock.calls.filter(([u]) => u === '/dashboard/admin-reports').length
    fireEvent.change(screen.getByLabelText('End Date'), { target: { value: '2020-01-01' } })
    expect(await screen.findByText('Start date must be on or before end date.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Export JSON' })).toBeDisabled()
    const countAfter = api.get.mock.calls.filter(([u]) => u === '/dashboard/admin-reports').length
    expect(countAfter).toBe(countBefore)
  })

  it('shows honest empty state and API error retry state', async () => {
    api.get.mockResolvedValueOnce({
      data: {
        ...buildSampleReport('TICKET_SUMMARY'),
        totalRecords: 0,
        rows: [],
      },
    })

    const { unmount } = renderPage()
    expect(await screen.findByText('No records in selected date range')).toBeInTheDocument()
    unmount()

    api.get.mockRejectedValueOnce({ response: { data: { message: 'Reports endpoint unavailable' } } })
    renderPage()
    expect(await screen.findByText('Reports endpoint unavailable')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})
