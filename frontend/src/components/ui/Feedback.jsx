import { Button } from './Button'
import { IconAlert, IconCheck, IconInbox, IconRefresh } from './Icons'

export function Badge({ tone = 'neutral', dot = false, title, className = '', children }) {
  return (
    <span className={`ui-badge ui-badge--${tone} ${className}`.trim()} title={title}>
      {dot && <span className="ui-badge-dot" aria-hidden="true" />}
      {children}
    </span>
  )
}

const STATUS_TONES = {
  OPEN: 'info',
  IN_PROGRESS: 'warning',
  RESOLVED: 'success',
  CLOSED: 'neutral',
  PENDING: 'violet',
}

export function StatusBadge({ status }) {
  const key = String(status || 'OPEN').toUpperCase()
  const tone = STATUS_TONES[key] || 'neutral'
  return (
    <Badge tone={tone} dot>
      {key}
    </Badge>
  )
}

const PRIORITY_TONES = {
  LOW: 'success',
  MEDIUM: 'brand',
  HIGH: 'warning',
  CRITICAL: 'error',
  URGENT: 'error',
}

export function PriorityBadge({ priority }) {
  const key = String(priority || 'MEDIUM').toUpperCase()
  const tone = PRIORITY_TONES[key] || 'neutral'
  return <Badge tone={tone}>{key}</Badge>
}

const SENTIMENT_CONFIG = {
  POSITIVE: { label: 'Positive', tone: 'success' },
  NEUTRAL: { label: 'Neutral', tone: 'neutral' },
  NEGATIVE: { label: 'Negative', tone: 'warning' },
  FRUSTRATED_URGENT: { label: 'Frustrated / Urgent', tone: 'error' },
}

export function SentimentBadge({ sentiment }) {
  if (!sentiment) return null
  const key = String(sentiment).toUpperCase()
  const config = SENTIMENT_CONFIG[key] || { label: sentiment, tone: 'neutral' }
  return (
    <Badge tone={config.tone} title="AI-detected customer sentiment (staff only)">
      {config.label}
    </Badge>
  )
}

export function Alert({ variant = 'error', role, children }) {
  const resolvedRole = role || (variant === 'error' ? 'alert' : 'status')
  return (
    <div className={`ui-alert ui-alert--${variant}`} role={resolvedRole}>
      {variant === 'success' ? (
        <IconCheck size={17} style={{ flexShrink: 0, marginTop: 1 }} />
      ) : (
        <IconAlert size={17} style={{ flexShrink: 0, marginTop: 1 }} />
      )}
      <div>{children}</div>
    </div>
  )
}

export function Skeleton({ width = '100%', height = 16, style = {} }) {
  return <div className="ui-skeleton" style={{ width, height, ...style }} aria-hidden="true" />
}

export function LoadingState({ label = 'Loading...', rows = 4 }) {
  return (
    <div className="ui-skeleton-stack" role="status" aria-live="polite">
      <span className="ui-field-helper">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} height={index === 0 ? 22 : 44} />
      ))}
    </div>
  )
}

export function EmptyState({ icon, title = 'Nothing here yet', description, action }) {
  return (
    <div className="ui-state-box">
      <div className="ui-state-icon">{icon || <IconInbox size={20} />}</div>
      <h4>{title}</h4>
      {description && <p>{description}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', message, onRetry }) {
  return (
    <div className="ui-state-box" role="alert">
      <div className="ui-state-icon ui-state-icon--error">
        <IconAlert size={20} />
      </div>
      <h4>{title}</h4>
      {message && <p>{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <IconRefresh size={14} />
          Try again
        </Button>
      )}
    </div>
  )
}
