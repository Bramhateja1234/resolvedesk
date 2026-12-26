import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import {
  AI_FALLBACK_CATEGORIES,
  AI_FALLBACK_UNAVAILABLE_BANNER,
  CUSTOMER_AI_FALLBACK_QUESTIONS,
  FEATURED_AI_FALLBACK_QUESTIONS,
  findPredefinedQuestionMatch,
} from '../../data/customerAiFallbackData'
import { Button } from '../ui/Button'
import { Alert, LoadingState } from '../ui/Feedback'
import { FormField, Input, Textarea } from '../ui/FormControls'
import {
  IconAlert,
  IconArrowRight,
  IconBook,
  IconCheck,
  IconClock,
  IconClose,
  IconList,
  IconPlus,
  IconRefresh,
  IconSend,
  IconShield,
  IconSparkles,
  IconTicket,
} from '../ui/Icons'

const MAX_MESSAGE_CHARS = 4000
const CHAT_TIMEOUT_MS = 20000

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

const KB_PRIORITY_TERMS = [
  'password',
  'login',
  'billing',
  'invoice',
  'payment',
  'refund',
  'account',
  'security',
  'notification',
  'profile',
  'access',
]

const KB_STOP_WORDS = new Set([
  'about', 'after', 'before', 'cannot', 'check', 'clear', 'could', 'create', 'details',
  'draft', 'explain', 'from', 'give', 'help', 'include', 'into', 'issue', 'issues',
  'make', 'monthly', 'need', 'please', 'prepare', 'reporting', 'should', 'step', 'steps',
  'support', 'that', 'there', 'these', 'this', 'ticket', 'tickets', 'troubleshooting',
  'twice', 'understand', 'using', 'want', 'what', 'when', 'where', 'which', 'with',
  'work', 'write', 'your',
])

function extractKbSearchKeyword(text) {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 4 && !KB_STOP_WORDS.has(word))

  const priorityHit = KB_PRIORITY_TERMS.find((term) => tokens.includes(term))
  if (priorityHit) return priorityHit
  return tokens[0] || ''
}

function sanitizeSafeError(err, fallback) {
  const raw = getApiError(err, fallback)
  if (
    !raw ||
    /Exception|Traceback|StackTrace|org\.springframework|java\.lang|OPENAI_API_KEY|Bearer\s+/i.test(
      raw
    )
  ) {
    return fallback
  }
  return raw
}

function classifyChatFailure(err) {
  const status = err?.response?.status
  const rawMessage = String(err?.response?.data?.message || err?.message || '')
  const isTimeout =
    err?.code === 'ECONNABORTED' || /timeout|timed out/i.test(rawMessage)
  const isQuotaOrRateLimit =
    status === 429 ||
    /quota|insufficient_quota|rate.?limit|exceeded your current quota/i.test(rawMessage)
  const isEmptyReply = rawMessage === 'Empty AI response'

  if (isTimeout) {
    return {
      kind: 'timeout',
      activatesFallback: true,
      message:
        'The AI service timed out before responding. Switched to offline predefined help mode—click Retry AI to try reconnecting later.',
    }
  }
  if (isQuotaOrRateLimit) {
    return {
      kind: 'rate_limit',
      activatesFallback: true,
      message:
        'The AI service quota or rate limit was reached. Switched to offline predefined help mode—use the 30 help topics below or click Retry AI.',
    }
  }
  if (status === 400) {
    return {
      kind: 'validation',
      activatesFallback: false,
      message: sanitizeSafeError(
        err,
        'Your message could not be processed. Keep your prompt between 1 and 4,000 characters.'
      ),
    }
  }
  if (status === 401) {
    return {
      kind: 'unauthorized',
      activatesFallback: false,
      message: 'Your session has expired. Please sign in again to continue using the AI Assistant.',
    }
  }
  if (status === 403) {
    return {
      kind: 'forbidden',
      activatesFallback: false,
      message:
        'You do not have permission to access this AI action. Please verify your customer account access.',
    }
  }
  if (isEmptyReply) {
    return {
      kind: 'unavailable',
      activatesFallback: true,
      message:
        'The AI service returned an empty response. Switched to offline predefined help mode—click Retry AI to try reconnecting later.',
    }
  }
  if (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    status >= 500 ||
    /temporarily unavailable|not configured|service unavailable/i.test(rawMessage)
  ) {
    return {
      kind: 'unavailable',
      activatesFallback: true,
      message:
        'Live AI responses are currently unavailable (service unconfigured, offline, or OpenAI quota reached). Predefined help questions and answers remain available locally.',
    }
  }
  if (!err?.response) {
    return {
      kind: 'network',
      activatesFallback: true,
      message:
        'Could not reach the AI backend due to a network interruption. Offline predefined help answers work locally without backend connectivity.',
    }
  }
  return {
    kind: 'error',
    activatesFallback: false,
    message: sanitizeSafeError(
      err,
      'Unable to generate a live AI response right now. Please try again.'
    ),
  }
}

function formatMessageTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatTicketDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

export function CustomerAiAssistantPage({
  tickets = [],
  onOpenTicket,
  onOpenArticle,
  onCreateTicket,
  onBrowseKb,
  onNavigateTickets,
}) {
  const sendingRef = useRef(false)
  const retryLockRef = useRef(false)
  const triageLockRef = useRef(false)
  const streamRef = useRef(null)
  const helpSectionRef = useRef(null)
  const nextMessageIdRef = useRef(1)

  const [aiStatus, setAiStatus] = useState({
    loading: true,
    mode: 'checking', // 'checking' | 'real' | 'fallback'
    configured: false,
    model: '',
  })
  const [retryState, setRetryState] = useState({
    busy: false,
    tone: '',
    message: '',
  })

  const [messages, setMessages] = useState([])
  const [draftInput, setDraftInput] = useState('')
  const [validationError, setValidationError] = useState('')
  const [sending, setSending] = useState(false)
  const [lastFailedPrompt, setLastFailedPrompt] = useState('')
  const [chatNoticeError, setChatNoticeError] = useState('')

  const [activeCategoryId, setActiveCategoryId] = useState('ALL')
  const [showAllQuestions, setShowAllQuestions] = useState(false)

  const [kbQuery, setKbQuery] = useState('')
  const [kbSuggestions, setKbSuggestions] = useState([])
  const [kbLoading, setKbLoading] = useState(false)
  const [kbError, setKbError] = useState('')

  const [triageSubject, setTriageSubject] = useState('')
  const [triageDescription, setTriageDescription] = useState('')
  const [triageError, setTriageError] = useState('')
  const [triageLoading, setTriageLoading] = useState(false)
  const [triageResult, setTriageResult] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function fetchInitialAiStatus() {
      try {
        const { data } = await api.get('/ai/status', { timeout: 10000 })
        if (cancelled) return
        const configured = Boolean(data?.configured)
        setAiStatus({
          loading: false,
          mode: configured ? 'real' : 'fallback',
          configured,
          model: data?.model || '',
        })
        if (!configured) {
          setShowAllQuestions(true)
        }
      } catch {
        if (cancelled) return
        setAiStatus({
          loading: false,
          mode: 'fallback',
          configured: false,
          model: '',
        })
        setShowAllQuestions(true)
      }
    }

    fetchInitialAiStatus()
    return () => {
      cancelled = true
    }
  }, [])

  const handleRetryAi = useCallback(async () => {
    if (retryLockRef.current || sendingRef.current) return
    retryLockRef.current = true
    setRetryState({ busy: true, tone: '', message: '' })

    try {
      const { data } = await api.get('/ai/status', { timeout: 10000 })
      const configured = Boolean(data?.configured)
      const model = data?.model || ''

      if (!configured) {
        setAiStatus({ loading: false, mode: 'fallback', configured: false, model })
        setShowAllQuestions(true)
        setRetryState({
          busy: false,
          tone: 'error',
          message:
            'AI service is still unconfigured on the server. Continuing in offline predefined help mode.',
        })
        return
      }

      // Probe live chat endpoint once to confirm provider quota and connectivity
      const probePrompt =
        lastFailedPrompt || 'Confirm connectivity in one brief sentence for ResolveDesk customer help.'
      const { data: chatData } = await api.post(
        '/ai/chat',
        { message: probePrompt },
        { timeout: CHAT_TIMEOUT_MS }
      )
      const replyText = String(chatData?.response || '').trim()
      if (!replyText) {
        throw new Error('Empty AI response')
      }

      setAiStatus({ loading: false, mode: 'real', configured: true, model })
      setChatNoticeError('')
      setRetryState({
        busy: false,
        tone: 'success',
        message: 'Reconnected to ResolveDesk AI! Real AI mode is active again.',
      })

      if (lastFailedPrompt && replyText) {
        const assistantId = `msg-${nextMessageIdRef.current++}`
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            text: replyText,
            model: model || 'AI Assistant',
            createdAt: new Date().toISOString(),
          },
        ])
        setLastFailedPrompt('')
      }
    } catch (err) {
      const failure = classifyChatFailure(err)
      setAiStatus((prev) => ({
        loading: false,
        mode: 'fallback',
        configured: false,
        model: prev.model,
      }))
      setShowAllQuestions(true)
      setRetryState({
        busy: false,
        tone: 'error',
        message:
          failure.kind === 'rate_limit' || failure.kind === 'unavailable'
            ? 'AI service is still unavailable (offline or quota limit reached). Remaining in predefined help fallback mode.'
            : 'Could not reconnect to the AI service right now. Remaining in predefined help fallback mode.',
      })
    } finally {
      retryLockRef.current = false
    }
  }, [lastFailedPrompt])

  const fetchKbSuggestions = useCallback(async (queryText) => {
    const clean = String(queryText || '').trim()
    if (clean.length < 2) {
      setKbSuggestions([])
      setKbError('')
      return
    }
    setKbQuery(clean)
    setKbLoading(true)
    setKbError('')
    try {
      const { data } = await api.get('/kb/suggest', {
        params: { query: clean.slice(0, 200), limit: 3 },
      })
      const initialMatches = Array.isArray(data) ? data.slice(0, 3) : []
      if (initialMatches.length > 0) {
        setKbSuggestions(initialMatches)
        return
      }

      const keyword = extractKbSearchKeyword(clean)
      if (!keyword || keyword === clean.toLowerCase()) {
        setKbSuggestions([])
        return
      }

      const { data: keywordData } = await api.get('/kb/suggest', {
        params: { query: keyword, limit: 3 },
      })
      const keywordMatches = Array.isArray(keywordData) ? keywordData.slice(0, 3) : []
      setKbSuggestions(keywordMatches)
      if (keywordMatches.length > 0) {
        setKbQuery(keyword)
      }
    } catch (err) {
      setKbSuggestions([])
      setKbError(sanitizeSafeError(err, 'Could not match Knowledge Base articles right now.'))
    } finally {
      setKbLoading(false)
    }
  }, [])

  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.scrollTop = streamRef.current.scrollHeight
    }
  }, [messages.length, sending, chatNoticeError])

  const recentTickets = useMemo(() => {
    return [...tickets]
      .sort(
        (a, b) =>
          new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
      )
      .slice(0, 3)
  }, [tickets])

  const lastCustomerMessage = useMemo(() => {
    for (let idx = messages.length - 1; idx >= 0; idx -= 1) {
      if (messages[idx].role === 'customer') return messages[idx].text
    }
    return ''
  }, [messages])

  const visibleQuestionGroups = useMemo(() => {
    if (activeCategoryId !== 'ALL') {
      const cat = AI_FALLBACK_CATEGORIES.find((c) => c.id === activeCategoryId)
      const items = CUSTOMER_AI_FALLBACK_QUESTIONS.filter(
        (q) => q.categoryId === activeCategoryId
      )
      return cat ? [{ ...cat, items }] : []
    }

    if (!showAllQuestions) {
      return [
        {
          id: 'featured',
          name: 'Suggested Help Questions',
          items: FEATURED_AI_FALLBACK_QUESTIONS,
        },
      ]
    }

    return AI_FALLBACK_CATEGORIES.map((cat) => ({
      ...cat,
      items: CUSTOMER_AI_FALLBACK_QUESTIONS.filter((q) => q.categoryId === cat.id),
    }))
  }, [activeCategoryId, showAllQuestions])

  const availabilityBadge = useMemo(() => {
    if (aiStatus.loading || aiStatus.mode === 'checking') {
      return {
        toneClass: 'cp-ai-status-pill--neutral',
        label: 'Checking AI availability...',
      }
    }
    if (aiStatus.mode === 'fallback') {
      return {
        toneClass: 'cp-ai-status-pill--warning',
        label: 'Offline Predefined Help Mode (AI Unavailable)',
      }
    }
    return {
      toneClass: 'cp-ai-status-pill--ready',
      label: `AI Online${aiStatus.model ? ` · ${aiStatus.model}` : ''}`,
    }
  }, [aiStatus])

  function appendFallbackResponse(questionItem, { introNote = '', matchedQuestion = '' } = {}) {
    const fallbackId = `msg-${nextMessageIdRef.current++}`
    setMessages((prev) => [
      ...prev,
      {
        id: fallbackId,
        role: 'fallback',
        category: questionItem.category,
        questionNumber: questionItem.number,
        questionTitle: matchedQuestion || questionItem.question,
        introNote,
        text: questionItem.answer,
        createdAt: new Date().toISOString(),
      },
    ])
  }

  function appendOfflineCustomNotice(promptText) {
    const noticeId = `msg-${nextMessageIdRef.current++}`
    setMessages((prev) => [
      ...prev,
      {
        id: noticeId,
        role: 'fallback',
        category: 'Offline Help Guidance',
        questionTitle: `No exact predefined match for "${promptText.slice(0, 80)}${promptText.length > 80 ? '...' : ''}"`,
        text: 'Live AI chat is temporarily unavailable, so custom AI answers cannot be generated right now. Please browse our 30 predefined help questions across the 5 categories above, click Retry AI to reconnect, or open Create Ticket for agent assistance.',
        createdAt: new Date().toISOString(),
      },
    ])
  }

  async function sendToRealAi(promptText, predefinedItem = null) {
    if (sendingRef.current) return
    sendingRef.current = true
    setSending(true)
    setChatNoticeError('')
    setRetryState({ busy: false, tone: '', message: '' })

    const customerMsgId = `msg-${nextMessageIdRef.current++}`
    setMessages((prev) => [
      ...prev,
      {
        id: customerMsgId,
        role: 'customer',
        text: promptText,
        createdAt: new Date().toISOString(),
      },
    ])
    setDraftInput('')

    fetchKbSuggestions(promptText)

    try {
      const { data } = await api.post(
        '/ai/chat',
        { message: promptText },
        { timeout: CHAT_TIMEOUT_MS }
      )
      const replyText = String(data?.response || '').trim()
      if (!replyText) {
        throw new Error('Empty AI response')
      }

      setLastFailedPrompt('')
      const assistantId = `msg-${nextMessageIdRef.current++}`
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: 'assistant',
          text: replyText,
          model: aiStatus.model || 'AI Assistant',
          createdAt: new Date().toISOString(),
        },
      ])
    } catch (err) {
      const failure = classifyChatFailure(err)
      if (!failure.activatesFallback) {
        setChatNoticeError(failure.message)
      } else {
        setAiStatus((prev) => ({
          loading: false,
          mode: 'fallback',
          configured: false,
          model: prev.model,
        }))
        setShowAllQuestions(true)

        if (predefinedItem) {
          appendFallbackResponse(predefinedItem, {
            introNote:
              'Live AI could not respond right now. Switched to offline fallback and displaying the predefined help answer:',
          })
          setLastFailedPrompt('')
        } else {
          const matched = findPredefinedQuestionMatch(promptText)
          if (matched) {
            appendFallbackResponse(matched, {
              matchedQuestion: matched.question,
              introNote:
                'Live AI could not respond right now. Switched to offline fallback with the closest predefined help guide:',
            })
            setLastFailedPrompt('')
          } else {
            setLastFailedPrompt(promptText)
            setChatNoticeError(failure.message)
          }
        }
      }
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  function scrollConversationIntoView() {
    const chatCard = streamRef.current?.closest?.('section')
    chatCard?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }

  function handleSelectPredefinedQuestion(item) {
    if (!item || sendingRef.current || retryLockRef.current) return
    setValidationError('')
    setChatNoticeError('')

    if (aiStatus.mode === 'fallback') {
      const customerMsgId = `msg-${nextMessageIdRef.current++}`
      setMessages((prev) => [
        ...prev,
        {
          id: customerMsgId,
          role: 'customer',
          text: item.question,
          createdAt: new Date().toISOString(),
        },
      ])
      appendFallbackResponse(item)
      scrollConversationIntoView()
      return
    }

    scrollConversationIntoView()
    sendToRealAi(item.question, item)
  }

  function handleFormSubmit(event) {
    event?.preventDefault()
    if (sendingRef.current || retryLockRef.current) return

    const text = String(draftInput || '').trim()
    if (!text) {
      setValidationError('Please enter a support question before sending.')
      return
    }
    if (text.length > MAX_MESSAGE_CHARS) {
      setValidationError(
        `Message must be ${MAX_MESSAGE_CHARS.toLocaleString()} characters or fewer.`
      )
      return
    }

    setValidationError('')
    setChatNoticeError('')

    if (aiStatus.mode === 'fallback') {
      const customerMsgId = `msg-${nextMessageIdRef.current++}`
      setMessages((prev) => [
        ...prev,
        {
          id: customerMsgId,
          role: 'customer',
          text,
          createdAt: new Date().toISOString(),
        },
      ])
      setDraftInput('')

      const matched = findPredefinedQuestionMatch(text)
      if (matched) {
        appendFallbackResponse(matched, {
          matchedQuestion: matched.question,
          introNote: 'Matched predefined help answer (Offline Fallback — Not AI-Generated):',
        })
      } else {
        appendOfflineCustomNotice(text)
      }
      return
    }

    sendToRealAi(text, null)
  }

  function handleComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleFormSubmit(event)
    }
  }

  function handleClearConversation() {
    if (sendingRef.current || retryLockRef.current) return
    setMessages([])
    setValidationError('')
    setChatNoticeError('')
    setLastFailedPrompt('')
    setKbQuery('')
    setKbSuggestions([])
    setKbError('')
  }

  function handleReturnToSuggestions() {
    setActiveCategoryId('ALL')
    setShowAllQuestions(false)
    helpSectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }

  function handleFillTriageFromPrompt() {
    const source = lastCustomerMessage || draftInput.trim()
    if (!source) return
    const firstSentence = source.split(/[\n.!?]/)[0]?.trim() || source
    const safeSubject =
      firstSentence.length >= 3
        ? firstSentence.slice(0, 120)
        : `Support request: ${source.slice(0, 100)}`
    setTriageSubject(safeSubject)
    setTriageDescription(source.length >= 5 ? source : `${source} - customer support request`)
    setTriageError('')
  }

  async function handleAnalyzeDraft(event) {
    event.preventDefault()
    if (triageLockRef.current) return

    const cleanSubject = triageSubject.trim()
    const cleanDescription = triageDescription.trim()

    if (cleanSubject.length < 3 || cleanSubject.length > 200) {
      setTriageError('Draft subject must be between 3 and 200 characters.')
      return
    }
    if (cleanDescription.length < 5 || cleanDescription.length > 5000) {
      setTriageError('Draft description must be between 5 and 5,000 characters.')
      return
    }

    triageLockRef.current = true
    setTriageLoading(true)
    setTriageError('')
    try {
      const { data } = await api.post('/ai/classify-preview', {
        subject: cleanSubject,
        description: cleanDescription,
      })
      setTriageResult(data || null)
      fetchKbSuggestions(`${cleanSubject} ${cleanDescription}`)
    } catch (err) {
      setTriageError(
        sanitizeSafeError(err, 'Unable to analyze ticket draft right now. Please try again.')
      )
    } finally {
      triageLockRef.current = false
      setTriageLoading(false)
    }
  }

  const charCount = draftInput.length
  const overCharLimit = charCount > MAX_MESSAGE_CHARS
  const isFallbackMode = aiStatus.mode === 'fallback'

  return (
    <div className="cp-ai-page">
      {/* Page Header */}
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <div className="cp-ai-title-row">
            <h1 className="cp-page-title">AI Assistant</h1>
            <span
              className={`cp-ai-status-pill ${availabilityBadge.toneClass}`}
              role="status"
              aria-live="polite"
            >
              <span className="cp-ai-status-dot" aria-hidden="true" />
              {availabilityBadge.label}
            </span>
          </div>
          <p className="cp-subtitle">
            Ask support questions, explore 30 curated help topics across 5 categories, or prepare a
            new ticket with Knowledge Base guidance.
          </p>
        </div>

        <div className="cp-ai-header-actions">
          {messages.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              disabled={sending || retryState.busy}
              onClick={handleClearConversation}
            >
              <IconClose size={14} />
              Clear Conversation
            </Button>
          )}
        </div>
      </header>

      {/* Session Persistence & Privacy Notice */}
      <div className="cp-ai-disclosure" role="note">
        <span className="cp-ai-disclosure-icon" aria-hidden="true">
          <IconShield size={16} />
        </span>
        <span>
          Conversations are stored for your current session only and are not saved permanently if
          you refresh or leave. Private agent notes and other customers&apos; tickets are never
          accessible.
        </span>
      </div>

      {/* Mode B Fallback Banner */}
      {isFallbackMode && (
        <div className="cp-ai-fallback-banner" role="status" aria-live="polite">
          <div className="cp-ai-fallback-banner-copy">
            <div className="cp-ai-fallback-banner-title">
              <IconAlert size={17} />
              <span>{AI_FALLBACK_UNAVAILABLE_BANNER}</span>
            </div>
            <p className="cp-ai-fallback-banner-sub">
              Predefined answers work locally without calling OpenAI and are clearly marked as
              predefined help guides—not AI-generated responses.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={retryState.busy || sending}
            onClick={handleRetryAi}
          >
            <IconRefresh size={14} />
            {retryState.busy ? 'Retrying AI...' : 'Retry AI'}
          </Button>
        </div>
      )}

      {retryState.message && (
        <Alert variant={retryState.tone === 'success' ? 'success' : 'warning'}>
          <span>{retryState.message}</span>
        </Alert>
      )}

      {/* Main Two-Column Workspace */}
      <div className="cp-ai-layout">
        {/* Left: Chat Conversation + 30 Predefined Help Questions */}
        <div className="cp-ai-main-col">
          <section className="cp-card cp-ai-chat-card" aria-label="AI Support Conversation">
            <div className="cp-card-head cp-ai-chat-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconSparkles size={17} />
                </span>
                <h2 className="cp-card-title">Support Conversation</h2>
              </div>
              <div className="cp-ai-head-right">
                {messages.length > 0 && (
                  <button
                    type="button"
                    className="cp-link-btn"
                    onClick={handleReturnToSuggestions}
                  >
                    Back to Suggestions
                  </button>
                )}
                <span className="cp-ai-message-count">
                  {messages.length} {messages.length === 1 ? 'message' : 'messages'}
                </span>
              </div>
            </div>

            <div ref={streamRef} className="cp-ai-stream" aria-live="polite">
              {messages.length === 0 ? (
                <div className="cp-ai-empty">
                  <div className="cp-ai-empty-icon" aria-hidden="true">
                    <IconSparkles size={22} />
                  </div>
                  <h3 className="cp-ai-empty-title">
                    {isFallbackMode
                      ? 'Offline Help Ready — Choose Any of the 30 Help Topics Below'
                      : 'How can ResolveDesk AI assist you today?'}
                  </h3>
                  <p className="cp-ai-empty-copy">
                    {isFallbackMode
                      ? 'Click any predefined question across the 5 categories below for immediate step-by-step instructions, or search by keyword below.'
                      : 'Ask any support question below or click one of the curated help topics to get started.'}
                  </p>
                </div>
              ) : (
                <div className="cp-ai-messages-list">
                  {messages.map((msg) => {
                    const isCustomer = msg.role === 'customer'
                    const isFallbackReply = msg.role === 'fallback'
                    const timeText = formatMessageTime(msg.createdAt)
                    return (
                      <article
                        key={msg.id}
                        className={`cp-ai-bubble-row ${isCustomer ? 'is-customer' : 'is-assistant'}`}
                      >
                        <div
                          className={`cp-ai-bubble ${
                            isCustomer
                              ? 'cp-ai-bubble--customer'
                              : isFallbackReply
                                ? 'cp-ai-bubble--fallback'
                                : 'cp-ai-bubble--assistant'
                          }`}
                        >
                          <div className="cp-ai-bubble-meta">
                            <span className="cp-ai-bubble-sender">
                              {isCustomer
                                ? 'You'
                                : isFallbackReply
                                  ? 'Predefined Help · Offline Fallback (Not AI-Generated)'
                                  : msg.model
                                    ? `AI Assistant (${msg.model})`
                                    : 'AI Assistant'}
                            </span>
                            {timeText && <span className="cp-ai-bubble-time">{timeText}</span>}
                          </div>

                          {isFallbackReply && msg.introNote && (
                            <p className="cp-ai-bubble-intro">{msg.introNote}</p>
                          )}

                          {isFallbackReply && (msg.category || msg.questionTitle) && (
                            <div className="cp-ai-fallback-meta-bar">
                              {msg.category && (
                                <span className="cp-ai-fallback-cat-tag">{msg.category}</span>
                              )}
                              {msg.questionTitle && (
                                <span className="cp-ai-fallback-topic-title">
                                  {msg.questionNumber ? `Q${msg.questionNumber}: ` : ''}
                                  {msg.questionTitle}
                                </span>
                              )}
                            </div>
                          )}

                          <p className="cp-ai-bubble-text">{msg.text}</p>

                          {!isCustomer && (
                            <div className="cp-ai-bubble-actions">
                              <button
                                type="button"
                                className="cp-ai-inline-link"
                                onClick={handleReturnToSuggestions}
                              >
                                Ask another question / Back to suggestions
                              </button>
                              <button
                                type="button"
                                className="cp-ai-inline-link"
                                onClick={() => onCreateTicket?.()}
                              >
                                Open Create Ticket
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}

              {sending && (
                <div className="cp-ai-thinking" role="status" aria-live="polite">
                  <span className="cp-ai-thinking-dot" aria-hidden="true" />
                  <span>Generating AI response...</span>
                </div>
              )}

              {chatNoticeError && (
                <div className="cp-ai-error-box" role="alert">
                  <div className="cp-ai-error-head">
                    <IconAlert size={16} />
                    <strong>Live AI Response Unavailable</strong>
                  </div>
                  <p className="cp-ai-error-msg">{chatNoticeError}</p>
                  <div className="cp-ai-error-actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={retryState.busy || sending}
                      onClick={handleRetryAi}
                    >
                      <IconRefresh size={14} />
                      {retryState.busy ? 'Retrying AI...' : 'Retry AI'}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => onCreateTicket?.()}>
                      <IconPlus size={14} />
                      Create Support Ticket
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <form className="cp-ai-composer" onSubmit={handleFormSubmit} noValidate>
              {validationError && (
                <Alert variant="error">
                  <span>{validationError}</span>
                </Alert>
              )}

              <FormField
                label={
                  isFallbackMode
                    ? 'Search offline predefined answers or prepare a prompt'
                    : 'Ask a support question'
                }
                htmlFor="cp-ai-message-input"
                hint={
                  isFallbackMode
                    ? 'Offline mode matches your message against the 30 curated answers locally without calling OpenAI.'
                    : 'Press Enter to send or Shift+Enter for a new line.'
                }
              >
                <Textarea
                  id="cp-ai-message-input"
                  rows={3}
                  value={draftInput}
                  disabled={sending}
                  placeholder={
                    isFallbackMode
                      ? 'Type keywords (e.g., reopen ticket, password, feedback) or select any topic below...'
                      : 'Describe your question, error message, or ask help drafting a support ticket...'
                  }
                  onChange={(event) => {
                    setDraftInput(event.target.value)
                    if (validationError) setValidationError('')
                  }}
                  onKeyDown={handleComposerKeyDown}
                />
              </FormField>

              <div className="cp-ai-composer-footer">
                <span
                  className={`cp-ai-char-count ${overCharLimit ? 'is-over' : ''}`}
                  aria-live="polite"
                >
                  {charCount.toLocaleString()} / {MAX_MESSAGE_CHARS.toLocaleString()} characters
                </span>

                <div className="cp-ai-composer-buttons">
                  <Button type="submit" variant="primary" size="md" disabled={sending}>
                    <IconSend size={15} />
                    {sending
                      ? 'Sending...'
                      : isFallbackMode
                        ? 'Find Answer Offline'
                        : 'Send'}
                  </Button>
                </div>
              </div>
            </form>
          </section>

          {/* 30 Predefined Help Questions Across 5 Categories */}
          <section
            ref={helpSectionRef}
            className="cp-card cp-ai-faq-card"
            aria-label="Predefined Help Questions"
          >
            <div className="cp-card-head cp-ai-faq-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconList size={17} />
                </span>
                <div>
                  <h2 className="cp-card-title">
                    {activeCategoryId === 'ALL' && !showAllQuestions
                      ? 'Suggested Questions (6 of 30)'
                      : activeCategoryId === 'ALL'
                        ? 'All Help Questions (30)'
                        : `${AI_FALLBACK_CATEGORIES.find((c) => c.id === activeCategoryId)?.name || 'Category'} (6)`}
                  </h2>
                </div>
              </div>

              <div className="cp-ai-faq-controls">
                {(!showAllQuestions || activeCategoryId !== 'ALL') ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setActiveCategoryId('ALL')
                      setShowAllQuestions(true)
                    }}
                  >
                    View All Questions (30)
                  </Button>
                ) : null}

                {(showAllQuestions || activeCategoryId !== 'ALL') && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setActiveCategoryId('ALL')
                      setShowAllQuestions(false)
                    }}
                  >
                    Back to Suggestions (6)
                  </Button>
                )}
              </div>
            </div>

            {/* 5 Category Tabs */}
            <div className="cp-ai-category-bar" role="tablist" aria-label="Help question categories">
              <button
                type="button"
                role="tab"
                aria-selected={activeCategoryId === 'ALL' && !showAllQuestions}
                className={`cp-ai-cat-tab ${
                  activeCategoryId === 'ALL' && !showAllQuestions ? 'active' : ''
                }`}
                onClick={() => {
                  setActiveCategoryId('ALL')
                  setShowAllQuestions(false)
                }}
              >
                Featured (6)
              </button>

              {AI_FALLBACK_CATEGORIES.map((category) => {
                const isSelected = activeCategoryId === category.id
                return (
                  <button
                    key={category.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`cp-ai-cat-tab ${isSelected ? 'active' : ''}`}
                    onClick={() => setActiveCategoryId(category.id)}
                  >
                    {category.name}
                  </button>
                )
              })}
            </div>

            {/* Question Groups & Clickable Cards */}
            <div className="cp-ai-faq-body">
              {visibleQuestionGroups.map((group) => (
                <div key={group.id} className="cp-ai-faq-group">
                  <div className="cp-ai-faq-group-header">
                    <h3 className="cp-ai-faq-group-title">{group.name}</h3>
                    <span className="cp-ai-faq-group-count">
                      {group.items.length} {group.items.length === 1 ? 'question' : 'questions'}
                    </span>
                  </div>

                  <div className="cp-ai-prompts-grid">
                    {group.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="cp-ai-prompt-btn"
                        disabled={sending || retryState.busy}
                        onClick={() => handleSelectPredefinedQuestion(item)}
                      >
                        <div className="cp-ai-prompt-top">
                          <span className="cp-ai-prompt-number">Q{item.number}</span>
                          {' '}
                          <span className="cp-ai-prompt-cat">{item.category}</span>
                        </div>
                        {' '}
                        <span className="cp-ai-prompt-title">{item.question}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: KB Articles, Triage Helper, Recent Tickets */}
        <aside className="cp-ai-tools-col" aria-label="Self-service support tools">
          <section className="cp-card cp-ai-tool-card">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconBook size={17} />
                </span>
                <h2 className="cp-card-title">Suggested Knowledge Base</h2>
              </div>
              <button type="button" className="cp-link-btn" onClick={() => onBrowseKb?.()}>
                Browse All <IconArrowRight size={13} />
              </button>
            </div>

            <div className="cp-ai-tool-body">
              {kbQuery && (
                <p className="cp-ai-tool-sub">
                  Matching published guides for: <strong>&ldquo;{kbQuery}&rdquo;</strong>
                </p>
              )}

              {kbLoading ? (
                <LoadingState message="Searching Knowledge Base guides..." />
              ) : kbError ? (
                <Alert variant="warning">
                  <span>{kbError}</span>
                </Alert>
              ) : kbSuggestions.length === 0 ? (
                <p className="cp-ai-tool-empty">
                  {kbQuery
                    ? 'No published Knowledge Base articles matched that phrasing. Try Browse All to search by keyword.'
                    : 'Send a question or analyze a draft below to discover published Knowledge Base articles.'}
                </p>
              ) : (
                <ul className="cp-ai-kb-list">
                  {kbSuggestions.map((article) => (
                    <li key={article.articleId} className="cp-ai-kb-item">
                      <button
                        type="button"
                        className="cp-ai-kb-link"
                        onClick={() => onOpenArticle?.(article.articleId)}
                      >
                        <span className="cp-ai-kb-title">{article.title}</span>
                        <span className="cp-ai-kb-meta">
                          {article.categoryName || 'Knowledge Base'}
                          {typeof article.helpfulCount === 'number'
                            ? ` · ${article.helpfulCount} helpful`
                            : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="cp-card cp-ai-tool-card">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon cp-head-icon--orange" aria-hidden="true">
                  <IconTicket size={17} />
                </span>
                <h2 className="cp-card-title">Ticket Draft Triage</h2>
              </div>
              {(lastCustomerMessage || draftInput.trim()) && (
                <button
                  type="button"
                  className="cp-link-btn"
                  onClick={handleFillTriageFromPrompt}
                >
                  Use Last Prompt
                </button>
              )}
            </div>

            <form
              className="cp-ai-tool-body cp-ai-triage-form"
              onSubmit={handleAnalyzeDraft}
              noValidate
            >
              <p className="cp-ai-tool-sub">
                Preview suggested category and priority before creating a ticket. Uses deterministic
                keyword fallback if live AI is unavailable.
              </p>

              {triageError && (
                <Alert variant="error">
                  <span>{triageError}</span>
                </Alert>
              )}

              <FormField label="Draft subject" htmlFor="cp-ai-triage-subject">
                <Input
                  id="cp-ai-triage-subject"
                  value={triageSubject}
                  maxLength={200}
                  placeholder="Short summary (3-200 chars)"
                  onChange={(event) => setTriageSubject(event.target.value)}
                />
              </FormField>

              <FormField label="Draft details" htmlFor="cp-ai-triage-description">
                <Textarea
                  id="cp-ai-triage-description"
                  rows={3}
                  value={triageDescription}
                  maxLength={5000}
                  placeholder="Steps to reproduce or billing issue details..."
                  onChange={(event) => setTriageDescription(event.target.value)}
                />
              </FormField>

              <div className="cp-ai-triage-actions">
                <Button type="submit" variant="secondary" size="sm" disabled={triageLoading}>
                  <IconSparkles size={14} />
                  {triageLoading ? 'Analyzing...' : 'Analyze Draft'}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => onCreateTicket?.()}
                >
                  <IconPlus size={14} />
                  Create Ticket
                </Button>
              </div>

              {triageResult && (
                <div className="cp-ai-triage-result">
                  <div className="cp-ai-triage-result-head">
                    {triageResult.aiGenerated && !triageResult.fallbackUsed ? (
                      <span className="cp-ai-source-pill cp-ai-source-pill--ai">
                        <IconCheck size={13} />
                        AI Triage Preview
                      </span>
                    ) : (
                      <span className="cp-ai-source-pill cp-ai-source-pill--fallback">
                        <IconAlert size={13} />
                        Deterministic Fallback Used
                      </span>
                    )}
                  </div>

                  {(!triageResult.aiGenerated || triageResult.fallbackUsed) && (
                    <p className="cp-ai-fallback-note">
                      Live AI triage was unavailable; category and priority were estimated using
                      keyword fallback rules rather than OpenAI.
                    </p>
                  )}

                  <dl className="cp-ai-triage-grid">
                    <div>
                      <dt>Category</dt>
                      <dd>{triageResult.predictedCategoryName || 'General Support'}</dd>
                    </div>
                    <div>
                      <dt>Priority</dt>
                      <dd>
                        <span
                          className={`cp-mt-badge ${
                            (PRIORITY_BADGE_MAP[
                              String(triageResult.predictedPriority || 'MEDIUM').toUpperCase()
                            ] || PRIORITY_BADGE_MAP.MEDIUM
                            ).className
                          }`}
                        >
                          {triageResult.predictedPriority || 'MEDIUM'}
                        </span>
                      </dd>
                    </div>
                    {triageResult.issueSummary && (
                      <div className="cp-ai-triage-span">
                        <dt>Summary</dt>
                        <dd>{triageResult.issueSummary}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
            </form>
          </section>

          <section className="cp-card cp-ai-tool-card">
            <div className="cp-card-head">
              <div className="cp-card-head-title">
                <span className="cp-head-icon" aria-hidden="true">
                  <IconClock size={17} />
                </span>
                <h2 className="cp-card-title">Your Recent Tickets</h2>
              </div>
              <button type="button" className="cp-link-btn" onClick={() => onNavigateTickets?.()}>
                My Tickets <IconArrowRight size={13} />
              </button>
            </div>

            <div className="cp-ai-tool-body">
              {recentTickets.length === 0 ? (
                <p className="cp-ai-tool-empty">
                  You have no recent support tickets yet. Use Create Ticket above whenever you need
                  agent assistance.
                </p>
              ) : (
                <ul className="cp-ai-ticket-list">
                  {recentTickets.map((ticket) => {
                    const statusKey = String(ticket.status || 'OPEN').toUpperCase()
                    const statusMeta = STATUS_BADGE_MAP[statusKey] || STATUS_BADGE_MAP.OPEN
                    const updatedLabel = formatTicketDate(ticket.updatedAt || ticket.createdAt)
                    return (
                      <li key={ticket.ticketId} className="cp-ai-ticket-item">
                        <button
                          type="button"
                          className="cp-ai-ticket-btn"
                          onClick={() => onOpenTicket?.(ticket.ticketId)}
                        >
                          <div className="cp-ai-ticket-top">
                            <span className="cp-ai-ticket-id">#{ticket.ticketId}</span>
                            <span className={`cp-mt-badge ${statusMeta.className}`}>
                              {statusMeta.label}
                            </span>
                          </div>
                          <div className="cp-ai-ticket-subject">{ticket.subject}</div>
                          {updatedLabel && (
                            <div className="cp-ai-ticket-date">Updated {updatedLabel}</div>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
