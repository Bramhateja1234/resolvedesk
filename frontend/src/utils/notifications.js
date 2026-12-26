export function formatRelativeTime(value) {
  if (!value) return 'Recently'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const diffMins = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000))
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d ago`
  return date.toLocaleDateString()
}

export function buildTicketNotifications(tickets = [], role = 'CUSTOMER') {
  const normalizedRole = String(role || 'CUSTOMER').toUpperCase()
  const items = []

  for (const ticket of tickets) {
    const timestamp = ticket.updatedAt || ticket.resolvedAt || ticket.closedAt || ticket.createdAt
    const status = String(ticket.status || 'OPEN').toUpperCase()
    const priority = String(ticket.priority || 'MEDIUM').toUpperCase()

    if (status === 'RESOLVED') {
      items.push({
        id: `ticket-${ticket.ticketId}-resolved-${timestamp || ''}`,
        ticketId: ticket.ticketId,
        tone: 'success',
        title: `Ticket #${ticket.ticketId} has been resolved`,
        description: ticket.subject,
        timestamp,
      })
    } else if (status === 'CLOSED') {
      items.push({
        id: `ticket-${ticket.ticketId}-closed-${timestamp || ''}`,
        ticketId: ticket.ticketId,
        tone: 'neutral',
        title: `Ticket #${ticket.ticketId} was closed`,
        description: ticket.subject,
        timestamp,
      })
    } else if (status === 'IN_PROGRESS' && ticket.assignedAgentName) {
      items.push({
        id: `ticket-${ticket.ticketId}-progress-${timestamp || ''}`,
        ticketId: ticket.ticketId,
        tone: 'info',
        title:
          normalizedRole === 'CUSTOMER'
            ? `${ticket.assignedAgentName} is working on #${ticket.ticketId}`
            : `Active ticket #${ticket.ticketId} in progress`,
        description: ticket.subject,
        timestamp,
      })
    } else if (priority === 'CRITICAL' || priority === 'URGENT' || priority === 'HIGH') {
      items.push({
        id: `ticket-${ticket.ticketId}-priority-${timestamp || ''}`,
        ticketId: ticket.ticketId,
        tone: 'warning',
        title: `${priority} priority ticket #${ticket.ticketId}`,
        description: ticket.subject,
        timestamp,
      })
    } else {
      items.push({
        id: `ticket-${ticket.ticketId}-open-${timestamp || ''}`,
        ticketId: ticket.ticketId,
        tone: 'brand',
        title:
          normalizedRole === 'CUSTOMER'
            ? `Ticket #${ticket.ticketId} submitted`
            : `New ticket #${ticket.ticketId} requires attention`,
        description: ticket.subject,
        timestamp,
      })
    }
  }

  return items
    .sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0
      return tb - ta
    })
    .slice(0, 20)
}

export function getReadNotificationIds(userId) {
  if (!userId) return []
  try {
    const raw = localStorage.getItem(`resolvedesk_read_notifications_${userId}`)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveReadNotificationIds(userId, ids) {
  if (!userId) return
  try {
    localStorage.setItem(`resolvedesk_read_notifications_${userId}`, JSON.stringify(ids))
  } catch {
    // Ignore storage quota errors cleanly
  }
}
