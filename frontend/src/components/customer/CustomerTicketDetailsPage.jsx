import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, EmptyState, LoadingState } from '../ui/Feedback'
import { Input } from '../ui/FormControls'
import {
  IconAlert,
  IconBolt,
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconFileText,
  IconMail,
  IconRefresh,
  IconSend,
  IconStar,
  IconTicket,
} from '../ui/Icons'
import { ConfirmDialog } from '../ui/Overlay'
import { useToast } from '../ui/useToast'

const STATUS_BADGE_MAP = {
  OPEN: { label: 'Open', className: 'cp-mt-status--open' },
  IN_PROGRESS: { label: 'In Progress', className: 'cp-mt-status--progress' },
  RESOLVED: { label: 'Resolved', className: 'cp-mt-status--resolved' },
  CLOSED: { label: 'Closed', className: 'cp-mt-status--closed' },
}

const PRIORITY_BADGE_MAP = {
  LOW: { label: 'Low', className: 'cp-mt-priority--low' },
  MEDIUM: { label: 'Medium', className: 'cp-mt-priority--medium' },
  HIGH: { label: 'High', className: 'cp-mt-priority--high' },
  URGENT: { label: 'Urgent', className: 'cp-mt-priority--urgent' },
  CRITICAL: { label: 'Critical', className: 'cp-mt-priority--urgent' },
}

function formatDateTime(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getInitials(name, fallback = 'U') {
  const cleaned = String(name || '').trim()
  if (!cleaned) return fallback
  const parts = cleaned.split(/\s+/)
  if (parts.length === 1) return parts[0][0].toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

function getRoleDisplay(authorRole) {
  const key = String(authorRole || 'CUSTOMER').toUpperCase()
  if (key === 'ADMIN') return { label: 'Administrator', isStaff: true }
  if (key === 'AGENT') return { label: 'Support Agent', isStaff: true }
  return { label: 'Customer', isStaff: false }
}

function buildLifecycleTimeline(ticket, safeComments) {
  if (!ticket) return []
  const events = []

  if (ticket.createdAt) {
    events.push({
      id: `created-${ticket.ticketId}`,
      title: 'Ticket created',
      detail: `Submitted as #${ticket.ticketId}`,
      timestamp: ticket.createdAt,
    })
  }

  for (const item of safeComments) {
    const type = String(item.commentType || 'PUBLIC').toUpperCase()
    if (type === 'FEEDBACK') {
      if (item.createdAt) {
        events.push({
          id: `feedback-${item.commentId}`,
          title: 'Feedback submitted',
          detail: item.rating ? `Rated ${item.rating}/5` : 'Customer feedback recorded',
          timestamp: item.createdAt,
        })
      }
      continue
    }

    if (item.createdAt) {
      const roleInfo = getRoleDisplay(item.authorRole)
      events.push({
        id: `comment-${item.commentId}`,
        title: roleInfo.isStaff ? 'Agent replied' : 'Customer replied',
        detail: item.authorName ? `${item.authorName} posted a public reply` : 'Public reply posted',
        timestamp: item.createdAt,
      })
    }
  }

  if (ticket.resolvedAt) {
    events.push({
      id: `resolved-${ticket.ticketId}`,
      title: 'Ticket resolved',
      detail: 'Marked as Resolved by support',
      timestamp: ticket.resolvedAt,
    })
  }

  if (ticket.closedAt) {
    events.push({
      id: `closed-${ticket.ticketId}`,
      title: 'Ticket closed',
      detail: 'Ticket lifecycle closed',
      timestamp: ticket.closedAt,
    })
  }

  return events.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
}

export function CustomerTicketDetailsPage({
  ticketId,
  invalidTicketId = false,
  onBack,
  onUpdated,
}) {
  const { showToast } = useToast()

  const [ticket, setTicket] = useState(null)
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(!invalidTicketId && Boolean(ticketId))
  const [loadError, setLoadError] = useState('')
  const [errorStatus, setErrorStatus] = useState(null)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  const [replyText, setReplyText] = useState('')
  const [replyValidationError, setReplyValidationError] = useState('')
  const [postingReply, setPostingReply] = useState(false)

  const [rating, setRating] = useState(5)
  const [feedbackComment, setFeedbackComment] = useState('')
  const [submittingFeedback, setSubmittingFeedback] = useState(false)

  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)

  const fetchTicketDetails = useCallback(async () => {
    if (invalidTicketId || !ticketId) return
    setLoading(true)
    setLoadError('')
    setErrorStatus(null)
    try {
      const [ticketRes, commentsRes] = await Promise.all([
        api.get(`/tickets/${ticketId}`),
        api.get(`/comments/ticket/${ticketId}`),
      ])
      setTicket(ticketRes.data)
      setComments(Array.isArray(commentsRes.data) ? commentsRes.data : [])
    } catch (err) {
      setTicket(null)
      setComments([])
      setErrorStatus(err?.response?.status ?? null)
      setLoadError(getApiError(err, 'Unable to load ticket details'))
    } finally {
      setLoading(false)
    }
  }, [ticketId, invalidTicketId])

  useEffect(() => {
    if (invalidTicketId || !ticketId) return undefined
    let cancelled = false

    async function init() {
      try {
        const [ticketRes, commentsRes] = await Promise.all([
          api.get(`/tickets/${ticketId}`),
          api.get(`/comments/ticket/${ticketId}`),
        ])
        if (cancelled) return
        setTicket(ticketRes.data)
        setComments(Array.isArray(commentsRes.data) ? commentsRes.data : [])
        setLoadError('')
        setErrorStatus(null)
      } catch (err) {
        if (cancelled) return
        setTicket(null)
        setComments([])
        setErrorStatus(err?.response?.status ?? null)
        setLoadError(getApiError(err, 'Unable to load ticket details'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [ticketId, invalidTicketId])

  // Defense-in-depth: exclude any INTERNAL comments even though backend enforces this for CUSTOMER
  const safeComments = useMemo(
    () =>
      (comments || []).filter(
        (item) => String(item.commentType || 'PUBLIC').toUpperCase() !== 'INTERNAL'
      ),
    [comments]
  )

  const publicMessages = useMemo(
    () =>
      safeComments.filter(
        (item) => String(item.commentType || 'PUBLIC').toUpperCase() === 'PUBLIC'
      ),
    [safeComments]
  )

  const timelineEvents = useMemo(
    () => buildLifecycleTimeline(ticket, safeComments),
    [ticket, safeComments]
  )

  async function handleSendReply(event) {
    event.preventDefault()
    if (postingReply) return
    const trimmed = replyText.trim()
    if (!trimmed) {
      setReplyValidationError('Please enter a message before sending.')
      return
    }
    setReplyValidationError('')
    setActionError('')
    setNotice('')
    setPostingReply(true)
    try {
      await api.post('/comments', {
        ticketId: Number(ticketId),
        comment: trimmed,
        commentType: 'PUBLIC',
      })
      setReplyText('')
      setNotice('Reply sent.')
      showToast('Reply added to ticket.')
      await fetchTicketDetails()
      onUpdated?.()
    } catch (err) {
      setActionError(getApiError(err, 'Unable to send reply'))
    } finally {
      setPostingReply(false)
    }
  }

  async function handleCloseTicket() {
    if (actionBusy) return
    setActionBusy(true)
    setActionError('')
    setNotice('')
    try {
      const { data } = await api.post(`/tickets/${ticketId}/close`)
      setTicket(data)
      setConfirmCloseOpen(false)
      setNotice('Ticket closed.')
      showToast('Ticket closed.')
      onUpdated?.()
    } catch (err) {
      setActionError(getApiError(err, 'Unable to close ticket'))
    } finally {
      setActionBusy(false)
    }
  }

  async function handleReopenTicket() {
    if (actionBusy) return
    setActionBusy(true)
    setActionError('')
    setNotice('')
    try {
      const { data } = await api.post(`/tickets/${ticketId}/reopen`)
      setTicket(data)
      setNotice('Ticket reopened.')
      showToast('Ticket reopened.')
      onUpdated?.()
    } catch (err) {
      setActionError(getApiError(err, 'Unable to reopen ticket'))
    } finally {
      setActionBusy(false)
    }
  }

  async function handleSubmitFeedback(event) {
    event.preventDefault()
    if (submittingFeedback) return
    setSubmittingFeedback(true)
    setActionError('')
    setNotice('')
    try {
      await api.post(`/tickets/${ticketId}/feedback`, {
        rating,
        comment: feedbackComment.trim() || null,
      })
      setFeedbackComment('')
      setNotice('Thank you for submitting your feedback!')
      showToast('Feedback submitted. Thank you!')
      await fetchTicketDetails()
      onUpdated?.()
    } catch (err) {
      setActionError(getApiError(err, 'Unable to submit feedback'))
    } finally {
      setSubmittingFeedback(false)
    }
  }

  if (invalidTicketId || !ticketId) {
    return (
      <div className="cp-details">
        <div className="cp-details-nav-row">
          <button type="button" className="cp-back-btn" onClick={onBack}>
            <IconChevronLeft size={15} aria-hidden="true" />
            <span>Back to My Tickets</span>
          </button>
        </div>
        <section className="cp-card">
          <div className="ui-state-box" role="alert">
            <div className="ui-state-icon ui-state-icon--error">
              <IconAlert size={20} />
            </div>
            <h4>Invalid ticket ID</h4>
            <p>The requested ticket ID is invalid or malformed.</p>
            <Button variant="primary" size="sm" onClick={onBack}>
              Back to My Tickets
            </Button>
          </div>
        </section>
      </div>
    )
  }

  const statusMeta = ticket
    ? STATUS_BADGE_MAP[String(ticket.status || 'OPEN').toUpperCase()] || {
        label: ticket.status || 'Open',
        className: 'cp-mt-status--closed',
      }
    : null
  const priorityMeta = ticket
    ? PRIORITY_BADGE_MAP[String(ticket.priority || 'MEDIUM').toUpperCase()] || {
        label: ticket.priority || 'Medium',
        className: 'cp-mt-priority--low',
      }
    : null

  const canClose = ticket && String(ticket.status || '').toUpperCase() !== 'CLOSED'
  const canReopen =
    ticket &&
    (String(ticket.status || '').toUpperCase() === 'RESOLVED' ||
      String(ticket.status || '').toUpperCase() === 'CLOSED')
  const canRate =
    ticket &&
    (String(ticket.status || '').toUpperCase() === 'RESOLVED' ||
      String(ticket.status || '').toUpperCase() === 'CLOSED') &&
    !ticket.feedbackRating

  return (
    <div className="cp-details">
      {/* 4. Page Header */}
      <header className="cp-details-header">
        <div className="cp-details-nav-row">
          <button type="button" className="cp-back-btn" onClick={onBack}>
            <IconChevronLeft size={15} aria-hidden="true" />
            <span>Back to My Tickets</span>
          </button>

          {ticket && (
            <div className="cp-details-actions">
              {canClose && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={actionBusy}
                  onClick={() => setConfirmCloseOpen(true)}
                >
                  Close Ticket
                </Button>
              )}
              {canReopen && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={actionBusy}
                  onClick={handleReopenTicket}
                >
                  <IconRefresh size={14} />
                  Reopen Ticket
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="cp-details-title-row">
          <div className="cp-details-title-group">
            <h1 className="cp-page-title">{ticket ? ticket.subject : `Ticket #${ticketId}`}</h1>
            <div className="cp-details-badges">
              <span className="cp-ticket-number-pill">#{ticket ? ticket.ticketId : ticketId}</span>
              {statusMeta && (
                <span className={`cp-mt-badge ${statusMeta.className}`}>{statusMeta.label}</span>
              )}
              {priorityMeta && (
                <span className={`cp-mt-badge ${priorityMeta.className}`}>
                  {priorityMeta.label}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {actionError && <Alert variant="error">{actionError}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {loading ? (
        <section className="cp-card" aria-label="Loading ticket details">
          <div style={{ padding: '20px' }}>
            <LoadingState label="Loading ticket details..." rows={5} />
          </div>
        </section>
      ) : loadError ? (
        <section className="cp-card">
          <div className="ui-state-box" role="alert">
            <div className="ui-state-icon ui-state-icon--error">
              <IconAlert size={20} />
            </div>
            <h4>
              {errorStatus === 404
                ? 'Ticket not found'
                : errorStatus === 403
                  ? 'Access denied'
                  : 'Unable to load ticket details'}
            </h4>
            <p>
              {errorStatus === 404
                ? `Ticket #${ticketId} could not be found.`
                : errorStatus === 403
                  ? 'You do not have permission to access this ticket.'
                  : loadError}
            </p>
            <div className="action-row" style={{ marginTop: 6 }}>
              {errorStatus !== 404 && errorStatus !== 403 && (
                <Button variant="secondary" size="sm" onClick={fetchTicketDetails}>
                  <IconRefresh size={14} />
                  Retry
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={onBack}>
                Back to My Tickets
              </Button>
            </div>
          </div>
        </section>
      ) : ticket ? (
        <div className="cp-details-grid">
          {/* Left Column: Request Description + Public Conversation + Reply */}
          <div className="cp-details-col">
            <section className="cp-card" aria-label="Issue description">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon" aria-hidden="true">
                    <IconFileText size={18} />
                  </span>
                  <h2 className="cp-card-title">Request Description</h2>
                </div>
              </div>
              <div className="cp-details-section-body">
                <div className="cp-description-box">{ticket.description}</div>
              </div>
            </section>

            {/* 7 & 8. Public Conversation + Reply Composer */}
            <section className="cp-card" aria-label="Public conversation">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon" aria-hidden="true">
                    <IconMail size={18} />
                  </span>
                  <h2 className="cp-card-title">
                    Conversation ({publicMessages.length})
                  </h2>
                </div>
              </div>

              <div className="cp-details-section-body">
                {publicMessages.length === 0 ? (
                  <EmptyState
                    title="No replies yet"
                    description="No public replies have been posted on this ticket yet. Send a message below to update the support team."
                  />
                ) : (
                  <div className="cp-thread-list">
                    {publicMessages.map((msg) => {
                      const roleInfo = getRoleDisplay(msg.authorRole)
                      const displayAuthor =
                        msg.authorName || (roleInfo.isStaff ? 'Support Agent' : 'You')
                      return (
                        <article
                          key={msg.commentId}
                          className={`cp-thread-msg ${
                            roleInfo.isStaff ? 'cp-thread-msg--staff' : ''
                          }`}
                        >
                          <div className="cp-thread-msg-head">
                            <div className="cp-thread-author">
                              <span
                                className={`cp-thread-avatar ${
                                  roleInfo.isStaff
                                    ? 'cp-thread-avatar--staff'
                                    : 'cp-thread-avatar--customer'
                                }`}
                                aria-hidden="true"
                              >
                                {getInitials(displayAuthor, roleInfo.isStaff ? 'SA' : 'C')}
                              </span>
                              <span className="cp-thread-author-name">{displayAuthor}</span>
                              <span
                                className={`cp-thread-role-pill ${
                                  roleInfo.isStaff
                                    ? 'cp-thread-role-pill--staff'
                                    : 'cp-thread-role-pill--customer'
                                }`}
                              >
                                {roleInfo.label}
                              </span>
                            </div>
                            <span className="cp-helper-text">
                              {formatDateTime(msg.createdAt) || 'Just now'}
                            </span>
                          </div>
                          <p className="cp-thread-body">{msg.comment}</p>
                        </article>
                      )
                    })}
                  </div>
                )}

                <form className="cp-reply-form" onSubmit={handleSendReply} noValidate>
                  <label className="ui-field-label" htmlFor="cp-ticket-reply-input">
                    Reply to Ticket
                  </label>
                  <textarea
                    id="cp-ticket-reply-input"
                    className="cp-reply-textarea"
                    rows={3}
                    maxLength={3000}
                    disabled={postingReply}
                    placeholder="Write a public reply to your support team..."
                    value={replyText}
                    onChange={(e) => {
                      setReplyText(e.target.value)
                      if (replyValidationError) setReplyValidationError('')
                    }}
                  />
                  {replyValidationError && (
                    <p className="ui-field-error" role="alert" style={{ margin: 0 }}>
                      {replyValidationError}
                    </p>
                  )}
                  <div className="cp-reply-footer">
                    <span className="cp-helper-text">
                      Public reply · {replyText.length}/3000 characters
                    </span>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={postingReply}
                      disabled={postingReply}
                    >
                      <IconSend size={14} />
                      {postingReply ? 'Sending...' : 'Send Reply'}
                    </Button>
                  </div>
                </form>
              </div>
            </section>
          </div>

          {/* Right Column: Overview, Progress Timeline, Attachments, Satisfaction Feedback */}
          <div className="cp-details-col">
            {/* 5. Ticket Overview Card */}
            <section className="cp-card" aria-label="Ticket overview">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon" aria-hidden="true">
                    <IconTicket size={18} />
                  </span>
                  <h2 className="cp-card-title">Ticket Overview</h2>
                </div>
              </div>
              <div className="cp-details-section-body">
                <dl className="cp-meta-list" style={{ margin: 0 }}>
                  <div className="cp-meta-item">
                    <dt className="cp-meta-label">Ticket ID</dt>
                    <dd className="cp-meta-value" style={{ margin: 0 }}>
                      #{ticket.ticketId}
                    </dd>
                  </div>
                  <div className="cp-meta-item">
                    <dt className="cp-meta-label">Category</dt>
                    <dd className="cp-meta-value" style={{ margin: 0 }}>
                      {ticket.categoryName || 'General'}
                    </dd>
                  </div>
                  <div className="cp-meta-item">
                    <dt className="cp-meta-label">Status</dt>
                    <dd className="cp-meta-value" style={{ margin: 0 }}>
                      {statusMeta?.label}
                    </dd>
                  </div>
                  <div className="cp-meta-item">
                    <dt className="cp-meta-label">Priority</dt>
                    <dd className="cp-meta-value" style={{ margin: 0 }}>
                      {priorityMeta?.label}
                    </dd>
                  </div>
                  <div className="cp-meta-item">
                    <dt className="cp-meta-label">Assigned Agent</dt>
                    <dd className="cp-meta-value" style={{ margin: 0 }}>
                      {ticket.assignedAgentName || 'Unassigned'}
                    </dd>
                  </div>
                  {ticket.customerName && (
                    <div className="cp-meta-item">
                      <dt className="cp-meta-label">Customer</dt>
                      <dd className="cp-meta-value" style={{ margin: 0 }}>
                        {ticket.customerName}
                      </dd>
                    </div>
                  )}
                  <div className="cp-meta-item cp-meta-item--full">
                    <dt className="cp-meta-label">Created</dt>
                    <dd className="cp-meta-value" style={{ margin: 0 }}>
                      {formatDateTime(ticket.createdAt) || '—'}
                    </dd>
                  </div>
                  <div className="cp-meta-item cp-meta-item--full">
                    <dt className="cp-meta-label">Last Updated</dt>
                    <dd className="cp-meta-value" style={{ margin: 0 }}>
                      {formatDateTime(ticket.updatedAt || ticket.createdAt) || '—'}
                    </dd>
                  </div>
                  {ticket.resolvedAt && (
                    <div className="cp-meta-item cp-meta-item--full">
                      <dt className="cp-meta-label">Resolved</dt>
                      <dd className="cp-meta-value" style={{ margin: 0 }}>
                        {formatDateTime(ticket.resolvedAt)}
                      </dd>
                    </div>
                  )}
                  {ticket.closedAt && (
                    <div className="cp-meta-item cp-meta-item--full">
                      <dt className="cp-meta-label">Closed</dt>
                      <dd className="cp-meta-value" style={{ margin: 0 }}>
                        {formatDateTime(ticket.closedAt)}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </section>

            {/* 6. Ticket Progress / Lifecycle Timeline */}
            <section className="cp-card" aria-label="Ticket progress timeline">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon" aria-hidden="true">
                    <IconBolt size={18} />
                  </span>
                  <h2 className="cp-card-title">Ticket Progress</h2>
                </div>
              </div>
              <div className="cp-details-section-body">
                <div className="cp-progress-status-summary">
                  <strong>Current State: {statusMeta?.label}</strong>
                  <span>
                    Assigned to: {ticket.assignedAgentName || 'Unassigned'} · Last updated{' '}
                    {formatDateTime(ticket.updatedAt || ticket.createdAt) || 'recently'}
                  </span>
                </div>

                {timelineEvents.length === 0 ? (
                  <span className="cp-helper-text">No lifecycle timestamps recorded yet.</span>
                ) : (
                  <ol className="cp-details-timeline">
                    {timelineEvents.map((ev) => (
                      <li key={ev.id} className="cp-details-timeline-item">
                        <span className="cp-timeline-dot" aria-hidden="true" />
                        <div style={{ display: 'grid', gap: 2 }}>
                          <span className="cp-timeline-title">{ev.title}</span>
                          <span className="cp-timeline-desc">{ev.detail}</span>
                          <span className="cp-timeline-time">{formatDateTime(ev.timestamp)}</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>

            {/* 9. Attachments */}
            <section className="cp-card" aria-label="Ticket attachments">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon" aria-hidden="true">
                    <IconClock size={18} />
                  </span>
                  <h2 className="cp-card-title">Attachments</h2>
                </div>
              </div>
              <div className="cp-details-section-body">
                <span className="cp-body-text" style={{ color: '#475569' }}>
                  No attachments on this ticket.
                </span>
                <span className="cp-helper-text">
                  File uploads and attachment downloads are not provided by the current ticket API.
                </span>
              </div>
            </section>

            {/* 11. Customer Feedback & Rating */}
            <section className="cp-card" aria-label="Customer satisfaction feedback">
              <div className="cp-card-head">
                <div className="cp-card-head-title">
                  <span className="cp-head-icon cp-head-icon--orange" aria-hidden="true">
                    <IconStar size={18} fill="currentColor" />
                  </span>
                  <h2 className="cp-card-title">Feedback &amp; Rating</h2>
                </div>
              </div>
              <div className="cp-details-section-body">
                {ticket.feedbackRating ? (
                  <div className="cp-feedback-summary">
                    <strong>
                      Customer Rating: {'★'.repeat(ticket.feedbackRating)}
                      {'☆'.repeat(5 - ticket.feedbackRating)} ({ticket.feedbackRating}/5)
                    </strong>
                    {ticket.feedbackComment && <p>{ticket.feedbackComment}</p>}
                  </div>
                ) : canRate ? (
                  <form
                    onSubmit={handleSubmitFeedback}
                    style={{ display: 'grid', gap: 12 }}
                  >
                    <span className="ui-field-label">Rate your support experience</span>
                    <div className="cp-feedback-stars" role="group" aria-label="Rating out of 5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          className={`cp-star-choice ${star <= rating ? 'is-active' : ''}`}
                          aria-label={`${star} star${star > 1 ? 's' : ''}`}
                          aria-pressed={star === rating}
                          onClick={() => setRating(star)}
                        >
                          ★
                        </button>
                      ))}
                      <span className="cp-helper-text" style={{ marginLeft: 4 }}>
                        {rating} / 5
                      </span>
                    </div>
                    <Input
                      size="sm"
                      placeholder="Optional feedback comment..."
                      aria-label="Optional feedback comment"
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                    />
                    <div>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        loading={submittingFeedback}
                        disabled={submittingFeedback}
                      >
                        <IconCheck size={14} />
                        {submittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <span className="cp-helper-text">
                    Feedback becomes available once this ticket is resolved or closed.
                  </span>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmCloseOpen}
        title="Close Ticket"
        message={`Are you sure you want to close ticket #${ticketId}? You can reopen it later if needed.`}
        confirmLabel="Close Ticket"
        busy={actionBusy}
        onConfirm={handleCloseTicket}
        onCancel={() => setConfirmCloseOpen(false)}
      />
    </div>
  )
}
