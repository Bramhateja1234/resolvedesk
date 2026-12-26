import { PriorityBadge, SentimentBadge, StatusBadge } from './ui/Feedback'

const COLUMNS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']

export function TicketKanbanBoard({ tickets, showSentiment = false, onSelectTicket }) {
  return (
    <div className="kanban-board">
      {COLUMNS.map((columnStatus) => {
        const items = tickets.filter((t) => t.status === columnStatus)
        return (
          <section key={columnStatus} className="kanban-column">
            <header className="kanban-column-header">
              <StatusBadge status={columnStatus} />
              <span className="kanban-count">{items.length}</span>
            </header>
            <div className="kanban-cards">
              {items.length === 0 ? (
                <p className="ui-field-helper" style={{ textAlign: 'center', padding: '16px 4px' }}>
                  No tickets
                </p>
              ) : (
                items.map((ticket) => (
                  <button
                    key={ticket.ticketId}
                    type="button"
                    className="kanban-card"
                    onClick={() => onSelectTicket(ticket.ticketId)}
                  >
                    <div className="kanban-card-top">
                      <span>#{ticket.ticketId}</span>
                      <PriorityBadge priority={ticket.priority} />
                    </div>
                    <strong>{ticket.subject}</strong>
                    {showSentiment && ticket.sentiment && (
                      <div>
                        <SentimentBadge sentiment={ticket.sentiment} />
                      </div>
                    )}
                    <div className="kanban-card-meta">
                      <span className="meta-chip">{ticket.categoryName || 'Uncategorized'}</span>
                      <span>
                        {ticket.assignedAgentName
                          ? `Agent: ${ticket.assignedAgentName}`
                          : 'Unassigned'}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
