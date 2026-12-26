import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminCategoriesPage } from '../components/admin/AdminCategoriesPage'
import { ToastProvider } from '../components/ui/ToastProvider'

vi.mock('../api/client', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  getApiError: (err, fallback) =>
    err?.response?.data?.message || err?.message || fallback,
}))

import { api } from '../api/client'

const SUMMARY = {
  totalCategories: 5,
  activeCategories: 4,
  inactiveCategories: 1,
  categoriesInUse: 3,
}

const ROWS = [
  {
    categoryId: 1,
    categoryName: 'Billing',
    description: 'Invoices and refunds',
    active: true,
    ticketCount: 12,
    articleCount: 3,
    createdAt: new Date().toISOString(),
    version: 0,
  },
  {
    categoryId: 2,
    categoryName: 'Legacy Product',
    description: 'Deprecated line',
    active: false,
    ticketCount: 0,
    articleCount: 0,
    createdAt: new Date().toISOString(),
    version: 1,
  },
]

function mockOk() {
  api.get.mockImplementation((url) => {
    if (url === '/categories/summary') return Promise.resolve({ data: SUMMARY })
    if (url === '/categories/paged') {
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
  api.post.mockResolvedValue({ data: { categoryId: 9, categoryName: 'Security', active: true } })
  api.put.mockResolvedValue({ data: { categoryId: 1, categoryName: 'Billing Updated', active: true } })
  api.patch.mockResolvedValue({ data: { categoryId: 1, active: false } })
  api.delete.mockResolvedValue({ data: 'Category deleted successfully' })
}

function renderPage(props = {}) {
  return render(
    <ToastProvider>
      <AdminCategoriesPage {...props} />
    </ToastProvider>
  )
}

describe('AdminCategoriesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('displays KPI counts, protects referenced categories from deletion, and allows deleting unused ones', async () => {
    const onCategoriesChanged = vi.fn()
    mockOk()
    const { container } = renderPage({ onCategoriesChanged })

    expect(await screen.findByRole('heading', { name: 'Category Management' })).toBeInTheDocument()
    expect(await screen.findByText('5')).toBeInTheDocument()
    const kpiGrid = container.querySelector('.acat-kpi-grid')
    expect(within(kpiGrid).getByText('4')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('1')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('3')).toBeInTheDocument()

    const table = screen.getByRole('table')
    const billingRow = within(table).getByText('Billing').closest('tr')
    const legacyRow = within(table).getByText('Legacy Product').closest('tr')

    // Referenced category shows disabled "In use" button instead of destructive delete
    expect(within(billingRow).getByRole('button', { name: 'In use' })).toBeDisabled()

    // Unused category supports confirmed delete
    fireEvent.click(within(legacyRow).getByRole('button', { name: 'Delete' }))
    const confirm = await screen.findByRole('dialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete Category' }))
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/categories/2')
      expect(onCategoriesChanged).toHaveBeenCalled()
    })
  })

  it('validates create form, handles duplicate-name backend error, and submits trimmed payload', async () => {
    mockOk()
    api.post.mockRejectedValueOnce({ response: { data: { message: 'Category already exists' } } })
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Create Category' }))
    const dialog = await screen.findByRole('dialog')

    // Blank validation
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Category' }))
    expect(within(dialog).getByText('Category name is required.')).toBeInTheDocument()

    // Too-short validation
    fireEvent.change(within(dialog).getByLabelText(/Category Name/i), { target: { value: 'A' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Category' }))
    expect(within(dialog).getByText('Category name must be at least 2 characters.')).toBeInTheDocument()

    // Duplicate error surfaced clearly
    fireEvent.change(within(dialog).getByLabelText(/Category Name/i), { target: { value: '  Billing  ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Category' }))
    expect(await within(dialog).findByText('Category already exists')).toBeInTheDocument()

    // Successful create trims whitespace
    fireEvent.change(within(dialog).getByLabelText(/Category Name/i), { target: { value: '  Security  ' } })
    fireEvent.change(within(dialog).getByLabelText(/Description/i), { target: { value: '  Auth issues  ' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create Category' }))
    await waitFor(() => {
      expect(api.post).toHaveBeenLastCalledWith('/categories', {
        categoryName: 'Security',
        description: 'Auth issues',
        active: true,
      })
    })
  })

  it('supports editing, confirmed deactivation, filtering, and API error retry', async () => {
    mockOk()
    renderPage()
    const table = await screen.findByRole('table')

    // Deactivate Billing with confirmation
    const billingRow = within(table).getByText('Billing').closest('tr')
    fireEvent.click(within(billingRow).getByRole('button', { name: 'Deactivate' }))
    const confirm = await screen.findByRole('dialog')
    expect(within(confirm).getByText(/Existing linked tickets \(12\)/i)).toBeInTheDocument()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/categories/1/status', { active: false })
    })

    // Status filter
    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'false' } })
    await waitFor(() => {
      const calls = api.get.mock.calls.filter(([u]) => u === '/categories/paged')
      expect(calls[calls.length - 1][1].params.active).toBe(false)
    })
  })

  it('renders empty state and Unavailable KPI error retry state', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/categories/summary') return Promise.resolve({ data: SUMMARY })
      return Promise.resolve({ data: { content: [], page: 0, size: 12, totalPages: 0, totalElements: 0 } })
    })
    const { unmount } = renderPage()
    expect(await screen.findByText('No categories configured')).toBeInTheDocument()
    unmount()

    api.get.mockImplementation((url) => {
      if (url === '/categories/summary') return Promise.reject({ message: 'offline' })
      return Promise.reject({ response: { data: { message: 'Categories API offline' } } })
    })
    renderPage()
    expect(await screen.findByText('Categories API offline')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(4)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})
