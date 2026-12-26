import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import {
  IconArrowRight,
  IconBell,
  IconBook,
  IconCheck,
  IconHeadset,
  IconPlus,
  IconTicket,
  IconUser,
} from '../ui/Icons'

const HELPFUL_GUIDANCE_ITEMS = [
  {
    title: 'Explain the issue clearly',
    detail: 'Use a specific subject and describe what happened versus what you expected.',
  },
  {
    title: 'Select the appropriate category',
    detail: 'Choosing the right category helps route your ticket to the right support area.',
  },
  {
    title: 'Choose an accurate priority',
    detail: 'Pick Low, Medium, High, Critical, or Urgent based on actual workflow impact.',
  },
  {
    title: 'Include relevant details',
    detail:
      'Add exact error messages, affected dates, or steps to reproduce (file uploads are not currently supported).',
  },
  {
    title: 'Check the ticket for agent replies',
    detail: 'Follow updates in My Tickets or review unread alerts in Notifications.',
  },
]

function sanitizeSafeError(err, fallback) {
  const raw = getApiError(err, fallback)
  if (
    !raw ||
    /Exception|Traceback|StackTrace|org\.springframework|java\.lang|Bearer\s+/i.test(raw)
  ) {
    return fallback
  }
  return raw
}

export function CustomerContactSupportPage({
  stats = null,
  statsLoading = false,
  statsError = '',
  onRetryStats,
  categories = [],
  onOpenArticle,
}) {
  const navigate = useNavigate()

  const [articles, setArticles] = useState([])
  const [articlesLoading, setArticlesLoading] = useState(true)
  const [articlesError, setArticlesError] = useState('')

  const loadArticles = useCallback(async () => {
    setArticlesLoading(true)
    setArticlesError('')
    try {
      const { data } = await api.get('/kb', {
        params: { page: 0, size: 3 },
      })
      const list = Array.isArray(data?.content) ? data.content : []
      // Defense-in-depth: display only published customer-safe articles
      setArticles(list.filter((item) => item?.published !== false).slice(0, 3))
    } catch (err) {
      setArticles([])
      setArticlesError(
        sanitizeSafeError(err, 'Unable to load published Knowledge Base articles right now.')
      )
    } finally {
      setArticlesLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function init() {
      setArticlesLoading(true)
      setArticlesError('')
      try {
        const { data } = await api.get('/kb', {
          params: { page: 0, size: 3 },
        })
        if (cancelled) return
        const list = Array.isArray(data?.content) ? data.content : []
        setArticles(list.filter((item) => item?.published !== false).slice(0, 3))
      } catch (err) {
        if (cancelled) return
        setArticles([])
        setArticlesError(
          sanitizeSafeError(err, 'Unable to load published Knowledge Base articles right now.')
        )
      } finally {
        if (!cancelled) setArticlesLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [])

  const hasStats =
    stats &&
    typeof stats.totalTickets === 'number' &&
    typeof stats.openTickets === 'number' &&
    typeof stats.inProgressTickets === 'number' &&
    typeof stats.resolvedTickets === 'number'

  function handleArticleClick(articleId) {
    if (!articleId) return
    if (onOpenArticle) {
      onOpenArticle(articleId)
    } else {
      navigate(`/customer/kb/${articleId}`)
    }
  }

  return (
    <div className="cp-contact-page">
      {/* A. Contact Support Header */}
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <h1 className="cp-page-title">Contact Support</h1>
          <p className="cp-subtitle">
            Get help from the ResolveDesk support team, track your existing requests, or search
            published self-service guides before opening a ticket.
          </p>
        </div>

        <div className="cp-contact-header-actions">
          <Button variant="primary" size="md" onClick={() => navigate('/customer/create')}>
            <IconPlus size={15} />
            Create Support Ticket
          </Button>
        </div>
      </header>

      {/* Main Two-Column Grid */}
      <div className="cp-contact-grid">
        {/* B. Submit a Support Request */}
        <section className="cp-card cp-contact-card" aria-label="Submit a Support Request">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon" aria-hidden="true">
                <IconPlus size={17} />
              </span>
              <h2 className="cp-card-title">Submit a Support Request</h2>
            </div>
          </div>

          <div className="cp-contact-card-body">
            <p className="cp-contact-copy">
              Need direct help from an agent? Use the dedicated ticket submission page to enter a
              clear subject (3–200 characters), describe your issue (5–5,000 characters), select a
              support category, and choose an accurate priority level (Low, Medium, High, Critical,
              or Urgent).
            </p>

            {Array.isArray(categories) && categories.length > 0 && (
              <div className="cp-contact-cats" aria-label="Available support categories">
                <span className="cp-contact-sub-label">Available Categories</span>
                <div className="cp-contact-chip-row">
                  {categories.slice(0, 6).map((cat) => (
                    <span key={cat.categoryId} className="cp-contact-chip">
                      {cat.categoryName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <p className="cp-contact-hint">
              Submitted tickets appear immediately in My Tickets in Open status so our team can
              review and respond.
            </p>

            <div className="cp-contact-actions">
              <Button variant="primary" size="sm" onClick={() => navigate('/customer/create')}>
                <IconPlus size={14} />
                Create Support Ticket
              </Button>
            </div>
          </div>
        </section>

        {/* E. Support Contact Information */}
        <section className="cp-card cp-contact-card" aria-label="Support Contact Information">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon cp-head-icon--orange" aria-hidden="true">
                <IconHeadset size={17} />
              </span>
              <h2 className="cp-card-title">Support Contact Information</h2>
            </div>
          </div>

          <div className="cp-contact-card-body">
            <div className="cp-contact-disclosure" role="note">
              <strong>Portal-based support only</strong>
              <span>
                No direct support phone number, public support email address, office address, or
                published business hours are configured in this ResolveDesk environment.
              </span>
            </div>

            <p className="cp-contact-copy">
              To reach the support team, submit a new request through{' '}
              <strong>Create Support Ticket</strong> or post a public reply inside an existing
              ticket on <strong>My Tickets</strong>. Automated password-reset emails are sent only
              for account recovery and do not accept replies.
            </p>

            <div className="cp-contact-actions">
              <Button variant="secondary" size="sm" onClick={() => navigate('/customer/profile')}>
                <IconUser size={14} />
                View Profile
              </Button>
            </div>
          </div>
        </section>

        {/* C. Knowledge Base */}
        <section className="cp-card cp-contact-card" aria-label="Knowledge Base">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon cp-head-icon--purple" aria-hidden="true">
                <IconBook size={17} />
              </span>
              <h2 className="cp-card-title">Knowledge Base</h2>
            </div>
          </div>

          <div className="cp-contact-card-body">
            <p className="cp-contact-copy">
              Search published help articles and step-by-step troubleshooting guides before
              creating a ticket—you may find an immediate answer right away.
            </p>

            {articlesLoading ? (
              <LoadingState label="Loading published articles..." rows={2} />
            ) : articlesError ? (
              <ErrorState message={articlesError} onRetry={loadArticles} />
            ) : articles.length === 0 ? (
              <EmptyState
                icon={<IconBook size={18} />}
                title="No published articles yet"
                description="Browse the Knowledge Base later or submit a support ticket directly."
              />
            ) : (
              <ul className="cp-contact-kb-list">
                {articles.map((article) => (
                  <li key={article.articleId}>
                    <button
                      type="button"
                      className="cp-contact-kb-btn"
                      onClick={() => handleArticleClick(article.articleId)}
                    >
                      <span className="cp-contact-kb-copy">
                        <strong>{article.title}</strong>
                        <span>{article.categoryName || 'Knowledge Base'}</span>
                      </span>
                      <IconArrowRight size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="cp-contact-actions">
              <Button variant="secondary" size="sm" onClick={() => navigate('/customer/kb')}>
                <IconBook size={14} />
                Browse Knowledge Base
              </Button>
            </div>
          </div>
        </section>

        {/* D. My Existing Requests */}
        <section className="cp-card cp-contact-card" aria-label="My Existing Requests">
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon" aria-hidden="true">
                <IconTicket size={17} />
              </span>
              <h2 className="cp-card-title">My Existing Requests</h2>
            </div>
          </div>

          <div className="cp-contact-card-body">
            <p className="cp-contact-copy">
              Review only your own submitted tickets, check agent replies, or follow up on an open
              issue instead of submitting duplicates.
            </p>

            {statsLoading ? (
              <LoadingState label="Loading your ticket counts..." rows={2} />
            ) : statsError ? (
              <ErrorState message={statsError} onRetry={onRetryStats} />
            ) : !hasStats ? (
              <EmptyState
                icon={<IconTicket size={18} />}
                title="Ticket summary unavailable"
                description="Open My Tickets to check all requests submitted under your account."
              />
            ) : stats.totalTickets === 0 ? (
              <EmptyState
                icon={<IconTicket size={18} />}
                title="No tickets submitted yet"
                description="When you submit a support request, your personal ticket counts will appear here."
              />
            ) : (
              <div className="cp-contact-stats-grid" aria-label="Your personal ticket counts">
                <div className="cp-contact-stat-box">
                  <span className="cp-contact-stat-label">Total</span>
                  <strong className="cp-contact-stat-val">{stats.totalTickets}</strong>
                </div>
                <div className="cp-contact-stat-box is-open">
                  <span className="cp-contact-stat-label">Open</span>
                  <strong className="cp-contact-stat-val">{stats.openTickets}</strong>
                </div>
                <div className="cp-contact-stat-box is-progress">
                  <span className="cp-contact-stat-label">In Progress</span>
                  <strong className="cp-contact-stat-val">{stats.inProgressTickets}</strong>
                </div>
                <div className="cp-contact-stat-box is-resolved">
                  <span className="cp-contact-stat-label">Resolved</span>
                  <strong className="cp-contact-stat-val">{stats.resolvedTickets}</strong>
                </div>
              </div>
            )}

            <div className="cp-contact-actions">
              <Button variant="secondary" size="sm" onClick={() => navigate('/customer/tickets')}>
                <IconTicket size={14} />
                View My Tickets
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/customer/notifications')}
              >
                <IconBell size={14} />
                View Notifications
              </Button>
            </div>
          </div>
        </section>

        {/* F. Helpful Guidance */}
        <section
          className="cp-card cp-contact-card cp-contact-card--full"
          aria-label="Helpful Guidance"
        >
          <div className="cp-card-head">
            <div className="cp-card-head-title">
              <span className="cp-head-icon cp-head-icon--green" aria-hidden="true">
                <IconCheck size={17} />
              </span>
              <h2 className="cp-card-title">Helpful Guidance</h2>
            </div>
          </div>

          <div className="cp-contact-card-body">
            <ul className="cp-contact-guidance-grid">
              {HELPFUL_GUIDANCE_ITEMS.map((item, idx) => (
                <li key={item.title} className="cp-contact-guidance-item">
                  <span className="cp-contact-step-num" aria-hidden="true">
                    {idx + 1}
                  </span>
                  <div className="cp-contact-guidance-copy">
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  )
}
