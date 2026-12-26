import { useCallback, useEffect, useState } from 'react'
import { api, getApiError } from '../api/client'
import { useAuth } from '../context/useAuth'
import { normalizeRole } from '../utils/auth'
import { Button } from './ui/Button'
import {
  Alert,
  Badge,
  LoadingState,
  PriorityBadge,
  SentimentBadge,
  StatusBadge,
} from './ui/Feedback'
import { Input, Select, Textarea } from './ui/FormControls'
import { IconRefresh, IconSend, IconSparkles, IconUser } from './ui/Icons'
import { ConfirmDialog, Modal } from './ui/Overlay'
import { useToast } from './ui/useToast'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString()
}

export function TicketDetailModal({
  ticketId,
  agents = [],
  categories = [],
  onClose,
  onUpdated,
}) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const role = normalizeRole(user?.role)
  const isAdmin = role === 'ADMIN'
  const isStaff = role === 'AGENT' || isAdmin
  const isCustomer = role === 'CUSTOMER'

  const [ticket, setTicket] = useState(null)
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [commentText, setCommentText] = useState('')
  const [commentType, setCommentType] = useState('PUBLIC')
  const [postingComment, setPostingComment] = useState(false)

  const [reassignAgentId, setReassignAgentId] = useState('')
  const [overrideCategoryId, setOverrideCategoryId] = useState('')
  const [rating, setRating] = useState(5)
  const [feedbackText, setFeedbackText] = useState('')
  const [submittingFeedback, setSubmittingFeedback] = useState(false)

  const [summary, setSummary] = useState(null)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [suggestion, setSuggestion] = useState(null)
  const [editableReply, setEditableReply] = useState('')
  const [loadingSuggestion, setLoadingSuggestion] = useState(false)

  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false)
  const [adminConfirm, setAdminConfirm] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)

  const loadDetail = useCallback(async () => {
    if (!ticketId) return
    try {
      const [ticketRes, commentsRes] = await Promise.all([
        api.get(`/tickets/${ticketId}`),
        api.get(`/comments/ticket/${ticketId}`),
      ])
      setTicket(ticketRes.data)
      setComments(commentsRes.data)
      setReassignAgentId(
        ticketRes.data.assignedAgentId ? String(ticketRes.data.assignedAgentId) : ''
      )
      setOverrideCategoryId(
        ticketRes.data.categoryId ? String(ticketRes.data.categoryId) : ''
      )
    } catch (err) {
      setError(getApiError(err, 'Unable to load ticket details'))
    } finally {
      setLoading(false)
    }
  }, [ticketId])

  useEffect(() => {
    let cancelled = false
    async function init() {
      if (!ticketId) return
      try {
        const requests = [
          api.get(`/tickets/${ticketId}`),
          api.get(`/comments/ticket/${ticketId}`),
        ]
        if (isStaff) {
          requests.push(api.get(`/tickets/${ticketId}/summary`))
        }
        const results = await Promise.all(requests)
        if (!cancelled) {
          const tData = results[0].data
          setTicket(tData)
          setComments(results[1].data)
          setReassignAgentId(tData.assignedAgentId ? String(tData.assignedAgentId) : '')
          setOverrideCategoryId(tData.categoryId ? String(tData.categoryId) : '')
          if (isStaff && results[2]) {
            setSummary(results[2].data)
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiError(err, 'Unable to load ticket details'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [ticketId, isStaff])

  if (!ticketId) return null

  async function executeStatusChange(nextStatus) {
    setError('')
    setNotice('')
    setActionBusy(true)
    try {
      const { data } = await api.put(`/tickets/${ticketId}/status`, null, {
        params: { status: nextStatus },
      })
      setTicket(data)
      setNotice(`Status updated to ${data.status}`)
      showToast(`Status updated to ${data.status}.`, 'info')
      await loadDetail()
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to update status'))
    } finally {
      setActionBusy(false)
    }
  }

  function handleStatusChange(nextStatus) {
    if (!ticket || !nextStatus || nextStatus === ticket.status || actionBusy) return
    const current = String(ticket.status || '').toUpperCase()
    if (isAdmin) {
      if (current === 'CLOSED' && nextStatus !== 'OPEN') {
        setError('Closed tickets must be reopened to OPEN before moving to another status.')
        return
      }
      setAdminConfirm({
        title:
          nextStatus === 'CLOSED'
            ? 'Close Ticket'
            : nextStatus === 'OPEN' && current === 'CLOSED'
              ? 'Reopen Ticket'
              : 'Change Ticket Status',
        message: `Update ticket #${ticketId} status from ${current} to ${nextStatus}?${
          nextStatus === 'CLOSED'
            ? ' Customers can reopen it later if the issue persists.'
            : nextStatus === 'OPEN' && current === 'CLOSED'
              ? ' Resolved and closed timestamps will be cleared.'
              : ''
        }`,
        confirmLabel: 'Confirm Status',
        danger: nextStatus === 'CLOSED',
        run: () => executeStatusChange(nextStatus),
      })
      return
    }
    executeStatusChange(nextStatus)
  }

  async function executePriorityChange(nextPriority) {
    setError('')
    setNotice('')
    setActionBusy(true)
    try {
      const { data } = await api.put(`/tickets/${ticketId}/priority`, null, {
        params: { priority: nextPriority },
      })
      setTicket(data)
      setNotice(`Priority updated to ${data.priority}`)
      showToast(`Priority updated to ${data.priority}.`, 'info')
      await loadDetail()
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to update priority'))
    } finally {
      setActionBusy(false)
    }
  }

  function handlePriorityChange(nextPriority) {
    if (!ticket || !nextPriority || nextPriority === ticket.priority || actionBusy) return
    if (isAdmin) {
      setAdminConfirm({
        title: 'Change Ticket Priority',
        message: `Change priority for ticket #${ticketId} from ${ticket.priority} to ${nextPriority}?`,
        confirmLabel: 'Confirm Priority',
        danger: false,
        run: () => executePriorityChange(nextPriority),
      })
      return
    }
    executePriorityChange(nextPriority)
  }

  async function executeCategoryOverride(nextCategoryId) {
    setOverrideCategoryId(nextCategoryId)
    setError('')
    setNotice('')
    setActionBusy(true)
    try {
      const { data } = await api.put(`/tickets/${ticketId}/classification`, {
        categoryId: Number(nextCategoryId),
      })
      setTicket(data)
      setNotice(`Category updated to ${data.categoryName}`)
      await loadDetail()
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to update category'))
    } finally {
      setActionBusy(false)
    }
  }

  function handleCategoryOverride(nextCategoryId) {
    if (!ticket || !nextCategoryId || Number(nextCategoryId) === ticket.categoryId || actionBusy) {
      return
    }
    if (isAdmin) {
      const cat = categories.find((c) => Number(c.categoryId) === Number(nextCategoryId))
      setAdminConfirm({
        title: 'Change Ticket Category',
        message: `Override category for ticket #${ticketId} to "${cat?.categoryName || `Category #${nextCategoryId}`}"?`,
        confirmLabel: 'Confirm Category',
        danger: false,
        run: () => executeCategoryOverride(nextCategoryId),
      })
      return
    }
    executeCategoryOverride(nextCategoryId)
  }

  async function executeReassign(agentIdValue) {
    setError('')
    setNotice('')
    setActionBusy(true)
    try {
      if (isAdmin) {
        await api.post('/assignments', {
          ticketId: Number(ticketId),
          agentId: Number(agentIdValue),
        })
      } else {
        await api.post(`/tickets/${ticketId}/reassign`, null, {
          params: { agentId: Number(agentIdValue) },
        })
      }
      setNotice('Ticket assigned/reassigned successfully')
      showToast('Ticket assigned successfully.')
      await loadDetail()
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to reassign ticket'))
    } finally {
      setActionBusy(false)
    }
  }

  function handleReassign(event) {
    event.preventDefault()
    if (!reassignAgentId || actionBusy) return
    if (isAdmin) {
      const agent = agents.find((a) => Number(a.userId) === Number(reassignAgentId))
      const isReassign = Boolean(ticket?.assignedAgentId)
      setAdminConfirm({
        title: isReassign ? 'Reassign Ticket' : 'Assign Ticket',
        message: isReassign
          ? `Reassign ticket #${ticketId} from ${ticket.assignedAgentName || 'current agent'} to ${agent?.name || `Agent #${reassignAgentId}`}? Previous assignment records will be marked REASSIGNED.`
          : `Assign ticket #${ticketId} to ${agent?.name || `Agent #${reassignAgentId}`}?${
              ticket?.status === 'OPEN' ? ' Open tickets automatically move to IN_PROGRESS.' : ''
            }`,
        confirmLabel: isReassign ? 'Confirm Reassign' : 'Confirm Assign',
        danger: false,
        run: () => executeReassign(reassignAgentId),
      })
      return
    }
    executeReassign(reassignAgentId)
  }

  async function executeAdminConfirm() {
    if (!adminConfirm || actionBusy) return
    const action = adminConfirm.run
    setAdminConfirm(null)
    await action()
  }

  async function handleRegenerateSummary() {
    setLoadingSummary(true)
    setError('')
    try {
      const { data } = await api.post(`/tickets/${ticketId}/summary/regenerate`)
      setSummary(data)
    } catch (err) {
      setError(getApiError(err, 'Unable to regenerate AI summary'))
    } finally {
      setLoadingSummary(false)
    }
  }

  async function handleGenerateSuggestion() {
    setLoadingSuggestion(true)
    setError('')
    try {
      const { data } = await api.post(`/tickets/${ticketId}/suggested-response`)
      setSuggestion(data)
      setEditableReply(data.suggestedReply || '')
    } catch (err) {
      setError(getApiError(err, 'Unable to generate suggested response'))
    } finally {
      setLoadingSuggestion(false)
    }
  }

  function applyEditedSuggestionToComposer() {
    if (!editableReply.trim()) return
    setCommentType('PUBLIC')
    setCommentText(editableReply)
    setNotice('Draft copied to reply composer. Review and click Send to publish.')
  }

  async function handleCloseTicket() {
    setError('')
    setNotice('')
    setActionBusy(true)
    try {
      const { data } = await api.post(`/tickets/${ticketId}/close`)
      setTicket(data)
      setConfirmCloseOpen(false)
      setNotice('Ticket closed.')
      showToast('Ticket closed.')
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to close ticket'))
    } finally {
      setActionBusy(false)
    }
  }

  async function handleReopenTicket() {
    setError('')
    setNotice('')
    setActionBusy(true)
    try {
      const { data } = await api.post(`/tickets/${ticketId}/reopen`)
      setTicket(data)
      setNotice('Ticket reopened.')
      showToast('Ticket reopened.')
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to reopen ticket'))
    } finally {
      setActionBusy(false)
    }
  }

  async function handleAddComment(event) {
    event.preventDefault()
    const text = commentText.trim()
    if (!text) return
    setPostingComment(true)
    setError('')
    try {
      await api.post('/comments', {
        ticketId: Number(ticketId),
        comment: text,
        commentType: isStaff ? commentType : 'PUBLIC',
      })
      setCommentText('')
      await loadDetail()
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to post comment'))
    } finally {
      setPostingComment(false)
    }
  }

  async function handleSubmitFeedback(event) {
    event.preventDefault()
    setSubmittingFeedback(true)
    setError('')
    setNotice('')
    try {
      const { data } = await api.post(`/tickets/${ticketId}/feedback`, {
        rating,
        comment: feedbackText.trim() || null,
      })
      setTicket(data)
      setFeedbackText('')
      setNotice('Thank you for your feedback!')
      showToast('Feedback submitted. Thank you!')
      await loadDetail()
      onUpdated?.()
    } catch (err) {
      setError(getApiError(err, 'Unable to submit feedback'))
    } finally {
      setSubmittingFeedback(false)
    }
  }

  const canCustomerClose = isCustomer && ticket && ticket.status !== 'CLOSED'
  const canCustomerReopen =
    isCustomer && ticket && (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED')
  const canSubmitFeedback =
    isCustomer &&
    ticket &&
    (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') &&
    !ticket.feedbackRating

  return (
    <>
      <Modal
        open={Boolean(ticketId)}
        size={isStaff ? 'xl' : 'lg'}
        subtitle={`Ticket #${ticketId}`}
        title={ticket ? ticket.subject : 'Ticket Details'}
        titleId="ticket-detail-heading"
        onClose={onClose}
      >
        {error && <Alert variant="error">{error}</Alert>}
        {notice && <Alert variant="success">{notice}</Alert>}

        {loading ? (
          <LoadingState label="Loading ticket details..." rows={4} />
        ) : ticket ? (
          <div className={`detail-workspace ${isStaff ? '' : 'detail-workspace--single'}`}>
            <div className="detail-main-col">
              <div className="detail-meta-strip">
                <StatusBadge status={ticket.status} />
                <PriorityBadge priority={ticket.priority} />
                {isStaff && <SentimentBadge sentiment={ticket.sentiment} />}
                <span className="meta-chip">{ticket.categoryName || 'Uncategorized'}</span>
                <span className="meta-chip">
                  Assigned: {ticket.assignedAgentName || 'Unassigned'}
                </span>
              </div>

              <div className="detail-description-card">
                <p className="detail-description-text">{ticket.description}</p>
                {ticket.predictedCategoryName && (
                  <div className="ai-preview-meta">
                    <Badge tone="brand">
                      <IconSparkles size={11} />
                      AI Classification
                    </Badge>
                    <span className="ui-field-helper">
                      Predicted: {ticket.predictedCategoryName} · {ticket.predictedPriority}
                      {isStaff && ticket.suggestedDepartment
                        ? ` · Dept: ${ticket.suggestedDepartment}`
                        : ''}
                    </span>
                  </div>
                )}
                <div className="detail-timestamps">
                  <span>Created: {formatDate(ticket.createdAt)}</span>
                  <span>Updated: {formatDate(ticket.updatedAt)}</span>
                  {ticket.resolvedAt && <span>Resolved: {formatDate(ticket.resolvedAt)}</span>}
                  {ticket.closedAt && <span>Closed: {formatDate(ticket.closedAt)}</span>}
                </div>
              </div>

              {isCustomer && (canCustomerClose || canCustomerReopen) && (
                <div className="action-row" style={{ marginTop: 0 }}>
                  {canCustomerClose && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={actionBusy}
                      onClick={() => setConfirmCloseOpen(true)}
                    >
                      Close Ticket
                    </Button>
                  )}
                  {canCustomerReopen && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={actionBusy}
                      onClick={handleReopenTicket}
                    >
                      Reopen Ticket
                    </Button>
                  )}
                </div>
              )}

              {ticket.feedbackRating && (
                <div className="feedback-summary-card">
                  <strong>
                    Customer Rating: {'★'.repeat(ticket.feedbackRating)}
                    {'☆'.repeat(5 - ticket.feedbackRating)} ({ticket.feedbackRating}/5)
                  </strong>
                  {ticket.feedbackComment && <p style={{ margin: 0 }}>{ticket.feedbackComment}</p>}
                </div>
              )}

              {canSubmitFeedback && (
                <form className="feedback-card" onSubmit={handleSubmitFeedback}>
                  <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--color-navy)' }}>
                    Rate your support experience
                  </strong>
                  <div className="star-picker">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={star <= rating ? 'star-btn active' : 'star-btn'}
                        aria-label={`${star} star${star > 1 ? 's' : ''}`}
                        onClick={() => setRating(star)}
                      >
                        ★
                      </button>
                    ))}
                    <span className="ui-field-helper" style={{ marginLeft: 6 }}>
                      {rating} / 5
                    </span>
                  </div>
                  <Input
                    size="sm"
                    placeholder="Optional feedback comment..."
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                  />
                  <div>
                    <Button type="submit" variant="primary" size="sm" loading={submittingFeedback}>
                      {submittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                    </Button>
                  </div>
                </form>
              )}

              <div className="timeline-wrapper">
                <div className="timeline-head">
                  <h3>Conversation Timeline ({comments.length})</h3>
                </div>
                <div className="timeline-list">
                  {comments.length === 0 ? (
                    <p className="ui-field-helper" style={{ margin: '12px 0' }}>
                      No replies yet. Start the conversation below.
                    </p>
                  ) : (
                    comments.map((item) => {
                      const typeLower = String(item.commentType || 'PUBLIC').toLowerCase()
                      const authorIsStaff =
                        item.authorRole === 'AGENT' || item.authorRole === 'ADMIN'
                      return (
                        <article
                          key={item.commentId}
                          className={`timeline-item ${typeLower} ${
                            typeLower === 'public' && authorIsStaff ? 'is-staff-public' : ''
                          }`}
                        >
                          <div className="timeline-meta">
                            <strong>{item.authorName || `User #${item.userId}`}</strong>
                            <Badge tone="brand">{item.authorRole || 'USER'}</Badge>
                            <Badge tone={item.commentType === 'INTERNAL' ? 'warning' : 'info'}>
                              {item.commentType === 'INTERNAL'
                                ? 'INTERNAL NOTE'
                                : item.commentType || 'PUBLIC'}
                            </Badge>
                            <small>{formatDate(item.createdAt)}</small>
                          </div>
                          <p>{item.comment}</p>
                          {item.rating ? (
                            <small className="ui-field-helper">Rating: {item.rating}/5</small>
                          ) : null}
                        </article>
                      )
                    })
                  )}
                </div>

                <form className="comment-composer" onSubmit={handleAddComment}>
                  {isStaff && (
                    <Select
                      size="sm"
                      aria-label="Reply visibility"
                      value={commentType}
                      onChange={(e) => setCommentType(e.target.value)}
                    >
                      <option value="PUBLIC">Public Reply (Visible to Customer)</option>
                      <option value="INTERNAL">Private Internal Staff Note</option>
                    </Select>
                  )}
                  <div className="comment-composer-row">
                    <Input
                      size="sm"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder={
                        isStaff && commentType === 'INTERNAL'
                          ? 'Write a private staff note...'
                          : 'Write a reply...'
                      }
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={postingComment}
                      disabled={!commentText.trim()}
                    >
                      <IconSend size={14} />
                      {postingComment ? 'Posting...' : 'Send'}
                    </Button>
                  </div>
                </form>
              </div>
            </div>

            {isStaff && (
              <div className="detail-side-col">
                <div className="ai-panel-card">
                  <div className="ai-panel-card-head">
                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <IconUser size={15} />
                      Customer Profile
                    </strong>
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-navy)' }}>
                    <strong>{ticket.customerName}</strong>
                    <div className="ui-field-helper">{ticket.customerEmail}</div>
                    {ticket.sentimentAnalyzedAt && (
                      <div className="ui-field-helper" style={{ marginTop: 4 }}>
                        Sentiment analyzed {formatDate(ticket.sentimentAnalyzedAt)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="staff-controls">
                  <label>
                    Status
                    <select
                      aria-label="Ticket status"
                      value={ticket.status}
                      disabled={actionBusy}
                      title={
                        isAdmin && ticket.status === 'CLOSED'
                          ? 'Closed tickets must be reopened to OPEN first'
                          : undefined
                      }
                      onChange={(e) => handleStatusChange(e.target.value)}
                    >
                      <option value="OPEN">OPEN</option>
                      <option
                        value="IN_PROGRESS"
                        disabled={isAdmin && ticket.status === 'CLOSED'}
                      >
                        IN_PROGRESS
                      </option>
                      <option
                        value="RESOLVED"
                        disabled={isAdmin && ticket.status === 'CLOSED'}
                      >
                        RESOLVED
                      </option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </label>
                  <label>
                    Priority
                    <select
                      aria-label="Ticket priority"
                      value={ticket.priority}
                      disabled={actionBusy}
                      onChange={(e) => handlePriorityChange(e.target.value)}
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="CRITICAL">CRITICAL</option>
                      <option value="URGENT">URGENT</option>
                    </select>
                  </label>
                  {categories.length > 0 && (
                    <label style={{ gridColumn: '1 / -1' }}>
                      Category (Override)
                      <select
                        aria-label="Ticket category"
                        value={overrideCategoryId}
                        disabled={actionBusy}
                        onChange={(e) => handleCategoryOverride(e.target.value)}
                      >
                        {categories.map((cat) => (
                          <option key={cat.categoryId} value={cat.categoryId}>
                            {cat.categoryName}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {agents.length > 0 && (
                    <form className="reassign-form" onSubmit={handleReassign}>
                      <select
                        aria-label="Assign agent"
                        value={reassignAgentId}
                        onChange={(e) => setReassignAgentId(e.target.value)}
                      >
                        <option value="">Select agent</option>
                        {agents.map((agent) => (
                          <option key={agent.userId} value={agent.userId}>
                            {agent.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        disabled={actionBusy || !reassignAgentId}
                      >
                        {ticket.assignedAgentId ? 'Reassign' : 'Assign'}
                      </Button>
                    </form>
                  )}
                </div>

                <div className="ai-panel-card">
                  <div className="ai-panel-card-head">
                    <div className="action-row" style={{ marginTop: 0 }}>
                      <Badge tone="brand">
                        <IconSparkles size={11} />
                        AI-generated Summary
                      </Badge>
                      {summary?.cached && <Badge tone="neutral">Cached</Badge>}
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={loadingSummary}
                      onClick={handleRegenerateSummary}
                    >
                      <IconRefresh size={13} />
                      {loadingSummary ? 'Regenerating...' : 'Regenerate Summary'}
                    </Button>
                  </div>

                  {summary ? (
                    <div style={{ display: 'grid', gap: 8, fontSize: 'var(--text-sm)' }}>
                      <p style={{ margin: 0 }}>
                        <strong>Main problem:</strong> {summary.mainProblem}
                      </p>
                      <p style={{ margin: 0 }}>
                        <strong>Suggested next step:</strong> {summary.suggestedNextStep}
                      </p>
                      <div>
                        <strong>Troubleshooting steps:</strong>
                        <ul className="ai-summary-list">
                          {(summary.troubleshootingSteps || []).map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <strong>Actions taken & pending:</strong>
                        <ul className="ai-summary-list">
                          {(summary.actionsTaken || []).map((a, i) => (
                            <li key={`a-${i}`}>{a}</li>
                          ))}
                          {(summary.pendingActions || []).map((p, i) => (
                            <li key={`p-${i}`}>Pending: {p}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : (
                    <p className="ui-field-helper">Summary unavailable.</p>
                  )}
                </div>

                <div className="ai-panel-card">
                  <div className="ai-panel-card-head">
                    <Badge tone="brand">
                      <IconSparkles size={11} />
                      AI Suggested Response
                    </Badge>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={loadingSuggestion}
                      onClick={handleGenerateSuggestion}
                    >
                      {loadingSuggestion
                        ? 'Generating...'
                        : suggestion
                          ? 'Regenerate Suggestion'
                          : 'Generate Suggestion'}
                    </Button>
                  </div>

                  {suggestion ? (
                    <div style={{ display: 'grid', gap: 10 }}>
                      <Textarea
                        rows={4}
                        aria-label="Editable AI suggested reply"
                        value={editableReply}
                        onChange={(e) => setEditableReply(e.target.value)}
                      />
                      <div>
                        <Button
                          variant="soft"
                          size="sm"
                          onClick={applyEditedSuggestionToComposer}
                        >
                          Copy to Reply Box (Review Before Sending)
                        </Button>
                      </div>
                      <p className="ui-field-helper" style={{ margin: 0 }}>
                        <strong>Possible resolution:</strong> {suggestion.possibleResolution}
                      </p>
                      {suggestion.relevantArticles?.length > 0 && (
                        <div style={{ fontSize: 'var(--text-xs)' }}>
                          <strong>Relevant KB Articles:</strong>
                          <ul className="ai-summary-list">
                            {suggestion.relevantArticles.map((art) => (
                              <li key={art.articleId}>{art.title}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="ui-field-helper">
                      Generate a draft reply grounded in this ticket and published KB articles. Staff
                      review is always required before sending.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={confirmCloseOpen}
        title="Close Ticket"
        message="Are you sure you want to close this ticket? You can reopen it later if the issue persists."
        confirmLabel="Close Ticket"
        busy={actionBusy}
        onConfirm={handleCloseTicket}
        onCancel={() => setConfirmCloseOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(adminConfirm)}
        title={adminConfirm?.title || ''}
        message={adminConfirm?.message || ''}
        confirmLabel={adminConfirm?.confirmLabel || 'Confirm'}
        danger={Boolean(adminConfirm?.danger)}
        busy={actionBusy}
        onConfirm={executeAdminConfirm}
        onCancel={() => setAdminConfirm(null)}
      />
    </>
  )
}
