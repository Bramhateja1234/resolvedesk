import { AgentMyTicketsPage } from './AgentMyTicketsPage'

/**
 * Agent Portal Phase 5: Assigned Tickets.
 * Reuses the Phase 2 AgentMyTicketsPage component backed by the existing
 * JWT-scoped GET /api/tickets/agent/my-tickets and GET /api/dashboard/statistics APIs
 * with zero duplicate APIs, DTOs, or table/filter logic.
 */
export function AgentAssignedTicketsPage({
  categories = [],
  refreshVersion = 0,
  onViewTicket,
  initialCustomerId = null,
  initialCustomerName = '',
  onClearCustomerFilter,
}) {
  return (
    <AgentMyTicketsPage
      variant="assigned"
      categories={categories}
      refreshVersion={refreshVersion}
      onViewTicket={onViewTicket}
      initialCustomerId={initialCustomerId}
      initialCustomerName={initialCustomerName}
      onClearCustomerFilter={onClearCustomerFilter}
    />
  )
}
