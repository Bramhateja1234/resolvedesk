import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TicketStatusOverview } from '../components/TicketStatusOverview'

describe('TicketStatusOverview', () => {
  it('renders the distribution from the supplied dashboard totals', () => {
    render(
      <TicketStatusOverview
        stats={{
          openTickets: 2,
          inProgressTickets: 3,
          resolvedTickets: 4,
          closedTickets: 1,
        }}
      />
    )

    expect(screen.getByRole('img', { name: /2 open, 3 in progress, 4 resolved, 1 closed/i }))
      .toBeInTheDocument()
    expect(screen.getByText('10')).toBeInTheDocument()
  })

  it('shows a real empty state when there are no tickets to chart', () => {
    render(<TicketStatusOverview stats={{ openTickets: 0, resolvedTickets: 0 }} />)

    expect(screen.getByText('No ticket activity yet')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
