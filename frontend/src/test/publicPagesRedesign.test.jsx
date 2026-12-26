import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { api } from '../api/client'
import { makeTestJwt } from './testUtils'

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

describe('Public Website Redesign – Home, Login & Register', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('renders complete Home page sections, navigation links, and mobile menu toggle', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/')
    render(<App />)

    expect(
      screen.getByRole('heading', { level: 1, name: /helping people\.\s*resolving faster\./i })
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^get started$/i })).toHaveAttribute('href', '/register')
    expect(screen.getByRole('link', { name: /explore features/i })).toHaveAttribute('href', '#features')

    // 3 role overview cards
    const rolesSection = screen.getByRole('region', { name: /resolvedesk workspaces/i })
    expect(within(rolesSection).getByRole('heading', { name: 'Customer' })).toBeInTheDocument()
    expect(within(rolesSection).getByRole('heading', { name: 'Agent' })).toBeInTheDocument()
    expect(within(rolesSection).getByRole('heading', { name: 'Admin' })).toBeInTheDocument()

    // 6 feature cards, 5-step workflow, Why ResolveDesk, FAQ, Contact, Footer
    expect(screen.getByRole('heading', { name: 'Powerful Features' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Ticket Management' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'AI Assistant' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Knowledge Base' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Analytics and Reports' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Agent Assignment' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'How It Works' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Why ResolveDesk?' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Frequently Asked Questions' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Contact Us' })).toBeInTheDocument()

    // Minimal footer: copyright text only (no logo, brand, tagline, or links)
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).queryByRole('navigation')).not.toBeInTheDocument()
    expect(within(footer).queryAllByRole('link')).toHaveLength(0)
    expect(footer).toHaveTextContent(/^© 2026 ResolveDesk\. All rights reserved\.$/)

    // Mobile menu toggles aria-expanded
    const toggle = screen.getByRole('button', { name: /open navigation menu/i })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(screen.getByRole('button', { name: /close navigation menu/i })).toHaveAttribute(
      'aria-expanded',
      'true'
    )
  })

  it('supports Login role selection, query param preselection, validation, keyboard navigation, and role mismatch rejection', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/login?role=AGENT')
    render(<App />)

    const agentRadio = screen.getByRole('radio', { name: /agent/i })
    expect(agentRadio).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: /sign in as agent/i })).toBeInTheDocument()

    // ArrowRight moves selection to Admin
    agentRadio.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: /admin/i })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: /sign in as admin/i })).toBeInTheDocument()

    // Invalid email validation before API call
    await user.type(screen.getByLabelText(/email address/i), 'bad-email')
    await user.type(screen.getByLabelText(/password/i), 'Secret1!')
    await user.click(screen.getByRole('button', { name: /sign in as admin/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Please enter a valid email address.')
    expect(api.post).not.toHaveBeenCalled()

    // Role mismatch rejected by backend (403) -> no session stored
    api.post.mockRejectedValueOnce({
      response: {
        status: 403,
        data: { message: 'This account is not authorized for the Admin workspace.' },
      },
    })
    await user.clear(screen.getByLabelText(/email address/i))
    await user.type(screen.getByLabelText(/email address/i), 'customer@resolvedesk.test')
    await user.click(screen.getByRole('button', { name: /sign in as admin/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('not authorized for the Admin workspace')
    expect(api.post).toHaveBeenCalledWith('/users/login', {
      email: 'customer@resolvedesk.test',
      password: 'Secret1!',
      expectedRole: 'ADMIN',
    })
    expect(localStorage.getItem('supportUser')).toBeNull()

    // Client-side defense: mismatched server role never saves session
    api.post.mockResolvedValueOnce({
      data: {
        userId: 9,
        name: 'Cust',
        email: 'customer@resolvedesk.test',
        role: 'CUSTOMER',
        token: makeTestJwt({ userId: 9, role: 'CUSTOMER' }),
      },
    })
    await user.click(screen.getByRole('button', { name: /sign in as admin/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/not authorized for the Admin workspace/i)
    expect(localStorage.getItem('supportUser')).toBeNull()
  })

  it('sends Customer-only registration payload without role field and displays password strength', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValueOnce({
      data: {
        userId: 15,
        name: 'New Customer',
        email: 'new@resolvedesk.test',
        role: 'CUSTOMER',
        token: makeTestJwt({ userId: 15, role: 'CUSTOMER' }),
      },
    })
    window.history.pushState({}, '', '/register')
    render(<App />)

    await user.type(screen.getByLabelText(/full name/i), 'New Customer')
    await user.type(screen.getByLabelText(/email address/i), 'new@resolvedesk.test')
    await user.type(screen.getByLabelText(/phone number/i), '+1 555 0100')
    await user.type(screen.getByPlaceholderText(/minimum 8 characters/i), 'StrongPass1!')
    expect(screen.getByText('Strong')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/confirm password/i), 'StrongPass1!')
    await user.click(screen.getByLabelText(/terms and conditions/i))
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(api.post).toHaveBeenCalledWith('/users/register', {
      name: 'New Customer',
      email: 'new@resolvedesk.test',
      phone: '+1 555 0100',
      password: 'StrongPass1!',
    })
    expect(
      await screen.findByRole('navigation', { name: /customer portal navigation/i })
    ).toBeInTheDocument()
  })

  it('renders only the centered copyright notice in the site footer across all public and auth routes', () => {
    for (const route of ['/', '/login', '/register', '/forgot-password', '/reset-password/sample-token', '/unauthorized']) {
      window.history.pushState({}, '', route)
      const { container, unmount } = render(<App />)
      const footers = container.querySelectorAll('footer.public-footer, footer.auth-footer')
      expect(footers).toHaveLength(1)
      const footer = footers[0]
      expect(within(footer).queryByRole('navigation')).not.toBeInTheDocument()
      expect(within(footer).queryAllByRole('link')).toHaveLength(0)
      expect(footer).toHaveTextContent(/^© 2026 ResolveDesk\. All rights reserved\.$/)
      unmount()
    }
  })
})
