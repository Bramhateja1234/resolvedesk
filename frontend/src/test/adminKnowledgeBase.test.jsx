import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminKnowledgeBasePage } from '../components/admin/AdminKnowledgeBasePage'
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
  totalArticles: 4,
  publishedArticles: 3,
  draftArticles: 1,
}

const CATEGORIES = [
  { categoryId: 1, categoryName: 'Billing', active: true },
  { categoryId: 2, categoryName: 'Legacy', active: false },
]

const ARTICLES = [
  {
    articleId: 10,
    title: 'How to download invoices',
    content: 'Open Billing and select Download PDF. <script>alert("xss")</script>',
    categoryId: 1,
    categoryName: 'Billing',
    categoryActive: true,
    tags: 'billing, invoice',
    published: true,
    authorName: 'Elena Vance',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    version: 2,
  },
  {
    articleId: 11,
    title: 'Legacy Desktop FAQ',
    content: 'Historical troubleshooting steps kept for reference.',
    categoryId: 2,
    categoryName: 'Legacy',
    categoryActive: false,
    tags: 'desktop',
    published: false,
    authorName: 'Elena Vance',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    version: 1,
  },
]

function mockOk() {
  api.get.mockImplementation((url) => {
    if (url === '/kb/summary') return Promise.resolve({ data: SUMMARY })
    if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
    if (url === '/kb') {
      return Promise.resolve({
        data: {
          content: ARTICLES,
          page: 0,
          size: 12,
          totalPages: 1,
          totalElements: 2,
        },
      })
    }
    return Promise.resolve({ data: {} })
  })
  api.post.mockResolvedValue({ data: { articleId: 12, title: 'New Guide', published: false } })
  api.put.mockResolvedValue({ data: { articleId: 11, title: 'Legacy Desktop FAQ', published: false } })
  api.patch.mockResolvedValue({ data: { articleId: 11, published: true } })
  api.delete.mockResolvedValue({ data: 'Knowledge article deleted successfully' })
}

function renderPage() {
  return render(
    <ToastProvider>
      <AdminKnowledgeBasePage categories={CATEGORIES} />
    </ToastProvider>
  )
}

describe('AdminKnowledgeBasePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('displays real summary KPIs, renders XSS strings safely as text in preview, and toggles publish/unpublish', async () => {
    mockOk()
    const { container } = renderPage()

    expect(await screen.findByRole('heading', { name: 'Knowledge Base Management' })).toBeInTheDocument()
    const kpiGrid = container.querySelector('.akb-kpi-grid')
    expect(await within(kpiGrid).findByText('4')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('3')).toBeInTheDocument()
    expect(within(kpiGrid).getByText('1')).toBeInTheDocument()

    // Preview XSS safety: <script> renders literally as text, never injected as a <script> DOM tag
    const table = screen.getByRole('table')
    const invoiceRow = within(table).getByText('How to download invoices').closest('tr')
    fireEvent.click(within(invoiceRow).getByRole('button', { name: 'Preview' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/<script>alert\("xss"\)<\/script>/)).toBeInTheDocument()
    expect(dialog.querySelector('script')).toBeNull()
    fireEvent.click(within(dialog.querySelector('.akb-form-actions')).getByRole('button', { name: 'Close' }))

    // Publish draft directly
    const draftRow = within(table).getByText('Legacy Desktop FAQ').closest('tr')
    fireEvent.click(within(draftRow).getByRole('button', { name: 'Publish' }))
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/kb/11/publish', null, { params: { published: true } })
    })
  })

  it('validates create article, restricts new articles to active categories, and saves draft cleanly', async () => {
    mockOk()
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Create Article' }))
    const dialog = await screen.findByRole('dialog')

    // Inactive category excluded from create dropdown
    const catSelect = within(dialog).getByLabelText(/Category/i)
    expect(within(catSelect).queryByRole('option', { name: /Legacy/i })).not.toBeInTheDocument()
    expect(within(catSelect).getByRole('option', { name: 'Billing' })).toBeInTheDocument()

    // Validation error
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save as Draft' }))
    expect(within(dialog).getByText('Article title is required.')).toBeInTheDocument()

    // Submit trimmed draft
    fireEvent.change(within(dialog).getByLabelText(/Article Title/i), { target: { value: '  New Guide  ' } })
    fireEvent.change(within(dialog).getByLabelText(/Article Content/i), { target: { value: '  Helpful step by step instructions.  ' } })
    fireEvent.change(within(dialog).getByLabelText(/Tags/i), { target: { value: '  guide, setup  ' } })
    fireEvent.change(catSelect, { target: { value: '1' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save as Draft' }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/kb', {
        title: 'New Guide',
        content: 'Helpful step by step instructions.',
        categoryId: 1,
        tags: 'guide, setup',
        published: false,
        version: null,
      })
    })
  })

  it('keeps existing deactivated category visible during edit and confirms delete', async () => {
    mockOk()
    renderPage()
    const table = await screen.findByRole('table')
    const draftRow = within(table).getByText('Legacy Desktop FAQ').closest('tr')

    fireEvent.click(within(draftRow).getByRole('button', { name: 'Edit' }))
    const editDialog = await screen.findByRole('dialog')
    const catSelect = within(editDialog).getByLabelText(/Category/i)
    expect(within(catSelect).getByRole('option', { name: /Legacy \(Inactive — current\)/i })).toBeInTheDocument()
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Cancel' }))

    fireEvent.click(within(draftRow).getByRole('button', { name: 'Delete' }))
    const confirm = await screen.findByRole('dialog')
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete Article' }))
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/kb/11')
    })
  })

  it('renders empty state and Unavailable KPI error retry state', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/kb/summary') return Promise.resolve({ data: SUMMARY })
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      return Promise.resolve({ data: { content: [], page: 0, size: 12, totalPages: 0, totalElements: 0 } })
    })
    const { unmount } = renderPage()
    expect(await screen.findByText('No knowledge base articles yet')).toBeInTheDocument()
    unmount()

    api.get.mockImplementation((url) => {
      if (url === '/kb/summary') return Promise.reject({ message: 'offline' })
      if (url === '/categories') return Promise.resolve({ data: [] })
      return Promise.reject({ response: { data: { message: 'Knowledge Base API offline' } } })
    })
    renderPage()
    expect(await screen.findByText('Knowledge Base API offline')).toBeInTheDocument()
    expect(screen.getAllByText('Unavailable').length).toBe(3)
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})
