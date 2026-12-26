import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { ProfilePage } from '../components/ProfilePage'

vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client')
  return {
    ...actual,
    api: {
      get: vi.fn(),
    },
  }
})

describe('ProfilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows supported account fields and uses the existing password recovery flow', async () => {
    api.get.mockResolvedValue({
      data: {
        userId: 12,
        name: 'Jordan Lee',
        email: 'jordan@example.com',
        role: 'AGENT',
        phone: '+1 555 0100',
        active: true,
        createdAt: '2025-04-03T10:00:00',
      },
    })

    render(
      <MemoryRouter initialEntries={['/agent']}>
        <Routes>
          <Route path="/agent" element={<ProfilePage />} />
          <Route path="/forgot-password" element={<div>Password recovery</div>} />
        </Routes>
      </MemoryRouter>
    )

    expect(await screen.findAllByText('Jordan Lee')).toHaveLength(2)
    expect(screen.getAllByText('jordan@example.com')).toHaveLength(2)
    expect(screen.getByText('+1 555 0100')).toBeInTheDocument()
    expect(screen.getByText('AGENT')).toBeInTheDocument()
    expect(screen.queryByText(/Bearer|token/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByText('Password recovery')).toBeInTheDocument()
  })

  it('reports profile errors and allows retrying the request', async () => {
    api.get
      .mockRejectedValueOnce({ response: { data: { message: 'Profile unavailable' } } })
      .mockResolvedValueOnce({ data: { name: 'Casey', email: 'casey@example.com', role: 'CUSTOMER' } })

    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>
    )

    expect(await screen.findByText('Profile unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getAllByText('Casey')).toHaveLength(2))
    expect(api.get).toHaveBeenCalledTimes(2)
  })
})
