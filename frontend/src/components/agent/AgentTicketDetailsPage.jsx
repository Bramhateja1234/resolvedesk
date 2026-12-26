import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import {
  Alert,
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  SentimentBadge,
  StatusBadge,
} from '../ui/Feedback'
import { Select, Textarea } from '../ui/FormControls'
import {
  IconAlert,
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconLock,
  IconMail,
  IconPhone,
  IconRefresh,
  IconSend,
  IconSparkles,
  IconTicket,
  IconUser,
} from '../ui/Icons'
import { ConfirmDialog } from '../ui/Overlay'
import { Avatar, Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const STATUS_OPTIONS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']
const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'URGENT']
const MAX_COMMENT_LENGTH = 3000
const INITIAL_VISIBLE_MESSAGES = 15

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getSafeTimestamp(value) {
  if (!value) return Number.MAX_SAFE_INTEGER
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms
}

function getAllowedStatusOptions(currentStatus) {
  const current = String(currentStatus || '').toUpperCase()
  if (current === 'CLOSED') {
    return ['CLOSED', 'OPEN']
  }
  return STATUS_OPTIONS
}

export function AgentTicketDetailsPage({
  ticketId,
  invalidTicketId = false,
  onBack,
  onOpenTicket,
}) {
  const { showToast } = useToast()

  const [workspace, setWorkspace] = useState(null)
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(!invalidTicketId && Boolean(ticketId))
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionNotice, setActionNotice] = useState('')

  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_MESSAGES)

  // Separate Public Reply editor state
  const [publicReply, setPublicReply] = useState('')
  const [publicError, setPublicError] = useState('')
  const [publicSuccess, setPublicSuccess] = useState('')
  const [sendingPublic, setSendingPublic] = useState(false)
  const publicBusyRef = useRef(false)

  // Separate Private Internal Note editor state
  const [internalNote, setInternalNote] = useState('')
  const [noteError, setNoteError] = useState('')
  const [noteSuccess, setNoteSuccess] = useState('')
  const [sendingNote, setSendingNote] = useState(false)
  const noteBusyRef = useRef(false)

  // Status / Priority confirm dialogs
  const [confirmState, setConfirmState] = useState(null)
  const [updatingField, setUpdatingField] = useState(false)

  // AI Suggested Response state (never auto-sent)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiResult, setAiResult] = useState(null)
  const [aiDraft, setAiDraft] = useState('')
  const [aiUnavailableMessage, setAiUnavailableMessage] = useState('')
  const [aiError, setAiError] = useState('')

  const fetchWorkspace = useCallback(async (showSpinner = true) => {
    if (invalidTicketId || !ticketId) return
    if (showSpinner) setLoading(true)
    setError('')
    try {
      const [wsRes, commentsRes] = await Promise.all([
        api.get(`/tickets/agent/${ticketId}/workspace`),
        api.get(`/comments/ticket/${ticketId}`),
      ])
      if (!wsRes.data?.ticket) {
        setError('Unable to parse ticket workspace response.')
        setWorkspace(null)
      } else {
        setWorkspace(wsRes.data)
        setComments(Array.isArray(commentsRes.data) ? commentsRes.data : [])
      }
    } catch (err) {
      setWorkspace(null)
      setComments([])
      setError(getApiError(err, 'Unable to load ticket workspace'))
    } finally {
      if (showSpinner) setLoading(false)
    }
  }, [ticketId, invalidTicketId])

  useEffect(() => {
    if (invalidTicketId || !ticketId) return undefined
    let cancelled = false
    async function init() {
      try {
        const [wsRes, commentsRes] = await Promise.all([
          api.get(`/tickets/agent/${ticketId}/workspace`),
          api.get(`/comments/ticket/${ticketId}`),
        ])
        if (cancelled) return
        if (!wsRes.data?.ticket) {
          setError('Unable to parse ticket workspace response.')
          setWorkspace(null)
        } else {
          setWorkspace(wsRes.data)
          setComments(Array.isArray(commentsRes.data) ? commentsRes.data : [])
        }
      } catch (err) {
        if (cancelled) return
        setWorkspace(null)
        setComments([])
        setError(getApiError(err, 'Unable to load ticket workspace'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [ticketId, invalidTicketId])

  const sortedComments = useMemo(() => {
    return [...comments].sort((a, b) => {
      const diff = getSafeTimestamp(a.createdAt) - getSafeTimestamp(b.createdAt)
      if (diff !== 0) return diff
      return (Number(a.commentId) || 0) - (Number(b.commentId) || 0)
    })
  }, [comments])

  const visibleComments = useMemo(() => {
    if (sortedComments.length <= visibleCount) return sortedComments
    return sortedComments.slice(sortedComments.length - visibleCount)
  }, [sortedComments, visibleCount])

  const hiddenCount = Math.max(0, sortedComments.length - visibleComments.length)
  const ticket = workspace?.ticket || null
  const customer = workspace?.customer || null
  const customerHistory = workspace?.customerTicketHistory || []
  const assignmentHistory = workspace?.assignmentHistory || []
  const allowedStatuses = getAllowedStatusOptions(ticket?.status)

  async function refreshCommentsAndTicket() {
    const [wsRes, commentsRes] = await Promise.all([
      api.get(`/tickets/agent/${ticketId}/workspace`),
      api.get(`/comments/ticket/${ticketId}`),
    ])
    if (wsRes.data?.ticket) setWorkspace(wsRes.data)
    setComments(Array.isArray(commentsRes.data) ? commentsRes.data : [])
  }

  async function handleSubmitPublicReply(event) {
    event.preventDefault()
    if (publicBusyRef.current || sendingPublic) return
    const trimmed = publicReply.trim()
    setPublicSuccess('')
    if (!trimmed) {
      setPublicError('Please enter a response before sending.')
      return
    }
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      setPublicError(`Public reply must be at most ${MAX_COMMENT_LENGTH} characters.`)
      return
    }

    publicBusyRef.current = true
    setSendingPublic(true)
    setPublicError('')
    try {
      await api.post('/comments', {
        ticketId: Number(ticketId),
        comment: trimmed,
        commentType: 'PUBLIC',
      })
      setPublicReply('')
      setPublicSuccess('Public reply sent to the customer.')
      showToast('Public reply sent.')
      await refreshCommentsAndTicket()
    } catch (err) {
      setPublicError(getApiError(err, 'Unable to send public reply'))
    } finally {
      publicBusyRef.current = false
      setSendingPublic(false)
    }
  }

  async function handleSubmitInternalNote(event) {
    event.preventDefault()
    if (noteBusyRef.current || sendingNote) return
    const trimmed = internalNote.trim()
    setNoteSuccess('')
    if (!trimmed) {
      setNoteError('Please enter a note before adding it.')
      return
    }
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      setNoteError(`Internal note must be at most ${MAX_COMMENT_LENGTH} characters.`)
      return
    }

    noteBusyRef.current = true
    setSendingNote(true)
    setNoteError('')
    try {
      await api.post('/comments', {
        ticketId: Number(ticketId),
        comment: trimmed,
        commentType: 'INTERNAL',
      })
      setInternalNote('')
      setNoteSuccess('Private internal note added.')
      showToast('Internal note saved.', 'info')
      await refreshCommentsAndTicket()
    } catch (err) {
      setNoteError(getApiError(err, 'Unable to add internal note'))
    } finally {
      noteBusyRef.current = false
      setSendingNote(false)
    }
  }

  async function executeStatusUpdate(nextStatus) {
    setUpdatingField(true)
    setActionError('')
    setActionNotice('')
    try {
      await api.put(`/tickets/${ticketId}/status`, null, {
        params: { status: nextStatus },
      })
      await refreshCommentsAndTicket()
      setActionNotice(`Status updated to ${nextStatus}.`)
      showToast(`Ticket status updated to ${nextStatus}.`)
    } catch (err) {
      setActionError(getApiError(err, 'Unable to update ticket status'))
    } finally {
      setUpdatingField(false)
    }
  }

  function requestStatusChange(nextStatus) {
    if (!ticket || !nextStatus || nextStatus === ticket.status || updatingField) return
    const current = String(ticket.status || '').toUpperCase()
    if (current === 'CLOSED' && nextStatus !== 'OPEN') {
      setActionError('Closed tickets must be reopened to OPEN before moving to another status.')
      return
    }
    setConfirmState({
      title:
        nextStatus === 'CLOSED'
          ? 'Close Ticket'
          : nextStatus === 'RESOLVED'
            ? 'Resolve Ticket'
            : nextStatus === 'OPEN' && (current === 'CLOSED' || current === 'RESOLVED')
              ? 'Reopen Ticket'
              : 'Update Ticket Status',
      message: `Change ticket #${ticketId} status from ${current} to ${nextStatus}?${
        nextStatus === 'CLOSED'
          ? ' The customer will be notified and can reopen it later if needed.'
          : nextStatus === 'RESOLVED'
            ? ' The customer will be notified and prompted to rate their experience.'
            : nextStatus === 'OPEN' && (current === 'CLOSED' || current === 'RESOLVED')
              ? ' Existing resolved and closed timestamps will be cleared.'
              : ''
      }`,
      confirmLabel: 'Confirm Status',
      danger: nextStatus === 'CLOSED',
      run: () => executeStatusUpdate(nextStatus),
    })
  }

  async function executePriorityUpdate(nextPriority) {
    setUpdatingField(true)
    setActionError('')
    setActionNotice('')
    try {
      await api.put(`/tickets/${ticketId}/priority`, null, {
        params: { priority: nextPriority },
      })
      await refreshCommentsAndTicket()
      setActionNotice(`Priority updated to ${nextPriority}.`)
      showToast(`Ticket priority updated to ${nextPriority}.`, 'info')
    } catch (err) {
      setActionError(getApiError(err, 'Unable to update ticket priority'))
    } finally {
      setUpdatingField(false)
    }
  }

  function requestPriorityChange(nextPriority) {
    if (!ticket || !nextPriority || nextPriority === ticket.priority || updatingField) return
    setConfirmState({
      title: 'Update Ticket Priority',
      message: `Change ticket #${ticketId} priority from ${ticket.priority} to ${nextPriority}?`,
      confirmLabel: 'Confirm Priority',
      danger: false,
      run: () => executePriorityUpdate(nextPriority),
    })
  }

  async function handleConfirmAction() {
    if (!confirmState || updatingField) return
    const run = confirmState.run
    setConfirmState(null)
    await run()
  }

  async function handleGenerateAiResponse() {
    if (aiLoading || !ticketId) return
    setAiLoading(true)
    setAiError('')
    setAiUnavailableMessage('')
    setAiResult(null)
    setAiDraft('')
    try {
      const { data } = await api.post(`/tickets/${ticketId}/suggested-response`)
      if (data?.fallbackUsed || data?.aiGenerated === false) {
        setAiResult(data)
        setAiUnavailableMessage(
          'AI response generation is temporarily unavailable. No AI reply was fabricated — review any published Knowledge Base guides below or write your reply manually.'
        )
        return
      }
      if (!data?.suggestedReply || !String(data.suggestedReply).trim()) {
        setAiError('AI service returned an empty suggestion. Please compose your reply manually.')
        return
      }
      setAiResult(data)
      setAiDraft(data.suggestedReply)
    } catch (err) {
      const status = err?.response?.status
      if (status === 503 || status === 429) {
        setAiUnavailableMessage(
          'AI Assistant is temporarily unavailable or rate-limited. Please write your reply manually.'
        )
      } else {
        setAiError(
          getApiError(err, 'Unable to generate AI response right now. Manual reply remains available.')
        )
      }
    } finally {
      setAiLoading(false)
    }
  }

  function handleInsertAiDraft() {
    const trimmed = aiDraft.trim()
    if (!trimmed) return
    setPublicReply(trimmed)
    setPublicError('')
    setPublicSuccess('')
    showToast('AI draft inserted into Public Reply. Review carefully before sending.', 'info')
  }

  if (invalidTicketId) {
    return (
      <div className="atd-root">
        <div className="atd-back-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to My Tickets
          </Button>
        </div>
        <Card>
          <div className="atd-state-pad">
            <ErrorState message="Invalid ticket ID. Please select a valid ticket from My Tickets." />
          </div>
        </Card>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="atd-root">
        <div className="atd-back-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to My Tickets
          </Button>
        </div>
        <Card>
          <div className="atd-state-pad">
            <LoadingState label="Loading ticket workspace..." rows={8} />
          </div>
        </Card>
      </div>
    )
  }

  if (error || !ticket) {
    return (
      <div className="atd-root">
        <div className="atd-back-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to My Tickets
          </Button>
        </div>
        <Card>
          <div className="atd-state-pad">
            <ErrorState message={error || 'Ticket could not be loaded.'} onRetry={() => fetchWorkspace(true)} />
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="atd-root">
      <div className="atd-back-row">
        <Button variant="secondary" size="sm" onClick={onBack}>
          <IconChevronLeft size={14} />
          Back to My Tickets
        </Button>
        <Button variant="secondary" size="sm" loading={loading} onClick={() => fetchWorkspace(true)}>
          <IconRefresh size={14} />
          Refresh
        </Button>
      </div>

      <Card>
        <header className="atd-header">
          <div className="atd-header-main">
            <div className="atd-id-line">
              <span className="atd-ticket-id">
                <IconTicket size={14} aria-hidden="true" />
                Ticket #{ticket.ticketId}
              </span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              {ticket.sentiment && <SentimentBadge sentiment={ticket.sentiment} />}
            </div>
            <h1 className="atd-title">{ticket.subject}</h1>
            <div className="atd-header-meta">
              <span>
                <IconClock size={13} aria-hidden="true" />
                Created: {formatDateTime(ticket.createdAt)}
              </span>
              <span>Last updated: {formatDateTime(ticket.updatedAt)}</span>
            </div>
          </div>

          <div className="atd-header-controls">
            <label className="atd-control-label">
              <span>Status</span>
              <Select
                size="sm"
                aria-label="Update ticket status"
                value={ticket.status}
                disabled={updatingField}
                onChange={(e) => requestStatusChange(e.target.value)}
              >
                {allowedStatuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </label>

            <label className="atd-control-label">
              <span>Priority</span>
              <Select
                size="sm"
                aria-label="Update ticket priority"
                value={ticket.priority}
                disabled={updatingField}
                onChange={(e) => requestPriorityChange(e.target.value)}
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </header>
        {actionError && (
          <div className="atd-banner-pad">
            <Alert variant="error">{actionError}</Alert>
          </div>
        )}
        {actionNotice && (
          <div className="atd-banner-pad">
            <Alert variant="success">{actionNotice}</Alert>
          </div>
        )}
      </Card>

      <div className="atd-layout">
        {/* Main Conversation Workspace (~68%) */}
        <div className="atd-main-col">
          <Card>
            <div className="atd-section-head">
              <h2>Issue Description</h2>
              {ticket.predictedCategoryName && (
                <Badge tone="brand">
                  <IconSparkles size={11} />
                  AI: {ticket.predictedCategoryName} · {ticket.predictedPriority}
                </Badge>
              )}
            </div>
            <div className="atd-section-body">
              <p className="atd-description">{ticket.description}</p>
              {(ticket.suggestedDepartment || ticket.aiKeywords) && (
                <div className="atd-meta-chips">
                  {ticket.suggestedDepartment && (
                    <span className="atd-chip">Suggested Dept: {ticket.suggestedDepartment}</span>
                  )}
                  {ticket.aiKeywords && (
                    <span className="atd-chip">Keywords: {ticket.aiKeywords}</span>
                  )}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <div className="atd-section-head">
              <h2>Conversation Timeline ({sortedComments.length})</h2>
              {hiddenCount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setVisibleCount((c) => c + INITIAL_VISIBLE_MESSAGES)}
                >
                  Show earlier messages ({hiddenCount})
                </Button>
              )}
            </div>

            <div className="atd-timeline" aria-label="Conversation timeline">
              {visibleComments.length === 0 ? (
                <EmptyState
                  icon={<IconTicket size={18} />}
                  title="No conversation messages yet"
                  description="Send a public reply to the customer or add a private internal note below."
                />
              ) : (
                visibleComments.map((item) => {
                  const type = String(item.commentType || 'PUBLIC').toUpperCase()
                  const isInternal = type === 'INTERNAL'
                  const isFeedback = type === 'FEEDBACK'
                  const role = String(item.authorRole || 'USER').toUpperCase()
                  const isStaffAuthor = role === 'AGENT' || role === 'ADMIN'

                  return (
                    <article
                      key={item.commentId}
                      className={`atd-msg ${
                        isInternal
                          ? 'is-internal'
                          : isFeedback
                            ? 'is-feedback'
                            : isStaffAuthor
                              ? 'is-agent'
                              : 'is-customer'
                      }`}
                    >
                      <div className="atd-msg-head">
                        <div className="atd-msg-author">
                          <Avatar name={item.authorName || 'User'} size="sm" />
                          <div className="atd-msg-author-meta">
                            <strong>{item.authorName || `User #${item.userId}`}</strong>
                            <span className="atd-msg-role">{role}</span>
                          </div>
                        </div>

                        <div className="atd-msg-badges">
                          {isInternal ? (
                            <span className="atd-internal-badge">
                              <IconLock size={12} aria-hidden="true" />
                              INTERNAL NOTE – PRIVATE
                            </span>
                          ) : isFeedback ? (
                            <Badge tone="success">FEEDBACK</Badge>
                          ) : (
                            <Badge tone={isStaffAuthor ? 'brand' : 'neutral'}>
                              PUBLIC {isStaffAuthor ? 'REPLY' : 'MESSAGE'}
                            </Badge>
                          )}
                          <time className="atd-msg-time">{formatDateTime(item.createdAt)}</time>
                        </div>
                      </div>

                      <p className="atd-msg-body">{item.comment}</p>
                      {item.rating ? (
                        <div className="atd-msg-rating">Customer rating: {item.rating} / 5</div>
                      ) : null}
                    </article>
                  )
                })
              )}
            </div>
          </Card>

          <Card>
            <div className="atd-section-head">
              <h2>AI Response Assistant</h2>
              <Button
                variant="primary"
                size="sm"
                loading={aiLoading}
                onClick={handleGenerateAiResponse}
              >
                <IconSparkles size={14} />
                {aiLoading ? 'Generating...' : 'Generate AI Response'}
              </Button>
            </div>
            <div className="atd-section-body atd-ai-body">
              <p className="atd-ai-note">
                Private internal notes and customer PII are excluded from external AI prompts.
                Generated drafts are never sent automatically.
              </p>

              {aiError && <Alert variant="error">{aiError}</Alert>}
              {aiUnavailableMessage && <Alert variant="warning">{aiUnavailableMessage}</Alert>}

              {aiResult && aiResult.aiGenerated && !aiResult.fallbackUsed && (
                <div className="atd-ai-draft-box">
                  <label className="atd-editor-label" htmlFor="atd-ai-draft-textarea">
                    Review &amp; Edit AI Draft
                  </label>
                  <Textarea
                    id="atd-ai-draft-textarea"
                    aria-label="Editable AI suggested response"
                    rows={5}
                    value={aiDraft}
                    onChange={(e) => setAiDraft(e.target.value)}
                  />
                  <div className="atd-editor-actions">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!aiDraft.trim()}
                      onClick={handleInsertAiDraft}
                    >
                      Insert into Public Reply
                    </Button>
                  </div>
                </div>
              )}

              {aiResult?.troubleshootingSteps?.length > 0 && (
                <div className="atd-ai-kb">
                  <strong>Suggested Checklist</strong>
                  <ul>
                    {aiResult.troubleshootingSteps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ul>
                </div>
              )}

              {aiResult?.relevantArticles?.length > 0 && (
                <div className="atd-ai-kb">
                  <strong>Relevant Published Knowledge Base Articles</strong>
                  <ul>
                    {aiResult.relevantArticles.map((art) => (
                      <li key={art.articleId}>{art.title}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          {/* Separate Public Reply Editor */}
          <Card>
            <form className="atd-editor-card" onSubmit={handleSubmitPublicReply} noValidate>
              <div className="atd-section-head">
                <div className="atd-editor-heading">
                  <Badge tone="brand">PUBLIC REPLY</Badge>
                  <span className="atd-editor-hint">Visible to the customer</span>
                </div>
                <span className="atd-char-count">
                  {publicReply.length} / {MAX_COMMENT_LENGTH}
                </span>
              </div>

              <div className="atd-section-body">
                {publicError && <Alert variant="error">{publicError}</Alert>}
                {publicSuccess && <Alert variant="success">{publicSuccess}</Alert>}

                <Textarea
                  aria-label="Public reply"
                  rows={5}
                  placeholder="Write your response to the customer..."
                  value={publicReply}
                  onChange={(e) => {
                    setPublicReply(e.target.value)
                    if (publicError) setPublicError('')
                  }}
                />
                <div className="atd-editor-actions">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    loading={sendingPublic}
                    disabled={sendingPublic}
                  >
                    <IconSend size={14} />
                    {sendingPublic ? 'Sending...' : 'Send Reply'}
                  </Button>
                </div>
              </div>
            </form>
          </Card>

          {/* Separate Private Internal Notes Editor */}
          <div className="atd-internal-editor-shell">
            <form className="atd-editor-card" onSubmit={handleSubmitInternalNote} noValidate>
              <div className="atd-internal-editor-head">
                <div className="atd-editor-heading">
                  <span className="atd-internal-badge">
                    <IconLock size={12} aria-hidden="true" />
                    INTERNAL NOTE – PRIVATE
                  </span>
                  <span className="atd-internal-hint">Hidden from customers permanently</span>
                </div>
                <span className="atd-char-count">
                  {internalNote.length} / {MAX_COMMENT_LENGTH}
                </span>
              </div>

              <div className="atd-section-body">
                {noteError && <Alert variant="error">{noteError}</Alert>}
                {noteSuccess && <Alert variant="success">{noteSuccess}</Alert>}

                <Textarea
                  aria-label="Internal note"
                  rows={4}
                  placeholder="Add a private note for other authorized support staff..."
                  value={internalNote}
                  onChange={(e) => {
                    setInternalNote(e.target.value)
                    if (noteError) setNoteError('')
                  }}
                />
                <div className="atd-editor-actions">
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    loading={sendingNote}
                    disabled={sendingNote}
                  >
                    <IconLock size={13} />
                    {sendingNote ? 'Adding...' : 'Add Note'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* Right Information Panel (~32%) */}
        <aside className="atd-side-col" aria-label="Ticket and customer details">
          <Card>
            <div className="atd-section-head">
              <h2>Ticket Details</h2>
            </div>
            <dl className="atd-dl">
              <div><dt>Ticket ID</dt><dd>#{ticket.ticketId}</dd></div>
              <div><dt>Category</dt><dd>{ticket.categoryName || 'Uncategorized'}</dd></div>
              <div><dt>Priority</dt><dd><PriorityBadge priority={ticket.priority} /></dd></div>
              <div><dt>Status</dt><dd><StatusBadge status={ticket.status} /></dd></div>
              {ticket.sentiment && (
                <div><dt>Sentiment</dt><dd><SentimentBadge sentiment={ticket.sentiment} /></dd></div>
              )}
              <div><dt>Assigned Agent</dt><dd>{ticket.assignedAgentName || 'Unassigned'}</dd></div>
              <div><dt>Created</dt><dd>{formatDateTime(ticket.createdAt)}</dd></div>
              <div><dt>Last Updated</dt><dd>{formatDateTime(ticket.updatedAt)}</dd></div>
              {ticket.resolvedAt && (
                <div><dt>Resolved</dt><dd>{formatDateTime(ticket.resolvedAt)}</dd></div>
              )}
              {ticket.closedAt && (
                <div><dt>Closed</dt><dd>{formatDateTime(ticket.closedAt)}</dd></div>
              )}
            </dl>
          </Card>

          <Card>
            <div className="atd-section-head">
              <h2>Customer Information</h2>
              <IconUser size={15} aria-hidden="true" />
            </div>
            <div className="atd-section-body atd-customer-card">
              <div className="atd-customer-top">
                <Avatar name={customer?.name || ticket.customerName} size="md" />
                <div>
                  <div className="atd-customer-name">{customer?.name || ticket.customerName}</div>
                  <div className="atd-customer-id">Customer ID #{customer?.userId ?? ticket.customerId}</div>
                </div>
              </div>

              <div className="atd-customer-fields">
                <div className="atd-info-line">
                  <IconMail size={14} aria-hidden="true" />
                  <span>{customer?.email || ticket.customerEmail || 'Unavailable'}</span>
                </div>
                {customer?.phone && (
                  <div className="atd-info-line">
                    <IconPhone size={14} aria-hidden="true" />
                    <span>{customer.phone}</span>
                  </div>
                )}
                <div className="atd-info-line">
                  {customer?.active ? (
                    <Badge tone="success">
                      <IconCheck size={11} />
                      Active Account
                    </Badge>
                  ) : (
                    <Badge tone="danger">
                      <IconAlert size={11} />
                      Inactive Account
                    </Badge>
                  )}
                </div>
              </div>

              <div className="atd-history-block">
                <h3>Your Assigned Tickets for This Customer</h3>
                {customerHistory.length === 0 ? (
                  <p className="atd-muted-note">No other tickets for this customer are assigned to you.</p>
                ) : (
                  <ul className="atd-history-list">
                    {customerHistory.map((item) => (
                      <li key={item.ticketId}>
                        <button
                          type="button"
                          className="atd-history-link"
                          onClick={() => onOpenTicket?.(item.ticketId)}
                        >
                          <span className="atd-history-title">
                            #{item.ticketId} {item.subject}
                          </span>
                          <span className="atd-history-meta">
                            {item.status} · {item.priority}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <div className="atd-section-head">
              <h2>Assignment Information</h2>
            </div>
            <div className="atd-section-body atd-customer-card">
              <div className="atd-assign-current">
                <strong>Current Assignee:</strong> {ticket.assignedAgentName || 'Unassigned'}
              </div>
              <p className="atd-muted-note">
                Ticket reassignment is managed by platform administrators.
              </p>

              <div className="atd-history-block">
                <h3>Assignment History</h3>
                {assignmentHistory.length === 0 ? (
                  <p className="atd-muted-note">No assignment history records are available for this ticket.</p>
                ) : (
                  <ul className="atd-assign-list">
                    {assignmentHistory.map((ev) => (
                      <li key={ev.assignmentId} className="atd-assign-row">
                        <div className="atd-assign-title">
                          <strong>{ev.agentName}</strong>
                          <Badge tone="neutral">{ev.assignmentStatus}</Badge>
                        </div>
                        <span className="atd-muted-note">
                          By {ev.assignedByName} · {formatDateTime(ev.assignedAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={Boolean(confirmState?.danger)}
        busy={updatingField}
        onCancel={() => setConfirmState(null)}
        onConfirm={handleConfirmAction}
      />
    </div>
  )
}
