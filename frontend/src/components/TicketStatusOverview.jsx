import { EmptyState } from './ui/Feedback'

const SEGMENTS = [
  { key: 'openTickets', label: 'Open', className: 'ticket-status-chart__open' },
  { key: 'inProgressTickets', label: 'In progress', className: 'ticket-status-chart__progress' },
  { key: 'resolvedTickets', label: 'Resolved', className: 'ticket-status-chart__resolved' },
  { key: 'closedTickets', label: 'Closed', className: 'ticket-status-chart__closed' },
]

export function TicketStatusOverview({ stats }) {
  const values = SEGMENTS.map((segment) => ({
    ...segment,
    count: Math.max(0, Number(stats?.[segment.key]) || 0),
  }))
  const total = values.reduce((sum, segment) => sum + segment.count, 0)

  if (total === 0) {
    return (
      <section className="ticket-status-overview" aria-label="Ticket status overview">
        <h3>Ticket overview</h3>
        <EmptyState
          title="No ticket activity yet"
          description="Ticket status counts will appear here when the workspace has tickets."
        />
      </section>
    )
  }

  const gradient = values
    .map((segment, index) => {
      const countBefore = values
        .slice(0, index)
        .reduce((sum, previous) => sum + previous.count, 0)
      const start = (countBefore / total) * 100
      const end = ((countBefore + segment.count) / total) * 100
      return `var(--${segment.className}) ${start}% ${end}%`
    })
    .join(', ')

  return (
    <section className="ticket-status-overview" aria-label="Ticket status overview">
      <h3>Ticket overview</h3>
      <div className="ticket-status-chart">
        <div
          className="ticket-status-chart__ring"
          role="img"
          aria-label={`Ticket status distribution: ${values
            .map((segment) => `${segment.count} ${segment.label.toLowerCase()}`)
            .join(', ')}`}
          style={{ background: `conic-gradient(${gradient})` }}
        >
          <div className="ticket-status-chart__center">
            <strong>{total}</strong>
            <span>tickets</span>
          </div>
        </div>
        <ul className="ticket-status-chart__legend">
          {values.map((segment) => {
            const pct = total > 0 ? Math.round((segment.count / total) * 100) : 0
            return (
              <li key={segment.key}>
                <span className={`ticket-status-chart__dot ${segment.className}`} aria-hidden="true" />
                <span>{segment.label}</span>
                <span className="ticket-status-chart__pct">{pct}%</span>
                <strong>{segment.count}</strong>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
