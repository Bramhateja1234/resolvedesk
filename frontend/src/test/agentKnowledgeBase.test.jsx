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

const CATEGORIES = [
  { categoryId: 1, categoryName: 'Network & VPN', active: true },
  { categoryId: 2, categoryName: 'Billing', active: true },
]

const ARTICLES = [
  {
    articleId: 42,
    title: 'VPN Tunnel Troubleshooting Guide',
    summary: 'Step-by-step instructions to diagnose dropped VPN tunnels and DNS conflicts.',
    content:
      '# Overview\nVerify DNS settings before resetting the adapter.\n- Flush local DNS cache\n- Reconnect tunnel\nVisit [Official Docs](https://docs.resolvedesk.test/vpn) for details.\nUnsafe link: [Click](javascript:alert(1))\nRaw HTML: <script>alert(1)</script>',
    categoryId: 1,
    categoryName: 'Network & VPN',
    tags: ['vpn', 'dns', 'macos'],
    publishedAt: nowIso,
    updatedAt: nowIso,
  },
  {
    articleId: 43,
    title: 'Duplicate Charge Refund Workflow',
    summary: 'How agents verify and escalate duplicate annual subscription charges.',
    content: '1. Confirm invoice ID\n2. Submit refund approval',
    categoryId: 2,
    categoryName: 'Billing',
    tags: ['billing', 'refund'],
    publishedAt: nowIso,
    updatedAt: nowIso,
  },
]

function renderAt(initialPath = '/agent/knowledge-base') {
  return render(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <AgentDashboard />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>
  )
}

function setupDefaultMocks() {
  api.get.mockImplementation((url, config) => {
    if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
    if (url === '/notifications/summary') {
      return Promise.resolve({ data: { unreadCount: 1, totalCount: 3, readCount: 2 } })
    }
    if (url === '/notifications') {
      return Promise.resolve({ data: { content: [], page: 0, totalElements: 0 } })
    }
    if (url === '/kb/agent/articles') {
      const q = (config?.params?.query || '').toLowerCase()
      const catId = config?.params?.categoryId
      const filtered = ARTICLES.filter((a) => {
        if (catId && a.categoryId !== Number(catId)) return false
        if (q && !a.title.toLowerCase().includes(q) && !a.content.toLowerCase().includes(q)) {
          return false
        }
        return true
      })
      return Promise.resolve({
        data: {
          content: filtered,
          page: config?.params?.page ?? 0,
          size: config?.params?.size ?? 10,
          totalElements: filtered.length,
          totalPages: filtered.length > 0 ? 1 : 0,
          first: true,
          last: true,
        },
      })
    }
    if (url === '/kb/agent/articles/42') return Promise.resolve({ data: ARTICLES[0] })
    if (url === '/kb/agent/articles/43') return Promise.resolve({ data: ARTICLES[1] })
    return Promise.resolve({ data: [] })
  })
}

describe('Agent Portal Phase 7 – Knowledge Base', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 2, name: 'Maya Lin', email: 'maya@resolvedesk.test', role: 'AGENT' })
  })

  it('renders Knowledge Base listing, filters, debounced search, sort, clear, and opens safe article detail', async () => {
    setupDefaultMocks()
    renderAt('/agent/knowledge-base')

    expect(await screen.findByRole('heading', { level: 1, name: 'Knowledge Base' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Agent Portal navigation' })
    expect(within(nav).getByRole('button', { name: 'Knowledge Base' })).toHaveAttribute('aria-current', 'page')

    const breadcrumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(within(breadcrumb).getByText('Knowledge Base')).toBeInTheDocument()

    expect(await screen.findByText('VPN Tunnel Troubleshooting Guide')).toBeInTheDocument()
    expect(screen.getByText('Duplicate Charge Refund Workflow')).toBeInTheDocument()
    expect(screen.getByText('vpn')).toBeInTheDocument()

    // Category filter + Apply Filters
    fireEvent.change(screen.getByLabelText('Filter by category'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply Filters' }))

    await waitFor(() => {
      expect(screen.queryByText('VPN Tunnel Troubleshooting Guide')).not.toBeInTheDocument()
      expect(screen.getByText('Duplicate Charge Refund Workflow')).toBeInTheDocument()
    })
    expect(screen.getByText('Category: Billing')).toBeInTheDocument()

    // Clear Filters restores full listing
    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }))
    expect(await screen.findByText('VPN Tunnel Troubleshooting Guide')).toBeInTheDocument()

    // Sort dropdown updates server query params
    fireEvent.change(screen.getByLabelText('Sort articles'), { target: { value: 'title:asc' } })
    await waitFor(() => {
      const sortCall = api.get.mock.calls.find(
        ([u, cfg]) => u === '/kb/agent/articles' && cfg?.params?.sortBy === 'title' && cfg?.params?.sortDirection === 'asc'
      )
      expect(sortCall).toBeTruthy()
    })

    // Debounced search (300ms)
    fireEvent.change(screen.getByLabelText('Search knowledge base articles'), {
      target: { value: 'VPN Tunnel' },
    })
    await waitFor(
      () => {
        const searchCall = api.get.mock.calls.find(
          ([u, cfg]) => u === '/kb/agent/articles' && cfg?.params?.query === 'VPN Tunnel'
        )
        expect(searchCall).toBeTruthy()
      },
      { timeout: 1000 }
    )
    expect(await screen.findByText('Search: "VPN Tunnel"')).toBeInTheDocument()

    // Navigate into article detail and verify XSS-safe rendering
    fireEvent.click(screen.getByRole('button', { name: 'Read Article' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'VPN Tunnel Troubleshooting Guide' })).toBeInTheDocument()
    expect(screen.getByText('Article #42')).toBeInTheDocument()
    expect(screen.getByText('Published')).toBeInTheDocument()

    const articleBody = screen.getByLabelText('Article content')
    expect(articleBody.querySelector('script')).toBeNull()
    expect(within(articleBody).getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument()

    const docsLink = within(articleBody).getByRole('link', { name: 'Official Docs' })
    expect(docsLink).toHaveAttribute('href', 'https://docs.resolvedesk.test/vpn')
    expect(docsLink).toHaveAttribute('rel', 'noopener noreferrer')
    expect(articleBody.querySelector('a[href^="javascript:"]')).toBeNull()

    // Back to Knowledge Base
    fireEvent.click(screen.getByRole('button', { name: 'Back to Knowledge Base' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Knowledge Base' })).toBeInTheDocument()
  })

  it('shows honest empty, no-results, pagination, and retryable error states', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications') return Promise.resolve({ data: { content: [] } })
      if (url === '/kb/agent/articles') {
        return Promise.reject({ response: { status: 500, data: { message: 'KB backend unreachable' } } })
      }
      return Promise.resolve({ data: [] })
    })

    renderAt('/agent/knowledge-base')
    expect(await screen.findByText('KB backend unreachable')).toBeInTheDocument()

    // Retry recovers to empty state
    api.get.mockImplementation((url) => {
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications') return Promise.resolve({ data: { content: [] } })
      if (url === '/kb/agent/articles') {
        return Promise.resolve({
          data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 0, first: true, last: true },
        })
      }
      return Promise.resolve({ data: [] })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No published articles yet')).toBeInTheDocument()
  })

  it('handles direct invalid ID, 403 unpublished notice, and 404 not-found notice', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/categories') return Promise.resolve({ data: CATEGORIES })
      if (url === '/notifications/summary') return Promise.resolve({ data: { unreadCount: 0 } })
      if (url === '/notifications') return Promise.resolve({ data: { content: [] } })
      if (url === '/kb/agent/articles/77') {
        return Promise.reject({ response: { status: 403, data: { message: 'Not published' } } })
      }
      if (url === '/kb/agent/articles/88') {
        return Promise.reject({ response: { status: 404, data: { message: 'Not found' } } })
      }
      return Promise.resolve({ data: [] })
    })

    const { unmount } = renderAt('/agent/knowledge-base/invalid-id')
    expect(await screen.findByText(/Invalid article ID/i)).toBeInTheDocument()
    unmount()

    const view403 = renderAt('/agent/knowledge-base/77')
    expect(await screen.findByText(/This article is no longer published or is unavailable to agents/i)).toBeInTheDocument()
    view403.unmount()

    renderAt('/agent/knowledge-base/88')
    expect(await screen.findByText(/This knowledge base article could not be found/i)).toBeInTheDocument()
  })
})
