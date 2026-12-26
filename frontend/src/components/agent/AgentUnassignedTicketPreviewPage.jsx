import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import {
  Alert,
  Badge,
  ErrorState,
  LoadingState,
  PriorityBadge,
  StatusBadge,
} from '../ui/Feedback'
import {
  IconChevronLeft,
  IconClock,
  IconLock,
  IconRefresh,
  IconTicket,
  IconUser,
} from '../ui/Icons'
import { ConfirmDialog } from '../ui/Overlay'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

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

export function AgentUnassignedTicketPreviewPage({
  ticketId,
  invalidTicketId = false,
  onBack,
  onClaimSuccess,
}) {
  const { showToast } = useToast()

  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(!invalidTicketId && Boolean(ticketId))
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const claimBusyRef = useRef(false)

  const loadPreview = useCallback(async () => {
    if (invalidTicketId || !ticketId) return
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(`/tickets/agent/unassigned/${ticketId}/preview`)
      if (data && typeof data.ticketId === 'number') {
        setPreview(data)
      } else {
        setPreview(null)
        setError('Unable to parse unassigned ticket preview response.')
      }
    } catch (err) {
      setPreview(null)
      setError(getApiError(err, 'Unable to load unassigned ticket preview'))
    } finally {
      setLoading(false)
    }
  }, [ticketId, invalidTicketId])

  useEffect(() => {
    if (invalidTicketId || !ticketId) return undefined
    let cancelled = false
    async function init() {
      try {
        const { data } = await api.get(`/tickets/agent/unassigned/${ticketId}/preview`)
        if (cancelled) return
        if (data && typeof data.ticketId === 'number') {
          setPreview(data)
        } else {
          setPreview(null)
          setError('Unable to parse unassigned ticket preview response.')
        }
      } catch (err) {
        if (cancelled) return
        setPreview(null)
        setError(getApiError(err, 'Unable to load unassigned ticket preview'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [ticketId, invalidTicketId])

  async function handleConfirmClaim() {
    if (!preview || !preview.claimable || claimBusyRef.current || claiming) return
    claimBusyRef.current = true
    setClaiming(true)
    setActionError('')
    try {
      const { data } = await api.post(`/tickets/agent/${preview.ticketId}/claim`)
      setConfirmOpen(false)
      const message =
        data?.message || `Ticket #${preview.ticketId} has been successfully assigned to you.`
      showToast(message)
      onClaimSuccess?.(preview.ticketId)
    } catch (err) {
      setConfirmOpen(false)
      if (err?.response?.status === 409) {
        const conflictMsg =
          'This ticket has already been claimed by another agent. Returning to the unassigned queue...'
        setActionError(conflictMsg)
        showToast(conflictMsg, 'error')
      } else {
        const errMsg = getApiError(err, 'Unable to claim this ticket. Please try again.')
        setActionError(errMsg)
        showToast(errMsg, 'error')
      }
    } finally {
      claimBusyRef.current = false
      setClaiming(false)
    }
  }

  if (invalidTicketId) {
    return (
      <div className="aup-root">
        <div className="aup-top-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to Unassigned Tickets
          </Button>
        </div>
        <Card>
          <div className="aup-state-pad">
            <ErrorState message="Invalid ticket ID. Please choose a ticket from Unassigned Tickets." />
          </div>
        </Card>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="aup-root">
        <div className="aup-top-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to Unassigned Tickets
          </Button>
        </div>
        <Card>
          <div className="aup-state-pad">
            <LoadingState label="Loading read-only preview..." rows={6} />
          </div>
        </Card>
      </div>
    )
  }

  if (error || !preview) {
    return (
      <div className="aup-root">
        <div className="aup-top-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to Unassigned Tickets
          </Button>
        </div>
        <Card>
          <div className="aup-state-pad">
            <ErrorState message={error || 'Preview unavailable.'} onRetry={loadPreview} />
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="aup-root">
      <div className="aup-top-row">
        <Button variant="secondary" size="sm" onClick={onBack}>
          <IconChevronLeft size={14} />
          Back to Unassigned Tickets
        </Button>
        <Button variant="secondary" size="sm" loading={loading} onClick={loadPreview}>
          <IconRefresh size={14} />
          Refresh
        </Button>
      </div>

      <Alert variant="warning">
        <span className="aup-banner-text">
          <IconLock size={14} aria-hidden="true" />
          <strong>UNASSIGNED – READ-ONLY PREVIEW:</strong> Customer contact details, conversation
          history, internal notes, replies, status changes, and priority edits are locked until you
          claim this ticket.
        </span>
      </Alert>

      {actionError && <Alert variant="error">{actionError}</Alert>}

      <Card>
        <header className="aup-header">
          <div className="aup-header-main">
            <div className="aup-badges">
              <span className="aup-ticket-id">
                <IconTicket size={14} aria-hidden="true" />
                Ticket #{preview.ticketId}
              </span>
              <Badge tone="warning">Unassigned</Badge>
              <StatusBadge status={preview.status} />
              <PriorityBadge priority={preview.priority} />
            </div>
            <h1 className="aup-title">{preview.subject}</h1>
            <div className="aup-meta-row">
              <span>
                <IconClock size={13} aria-hidden="true" />
                Created: {formatDateTime(preview.createdAt)}
              </span>
              <span>Updated: {formatDateTime(preview.updatedAt)}</span>
              <span>
                <IconUser size={13} aria-hidden="true" />
                {preview.customerName || 'Customer'}
              </span>
            </div>
          </div>

          <div className="aup-header-actions">
            {preview.claimable ? (
              <Button
                variant="primary"
                size="sm"
                loading={claiming}
                disabled={claiming}
                onClick={() => setConfirmOpen(true)}
              >
                Claim Ticket
              </Button>
            ) : (
              <Badge tone="neutral">Closed – Not Claimable</Badge>
            )}
          </div>
        </header>
      </Card>

      <div className="aup-grid">
        <Card>
          <div className="aup-section-head">
            <h2>Issue Summary (Read-Only)</h2>
          </div>
          <div className="aup-section-body">
            <p className="aup-description">{preview.description || 'No description provided.'}</p>
          </div>
        </Card>

        <Card>
          <div className="aup-section-head">
            <h2>Preview Details</h2>
          </div>
          <dl className="aup-dl">
            <div><dt>Ticket ID</dt><dd>#{preview.ticketId}</dd></div>
            <div><dt>Assignment</dt><dd>Unassigned</dd></div>
            <div><dt>Customer</dt><dd>{preview.customerName || 'Customer'}</dd></div>
            <div><dt>Category</dt><dd>{preview.categoryName || 'Uncategorized'}</dd></div>
            <div><dt>Priority</dt><dd><PriorityBadge priority={preview.priority} /></dd></div>
            <div><dt>Status</dt><dd><StatusBadge status={preview.status} /></dd></div>
            <div><dt>Created</dt><dd>{formatDateTime(preview.createdAt)}</dd></div>
            <div><dt>Last Updated</dt><dd>{formatDateTime(preview.updatedAt)}</dd></div>
          </dl>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Claim Support Ticket"
        message={`Claim Ticket #${preview.ticketId} ("${preview.subject}")? This will assign the ticket to your account${
          String(preview.status || '').toUpperCase() === 'OPEN'
            ? ' and move its status from OPEN to IN_PROGRESS'
            : ''
        }, and open the full workspace.`}
        confirmLabel="Confirm Claim"
        busy={claiming}
        onCancel={() => {
          if (!claiming) setConfirmOpen(false)
        }}
        onConfirm={handleConfirmClaim}
      />
    </div>
  )
}
