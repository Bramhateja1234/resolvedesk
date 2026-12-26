import { useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, Badge } from '../ui/Feedback'
import { FormField, Input, Select, Textarea } from '../ui/FormControls'
import {
  IconAlert,
  IconBolt,
  IconBook,
  IconChevronLeft,
  IconClock,
  IconFileText,
  IconPlus,
  IconRefresh,
  IconSparkles,
} from '../ui/Icons'
import { ConfirmDialog } from '../ui/Overlay'
import { useToast } from '../ui/useToast'

const SUBJECT_MIN = 3
const SUBJECT_MAX = 200
const DESCRIPTION_MIN = 5
const DESCRIPTION_MAX = 5000

const PRIORITY_OPTIONS = [
  {
    value: 'LOW',
    label: 'Low',
    description: 'General questions or minor issues with no workflow impact.',
    badgeClass: 'cp-mt-priority--low',
  },
  {
    value: 'MEDIUM',
    label: 'Medium',
    description: 'Standard issue affecting a single workflow where a workaround exists.',
    badgeClass: 'cp-mt-priority--medium',
  },
  {
    value: 'HIGH',
    label: 'High',
    description: 'Major functionality impaired or billing problem needing prompt help.',
    badgeClass: 'cp-mt-priority--high',
  },
  {
    value: 'CRITICAL',
    label: 'Critical',
    description: 'Severe blocker preventing core tasks with no practical workaround.',
    badgeClass: 'cp-mt-priority--urgent',
  },
  {
    value: 'URGENT',
    label: 'Urgent',
    description: 'Time-sensitive emergency or outage requiring immediate response.',
    badgeClass: 'cp-mt-priority--urgent',
  },
]

const ALLOWED_PRIORITIES = new Set(PRIORITY_OPTIONS.map((item) => item.value))

function sanitizeCustomerError(err, fallback) {
  const message = getApiError(err, fallback)
  if (!message || /Exception|Traceback|org\.springframework|java\.lang/i.test(message)) {
    return fallback
  }
  return message
}

export function CustomerCreateTicketPage({
  categories = [],
  categoriesLoading = false,
  categoriesError = '',
  onRetryCategories,
  onCreated,
  onCancel,
  onBrowseKb,
}) {
  const { showToast } = useToast()
  const submitLockRef = useRef(false)

  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [priority, setPriority] = useState('MEDIUM')

  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [submitSuccess, setSubmitSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [predicting, setPredicting] = useState(false)
  const [aiError, setAiError] = useState('')
  const [prediction, setPrediction] = useState(null)
  const [suggestedArticles, setSuggestedArticles] = useState([])

  const [discardDialogOpen, setDiscardDialogOpen] = useState(false)

  useEffect(() => {
    document.getElementById('cust-ticket-subject')?.focus()
  }, [])

  const selectedPriorityMeta = useMemo(
    () => PRIORITY_OPTIONS.find((item) => item.value === priority) || PRIORITY_OPTIONS[1],
    [priority]
  )

  const isDirty = Boolean(subject.trim() || description.trim() || categoryId)
  const subjectRemaining = Math.max(0, SUBJECT_MAX - subject.length)
  const descriptionRemaining = Math.max(0, DESCRIPTION_MAX - description.length)

  function clearFieldError(name) {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  function validateForm() {
    const nextErrors = {}
    const trimmedSubject = subject.trim()
    const trimmedDescription = description.trim()

    if (!trimmedSubject) {
      nextErrors.subject = 'Subject is required.'
    } else if (trimmedSubject.length < SUBJECT_MIN) {
      nextErrors.subject = `Subject must be at least ${SUBJECT_MIN} characters.`
    } else if (trimmedSubject.length > SUBJECT_MAX) {
      nextErrors.subject = `Subject must be at most ${SUBJECT_MAX} characters.`
    }

    if (!categoryId) {
      nextErrors.categoryId = 'Please select a category.'
    } else if (
      categories.length > 0 &&
      !categories.some((cat) => Number(cat.categoryId) === Number(categoryId))
    ) {
      nextErrors.categoryId = 'Please select a valid category.'
    }

    if (!ALLOWED_PRIORITIES.has(String(priority || '').toUpperCase())) {
      nextErrors.priority = 'Please select a valid priority level.'
    }

    if (!trimmedDescription) {
      nextErrors.description = 'Description is required.'
    } else if (trimmedDescription.length < DESCRIPTION_MIN) {
      nextErrors.description = `Description must be at least ${DESCRIPTION_MIN} characters.`
    } else if (trimmedDescription.length > DESCRIPTION_MAX) {
      nextErrors.description = `Description must be at most ${DESCRIPTION_MAX} characters.`
    }

    return nextErrors
  }

  async function handleAiPreview() {
    if (predicting) return
    const trimmedSubject = subject.trim()
    const trimmedDescription = description.trim()

    if (trimmedSubject.length < SUBJECT_MIN || trimmedDescription.length < DESCRIPTION_MIN) {
      setAiError(
        `Enter a subject (${SUBJECT_MIN}+ chars) and description (${DESCRIPTION_MIN}+ chars) to get AI suggestions.`
      )
      return
    }

    setPredicting(true)
    setAiError('')
    try {
      const [classifyRes, kbRes] = await Promise.all([
        api.post('/ai/classify-preview', {
          subject: trimmedSubject,
          description: trimmedDescription,
        }),
        api.get('/kb/suggest', {
          params: {
            query: `${trimmedSubject} ${trimmedDescription}`.slice(0, 200),
            categoryId: categoryId ? Number(categoryId) : undefined,
            limit: 3,
          },
        }),
      ])
      setPrediction(classifyRes.data || null)
      setSuggestedArticles(Array.isArray(kbRes.data) ? kbRes.data : [])
    } catch (err) {
      setAiError(sanitizeCustomerError(err, 'Unable to load AI suggestions right now.'))
    } finally {
      setPredicting(false)
    }
  }

  function handleApplyPrediction() {
    if (!prediction) return
    if (prediction.predictedCategoryId) {
      const matched = categories.some(
        (cat) => Number(cat.categoryId) === Number(prediction.predictedCategoryId)
      )
      if (matched) {
        setCategoryId(String(prediction.predictedCategoryId))
        clearFieldError('categoryId')
      }
    }
    const nextPriority = String(prediction.predictedPriority || '').toUpperCase()
    if (ALLOWED_PRIORITIES.has(nextPriority)) {
      setPriority(nextPriority)
      clearFieldError('priority')
    }
    showToast('Suggested category and priority applied.', 'info')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitLockRef.current || submitting) return

    setSubmitError('')
    setSubmitSuccess('')

    const validationErrors = validateForm()
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors)
      return
    }

    submitLockRef.current = true
    setSubmitting(true)
    setFieldErrors({})

    try {
      const payload = {
        subject: subject.trim(),
        description: description.trim(),
        categoryId: Number(categoryId),
        priority: String(priority).toUpperCase(),
      }

      const { data } = await api.post('/tickets', payload)
      const createdTicketId = data?.ticketId

      if (createdTicketId) {
        setSubmitSuccess(`Ticket #${createdTicketId} created successfully.`)
        showToast(`Ticket #${createdTicketId} created successfully.`)
      } else {
        setSubmitSuccess('Your support ticket has been created.')
        showToast('Support ticket created successfully.')
      }

      await Promise.resolve(onCreated?.(data)).catch(() => null)
    } catch (err) {
      const serverFieldErrors = err?.response?.data?.fieldErrors
      let hasFieldErrors = false
      if (serverFieldErrors && typeof serverFieldErrors === 'object') {
        const mapped = {}
        for (const key of ['subject', 'description', 'categoryId', 'priority']) {
          if (serverFieldErrors[key]) {
            mapped[key] = serverFieldErrors[key]
          }
        }
        if (Object.keys(mapped).length > 0) {
          hasFieldErrors = true
          setFieldErrors(mapped)
        }
      }
      const rawMessage = err?.response?.data?.message
      const safeFieldSummary =
        rawMessage && !/Exception|Traceback|org\.springframework|java\.lang/i.test(rawMessage)
          ? rawMessage
          : 'Please review the highlighted fields and try again.'
      setSubmitError(
        hasFieldErrors
          ? safeFieldSummary
          : sanitizeCustomerError(
              err,
              'Unable to submit your ticket right now. Your inputs have been preserved.'
            )
      )
    } finally {
      submitLockRef.current = false
      setSubmitting(false)
    }
  }

  function handleRequestCancel() {
    if (submitting) return
    if (isDirty && !submitSuccess) {
      setDiscardDialogOpen(true)
      return
    }
    onCancel?.()
  }

  function handleConfirmDiscard() {
    setDiscardDialogOpen(false)
    onCancel?.()
  }

  return (
    <div className="cp-create">
      {/* 4. Page Header */}
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <div className="cp-create-nav-row">
            <button
              type="button"
              className="cp-back-btn"
              disabled={submitting}
              onClick={handleRequestCancel}
            >
              <IconChevronLeft size={15} aria-hidden="true" />
              <span>Back to My Tickets</span>
            </button>
          </div>
          <h1 className="cp-page-title">Create a Support Ticket</h1>
          <p className="cp-subtitle">
            Tell us what you need help with, and our support team will assist you.
          </p>
        </div>
      </header>

      {submitError && <Alert variant="error">{submitError}</Alert>}
      {submitSuccess && <Alert variant="success">{submitSuccess}</Alert>}

      <div className="cp-create-grid">
        {/* Main Ticket Creation Form Card */}
        <section className="cp-card cp-create-form-card" aria-label="Ticket creation form">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon" aria-hidden="true">
                <IconPlus size={18} />
              </span>
              <h2 className="cp-card-title">Ticket Details</h2>
            </div>
            <span className="cp-helper-text">Fields marked with * are required</span>
          </div>

          <div className="cp-create-form-body">
            <form className="cp-create-form ticket-form" onSubmit={handleSubmit} noValidate>
              <FormField
                label="Subject"
                htmlFor="cust-ticket-subject"
                required
                error={fieldErrors.subject}
                helper={`${subject.length}/${SUBJECT_MAX} characters (${subjectRemaining} remaining · minimum ${SUBJECT_MIN})`}
                className="cp-create-full"
              >
                <Input
                  id="cust-ticket-subject"
                  maxLength={SUBJECT_MAX}
                  required
                  disabled={submitting}
                  invalid={Boolean(fieldErrors.subject)}
                  placeholder="Enter a clear summary of your issue (e.g., Unable to download billing invoice)"
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value)
                    clearFieldError('subject')
                  }}
                />
              </FormField>

              <FormField
                label="Category"
                htmlFor="cust-ticket-category"
                required
                error={fieldErrors.categoryId}
                helper={
                  categoriesLoading
                    ? 'Loading available support categories...'
                    : categoriesError
                      ? undefined
                      : 'Choose the support area that best fits your request.'
                }
              >
                <Select
                  id="cust-ticket-category"
                  required
                  disabled={submitting || categoriesLoading}
                  invalid={Boolean(fieldErrors.categoryId || categoriesError)}
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value)
                    clearFieldError('categoryId')
                  }}
                >
                  <option value="">
                    {categoriesLoading ? 'Loading categories...' : 'Select a category...'}
                  </option>
                  {categories.map((category) => (
                    <option key={category.categoryId} value={category.categoryId}>
                      {category.categoryName}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField
                label="Priority"
                htmlFor="cust-ticket-priority"
                required
                error={fieldErrors.priority}
                helper={selectedPriorityMeta.description}
              >
                <Select
                  id="cust-ticket-priority"
                  required
                  disabled={submitting}
                  invalid={Boolean(fieldErrors.priority)}
                  value={priority}
                  onChange={(e) => {
                    setPriority(e.target.value)
                    clearFieldError('priority')
                  }}
                >
                  {PRIORITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </FormField>

              {categoriesError && (
                <div className="cp-create-full cp-category-error-box" role="alert">
                  <div className="cp-category-error-copy">
                    <IconAlert size={16} aria-hidden="true" />
                    <span>{categoriesError}</span>
                  </div>
                  {onRetryCategories && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={categoriesLoading}
                      onClick={onRetryCategories}
                    >
                      <IconRefresh size={14} />
                      Retry Categories
                    </Button>
                  )}
                </div>
              )}

              <FormField
                label="Description"
                htmlFor="cust-ticket-desc"
                required
                error={fieldErrors.description}
                helper={`${description.length}/${DESCRIPTION_MAX} characters (${descriptionRemaining} remaining · minimum ${DESCRIPTION_MIN})`}
                className="cp-create-full"
              >
                <Textarea
                  id="cust-ticket-desc"
                  required
                  rows={7}
                  maxLength={DESCRIPTION_MAX}
                  disabled={submitting}
                  invalid={Boolean(fieldErrors.description)}
                  placeholder="Provide detailed steps to reproduce the problem, what you expected to happen, any error message shown, and relevant order or account context..."
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value)
                    clearFieldError('description')
                  }}
                />
              </FormField>

              <div className="cp-create-full cp-create-actions">
                <div className="cp-create-secondary-actions">
                  <Button
                    type="button"
                    variant="soft"
                    size="sm"
                    loading={predicting}
                    disabled={submitting || predicting}
                    onClick={handleAiPreview}
                  >
                    <IconSparkles size={15} />
                    {predicting ? 'Analyzing...' : 'AI Suggest & Help'}
                  </Button>
                </div>

                <div className="cp-create-primary-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={submitting}
                    onClick={handleRequestCancel}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={submitting}
                    disabled={submitting}
                  >
                    <IconPlus size={15} />
                    {submitting ? 'Submitting...' : 'Submit Ticket'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </section>

        {/* Right Helpful Side Column */}
        <aside className="cp-create-side" aria-label="Ticket submission guidance">
          {/* AI Suggestions & Helpful KB Articles */}
          <section className="cp-card" aria-label="AI suggestions and knowledge base help">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon cp-head-icon--purple" aria-hidden="true">
                  <IconSparkles size={18} />
                </span>
                <h2 className="cp-card-title">Smart Suggestions</h2>
              </div>
            </div>
            <div className="cp-create-side-body">
              {aiError && <Alert variant="error">{aiError}</Alert>}

              {prediction ? (
                <div className="cp-ai-preview-box">
                  <div className="cp-ai-preview-top">
                    <Badge tone="brand">
                      <IconSparkles size={12} />
                      AI Classification
                    </Badge>
                    <Button variant="link" onClick={handleApplyPrediction}>
                      Apply Category &amp; Priority
                    </Button>
                  </div>
                  <dl className="cp-ai-preview-meta">
                    <div>
                      <dt>Suggested Category</dt>
                      <dd>{prediction.predictedCategoryName || 'General'}</dd>
                    </div>
                    <div>
                      <dt>Suggested Priority</dt>
                      <dd>{prediction.predictedPriority || 'MEDIUM'}</dd>
                    </div>
                  </dl>
                  {prediction.issueSummary && (
                    <p className="cp-helper-text" style={{ margin: 0 }}>
                      {prediction.issueSummary}
                    </p>
                  )}
                </div>
              ) : (
                <p className="cp-body-text" style={{ margin: 0, color: '#475569' }}>
                  Enter your subject and description, then select{' '}
                  <strong>AI Suggest &amp; Help</strong> to preview recommended category, priority,
                  and related self-service guides.
                </p>
              )}

              {suggestedArticles.length > 0 && (
                <div className="cp-kb-suggestions">
                  <div className="cp-kb-suggestions-head">
                    <span className="cp-field-label-inline">
                      <IconBook size={14} aria-hidden="true" />
                      Related Knowledge Base Articles
                    </span>
                    {onBrowseKb && (
                      <button type="button" className="cp-link-btn" onClick={onBrowseKb}>
                        Open KB
                      </button>
                    )}
                  </div>
                  <ul className="cp-kb-suggest-list">
                    {suggestedArticles.map((art) => (
                      <li key={art.articleId} className="cp-kb-suggest-item">
                        <strong>{art.title}</strong>
                        <span>
                          {art.content && art.content.length > 110
                            ? `${art.content.slice(0, 110)}...`
                            : art.content}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>

          {/* Priority Levels Guide */}
          <section className="cp-card" aria-labelledby="cp-priority-guide-heading">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon cp-head-icon--orange" aria-hidden="true">
                  <IconBolt size={18} />
                </span>
                <h2 id="cp-priority-guide-heading" className="cp-card-title">
                  Priority Guide
                </h2>
              </div>
            </div>
            <div className="cp-create-side-body">
              <ul className="cp-priority-guide-list">
                {PRIORITY_OPTIONS.map((item) => {
                  const isActive = item.value === priority
                  return (
                    <li
                      key={item.value}
                      className={`cp-priority-guide-item ${isActive ? 'is-selected' : ''}`}
                    >
                      <span className={`cp-mt-badge ${item.badgeClass}`}>{item.label}</span>
                      <span className="cp-priority-guide-desc">{item.description}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>

          {/* Attachments Capability Notice */}
          <section className="cp-card" aria-label="Attachments support status">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconFileText size={18} />
                </span>
                <h2 className="cp-card-title">Attachments</h2>
              </div>
            </div>
            <div className="cp-create-side-body">
              <div className="cp-attachment-notice">
                <IconClock size={16} aria-hidden="true" />
                <div>
                  <strong>File uploads are not supported yet.</strong>
                  <p>
                    The current ticket creation API does not accept file attachments. Include key
                    error codes, URLs, or steps inside the Description field above.
                  </p>
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={discardDialogOpen}
        title="Discard Ticket Draft?"
        message="You have unsaved details in this support ticket. Discard your draft and return to My Tickets?"
        confirmLabel="Discard Draft"
        onConfirm={handleConfirmDiscard}
        onCancel={() => setDiscardDialogOpen(false)}
      />
    </div>
  )
}
