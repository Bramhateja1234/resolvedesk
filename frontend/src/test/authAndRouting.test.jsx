import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { api } from '../api/client'
import { makeTestJwt, seedAuthSession } from './testUtils'
import { saveStoredAuth } from '../utils/auth'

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

describe('Authentication and Protected Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    window.history.pushState({}, '', '/login')
  })

  it('redirects unauthenticated or expired token users from protected routes to /login', () => {
    seedAuthSession({ role: 'CUSTOMER', expired: true })
    window.history.pushState({}, '', '/customer')

    render(<App />)

    expect(screen.getByRole('heading', { level: 2, name: /welcome back/i })).toBeInTheDocument()
  })

  it('redirects unauthenticated visitors on /customer/create, /customer/kb, and /customer/notifications to /login', () => {
    window.history.pushState({}, '', '/customer/create')

    const first = render(<App />)
    expect(screen.getByRole('heading', { level: 2, name: /welcome back/i })).toBeInTheDocument()
    first.unmount()

    window.history.pushState({}, '', '/customer/kb/1')
    const second = render(<App />)
    expect(screen.getByRole('heading', { level: 2, name: /welcome back/i })).toBeInTheDocument()
    second.unmount()

    window.history.pushState({}, '', '/customer/notifications')
    const third = render(<App />)
    expect(screen.getByRole('heading', { level: 2, name: /welcome back/i })).toBeInTheDocument()
    third.unmount()

    window.history.pushState({}, '', '/customer/ai-assistant')
    render(<App />)
    expect(screen.getByRole('heading', { level: 2, name: /welcome back/i })).toBeInTheDocument()
  })

  it('prevents AGENT from accessing /customer/ai-assistant and redirects to /unauthorized', () => {
    seedAuthSession({ role: 'AGENT' })
    window.history.pushState({}, '', '/customer/ai-assistant')

    render(<App />)

    expect(screen.getByRole('heading', { name: /access denied/i })).toBeInTheDocument()
  })

  it('prevents ADMIN from accessing /customer and renders not-found state for unknown customer routes', async () => {
    const user = userEvent.setup()
    seedAuthSession({ role: 'ADMIN' })
    window.history.pushState({}, '', '/customer')

    const adminView = render(<App />)
    expect(screen.getByRole('heading', { name: /access denied/i })).toBeInTheDocument()
    adminView.unmount()

    localStorage.clear()
    sessionStorage.clear()
    seedAuthSession({ userId: 10, name: 'Alice', email: 'alice@example.com', role: 'CUSTOMER' })
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 0 } })
      if (url === '/tickets/my/paged') {
        return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      }
      if (url === '/notifications/summary') {
        return Promise.resolve({ data: { totalCount: 0, unreadCount: 0, readCount: 0 } })
      }
      if (url === '/notifications') {
        return Promise.resolve({ data: { content: [], page: 0, size: 5, totalPages: 0, totalElements: 0 } })
      }
      return Promise.resolve({ data: [] })
    })
    window.history.pushState({}, '', '/customer/does-not-exist')

    render(<App />)
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Return to Dashboard' }))
    expect(await screen.findByText(/good morning, alice!/i)).toBeInTheDocument()
  })

  it('prevents CUSTOMER from accessing /admin and redirects to /unauthorized', () => {
    seedAuthSession({ role: 'CUSTOMER' })
    window.history.pushState({}, '', '/admin')

    render(<App />)

    expect(screen.getByRole('heading', { name: /access denied/i })).toBeInTheDocument()
  })

  it('validates login errors and redirects authenticated CUSTOMER to /customer', async () => {
    const user = userEvent.setup()
    api.post.mockRejectedValueOnce({
      response: { data: { message: 'Invalid email or password' } },
    })

    render(<App />)

    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com')
    await user.type(screen.getByLabelText(/password/i), 'wrongpass')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password')

    const token = makeTestJwt({ userId: 10, role: 'CUSTOMER' })
    api.post.mockResolvedValueOnce({
      data: { userId: 10, name: 'Alice', email: 'alice@example.com', role: 'CUSTOMER', token },
    })
    api.get.mockImplementation((url) => {
      if (url === '/dashboard/statistics') return Promise.resolve({ data: { totalTickets: 0 } })
      if (url === '/tickets/my/paged') {
        return Promise.resolve({ data: { content: [], page: 0, totalPages: 0, totalElements: 0 } })
      }
      if (url === '/categories') return Promise.resolve({ data: [] })
      return Promise.resolve({ data: [] })
    })

    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(
      await screen.findByText(/good morning, alice!/i, {}, { timeout: 5000 })
    ).toBeInTheDocument()
  })

  it('validates registration form name and password lengths before API submission', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/register')
    render(<App />)

    await user.type(screen.getByLabelText(/full name/i), 'A')
    await user.type(screen.getByLabelText(/email address/i), 'new@example.com')
    await user.type(screen.getByPlaceholderText(/minimum 8 characters/i), 'short')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Please enter your full name.')
    expect(api.post).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText(/full name/i))
    await user.type(screen.getByLabelText(/full name/i), 'Alice User')
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password must be at least 8 characters.'
    )
    expect(api.post).not.toHaveBeenCalled()
  })

  it('requires matching passwords and accepted terms before customer registration', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/register')
    render(<App />)

    await user.type(screen.getByLabelText(/full name/i), 'Alice User')
    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com')
    await user.type(screen.getByPlaceholderText(/minimum 8 characters/i), 'StrongPass123')
    await user.type(screen.getByLabelText(/confirm password/i), 'DifferentPass123')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords do not match.')
    expect(api.post).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText(/confirm password/i))
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass123')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Please accept the Terms and Conditions')
    expect(api.post).not.toHaveBeenCalled()
  })

  it('renders the public landing page for signed-out visitors', () => {
    window.history.pushState({}, '', '/')
    render(<App />)
    expect(screen.getByRole('heading', { name: /helping people\.\s*resolving faster\./i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^get started$/i })).toHaveAttribute('href', '/register')
  })

  it('stores remembered sessions persistently and unchecked sessions for the browser session', () => {
    const session = { token: makeTestJwt({ userId: 10, role: 'CUSTOMER' }), role: 'CUSTOMER' }

    saveStoredAuth(session, false)
    expect(localStorage.getItem('supportUser')).toBeNull()
    expect(JSON.parse(sessionStorage.getItem('supportUser'))).toEqual(session)

    saveStoredAuth(session, true)
    expect(sessionStorage.getItem('supportUser')).toBeNull()
    expect(JSON.parse(localStorage.getItem('supportUser'))).toEqual(session)
  })

  it('toggles password visibility and renders public navigation and footer', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/login')
    render(<App />)

    expect(screen.getByRole('navigation', { name: /public navigation/i })).toBeInTheDocument()
    expect(screen.getByText(/ResolveDesk\. All rights reserved\./i)).toBeInTheDocument()

    const passwordInput = screen.getByLabelText(/password/i)
    expect(passwordInput).toHaveAttribute('type', 'password')

    const toggleBtn = screen.getByRole('button', { name: /reveal secret input/i })
    await user.click(toggleBtn)
    expect(passwordInput).toHaveAttribute('type', 'text')

    await user.click(screen.getByRole('button', { name: /hide secret input/i }))
    expect(passwordInput).toHaveAttribute('type', 'password')
  })

  it('supports forgot password and reset password recovery flows', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValueOnce({
      data: { message: 'If the email exists, a reset link has been sent.' },
    })
    window.history.pushState({}, '', '/forgot-password')
    render(<App />)

    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com')
    await user.click(screen.getByRole('button', { name: /send reset link/i }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'If the email exists, a reset link has been sent.'
    )

    api.post.mockResolvedValueOnce({ data: { message: 'Password updated successfully.' } })
    window.history.pushState({}, '', '/reset-password/test-token-123')
    render(<App />)

    await user.type(screen.getByLabelText(/new password/i), 'NewStrongPass123')
    await user.click(screen.getByRole('button', { name: /update password/i }))

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/users/reset-password', {
        token: 'test-token-123',
        password: 'NewStrongPass123',
      })
    })
  })
})
