import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { EmptyState, LoadingState } from '../ui/Feedback'
import {
  IconAlert,
  IconArrowRight,
  IconBook,
  IconChevronLeft,
  IconPlus,
  IconRefresh,
} from '../ui/Icons'

function formatArticleDate(value) {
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

function parseTags(rawTags) {
  if (!rawTags || typeof rawTags !== 'string') return []
  return rawTags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
}

function sanitizeSafeUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
  } catch {
    return null
  }
  return null
}

/**
 * Safely renders inline markdown-style links `[label](https://...)` and bare http(s) URLs
 * using pure React elements (no innerHTML / HTML execution).
 */
function renderInlineTokens(text, keyPrefix) {
  const tokenPattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+)/gi
  const nodes = []
  let lastIndex = 0
  let match

  while ((match = tokenPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    const label = match[1] || match[3]
    const rawHref = match[2] || match[3]
    const cleanTrailing = rawHref.replace(/[.,;!?)]+$/, '')
    const suffix = rawHref.slice(cleanTrailing.length)
    const safeUrl = sanitizeSafeUrl(cleanTrailing)

    if (safeUrl) {
      nodes.push(
        <a
          key={`${keyPrefix}-link-${match.index}`}
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="cp-kb-inline-link"
        >
          {match[1] ? label : cleanTrailing}
        </a>
      )
      if (!match[1] && suffix) {
        nodes.push(suffix)
      }
    } else {
      nodes.push(match[0])
    }

    lastIndex = tokenPattern.lastIndex
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes.map((part, idx) => <Fragment key={`${keyPrefix}-p-${idx}`}>{part}</Fragment>)
}

/**
 * Converts plain/lightweight-markdown article text into structured React nodes safely:
 * preserves headings, bullet lists, numbered lists, paragraphs, and https links
 * without ever interpreting arbitrary HTML or scripts.
 */
function renderSafeArticleBlocks(rawContent) {
  if (!rawContent || !String(rawContent).trim()) return []

  const normalized = String(rawContent).replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const trimmed = lines[i].trim()
    if (!trimmed) {
      i += 1
      continue
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/)
    if (headingMatch) {
      const level = headingMatch[1].length
      const HeadingTag = level === 1 ? 'h2' : level === 2 ? 'h3' : 'h4'
      blocks.push(
        <HeadingTag key={`h-${i}`} className="cp-kb-body-heading">
          {renderInlineTokens(headingMatch[2], `h-${i}`)}
        </HeadingTag>
      )
      i += 1
      continue
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = []
      const start = i
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''))
        i += 1
      }
      blocks.push(
        <ul key={`ul-${start}`} className="cp-kb-body-list">
          {items.map((item, idx) => (
            <li key={`li-${start}-${idx}`}>
              {renderInlineTokens(item, `ul-${start}-${idx}`)}
            </li>
          ))}
        </ul>
      )
      continue
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = []
      const start = i
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push(
        <ol key={`ol-${start}`} className="cp-kb-body-list cp-kb-body-list--ordered">
          {items.map((item, idx) => (
            <li key={`oli-${start}-${idx}`}>
              {renderInlineTokens(item, `ol-${start}-${idx}`)}
            </li>
          ))}
        </ol>
      )
      continue
    }

    const paraLines = []
    const start = i
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim())
      i += 1
    }
    blocks.push(
      <p key={`p-${start}`} className="cp-kb-body-paragraph">
        {renderInlineTokens(paraLines.join(' '), `p-${start}`)}
      </p>
    )
  }

  return blocks
}

export function CustomerKbArticlePage({
  articleId,
  invalidArticleId = false,
  onBackToKb,
  onOpenArticle,
  onCreateTicket,
  onArticleLoaded,
}) {
  const [article, setArticle] = useState(null)
  const [relatedArticles, setRelatedArticles] = useState([])
  const [loading, setLoading] = useState(!invalidArticleId && Boolean(articleId))
  const [loadError, setLoadError] = useState('')
  const [errorStatus, setErrorStatus] = useState(null)

  const onArticleLoadedRef = useRef(onArticleLoaded)
  useEffect(() => {
    onArticleLoadedRef.current = onArticleLoaded
  }, [onArticleLoaded])

  const fetchArticle = useCallback(async () => {
    if (invalidArticleId || !articleId) return
    setLoading(true)
    setLoadError('')
    setErrorStatus(null)
    try {
      const { data } = await api.get(`/kb/${articleId}`)
      setArticle(data)
      onArticleLoadedRef.current?.(data?.title || '')

      if (data?.title || data?.categoryId) {
        try {
          const suggestRes = await api.get('/kb/suggest', {
            params: {
              query: String(data.title || '').slice(0, 120),
              categoryId: data.categoryId || undefined,
              limit: 4,
            },
          })
          const suggestions = Array.isArray(suggestRes.data) ? suggestRes.data : []
          setRelatedArticles(
            suggestions
              .filter(
                (item) =>
                  Number(item.articleId) !== Number(data.articleId) &&
                  item.published !== false
              )
              .slice(0, 3)
          )
        } catch {
          setRelatedArticles([])
        }
      } else {
        setRelatedArticles([])
      }
    } catch (err) {
      setArticle(null)
      setRelatedArticles([])
      onArticleLoadedRef.current?.('')
      setErrorStatus(err?.response?.status ?? null)
      setLoadError(getApiError(err, 'Unable to load knowledge base article'))
    } finally {
      setLoading(false)
    }
  }, [articleId, invalidArticleId])

  useEffect(() => {
    if (invalidArticleId || !articleId) {
      onArticleLoadedRef.current?.('')
      return undefined
    }
    let cancelled = false

    async function init() {
      try {
        const { data } = await api.get(`/kb/${articleId}`)
        if (cancelled) return
        setArticle(data)
        setLoadError('')
        setErrorStatus(null)
        onArticleLoadedRef.current?.(data?.title || '')

        if (data?.title || data?.categoryId) {
          try {
            const suggestRes = await api.get('/kb/suggest', {
              params: {
                query: String(data.title || '').slice(0, 120),
                categoryId: data.categoryId || undefined,
                limit: 4,
              },
            })
            if (!cancelled) {
              const suggestions = Array.isArray(suggestRes.data) ? suggestRes.data : []
              setRelatedArticles(
                suggestions
                  .filter(
                    (item) =>
                      Number(item.articleId) !== Number(data.articleId) &&
                      item.published !== false
                  )
                  .slice(0, 3)
              )
            }
          } catch {
            if (!cancelled) setRelatedArticles([])
          }
        }
      } catch (err) {
        if (cancelled) return
        setArticle(null)
        setRelatedArticles([])
        onArticleLoadedRef.current?.('')
        setErrorStatus(err?.response?.status ?? null)
        setLoadError(getApiError(err, 'Unable to load knowledge base article'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    init()
    return () => {
      cancelled = true
    }
  }, [articleId, invalidArticleId])

  if (invalidArticleId || !articleId) {
    return (
      <div className="cp-kb-article-page">
        <div className="cp-details-nav-row">
          <button type="button" className="cp-back-btn" onClick={onBackToKb}>
            <IconChevronLeft size={15} aria-hidden="true" />
            <span>Back to Knowledge Base</span>
          </button>
        </div>
        <section className="cp-card">
          <div className="ui-state-box" role="alert">
            <div className="ui-state-icon ui-state-icon--error">
              <IconAlert size={20} />
            </div>
            <h4>Invalid article ID</h4>
            <p>The requested Knowledge Base article ID is invalid or malformed.</p>
            <Button variant="primary" size="sm" onClick={onBackToKb}>
              Back to Knowledge Base
            </Button>
          </div>
        </section>
      </div>
    )
  }

  const formattedUpdated = formatArticleDate(article?.updatedAt || article?.createdAt)
  const contentBlocks = renderSafeArticleBlocks(article?.content)
  const tags = parseTags(article?.tags)

  return (
    <div className="cp-kb-article-page">
      <div className="cp-details-nav-row">
        <button type="button" className="cp-back-btn" onClick={onBackToKb}>
          <IconChevronLeft size={15} aria-hidden="true" />
          <span>Back to Knowledge Base</span>
        </button>

        <Button variant="primary" size="sm" onClick={onCreateTicket}>
          <IconPlus size={14} />
          Create Support Ticket
        </Button>
      </div>

      {loading ? (
        <section className="cp-card" aria-label="Loading article">
          <div className="cp-kb-body">
            <LoadingState label="Loading article details..." rows={6} />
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
                ? 'Article not found'
                : errorStatus === 403
                  ? 'Article unavailable'
                  : 'Unable to load article'}
            </h4>
            <p>
              {errorStatus === 404
                ? `Knowledge Base article #${articleId} could not be found.`
                : errorStatus === 403
                  ? 'This article is not published or is restricted.'
                  : loadError}
            </p>
            <div className="action-row" style={{ marginTop: 6 }}>
              {errorStatus !== 404 && errorStatus !== 403 && (
                <Button variant="secondary" size="sm" onClick={fetchArticle}>
                  <IconRefresh size={14} />
                  Retry
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={onBackToKb}>
                Back to Knowledge Base
              </Button>
            </div>
          </div>
        </section>
      ) : article ? (
        <div className="cp-kb-article-layout">
          <article className="cp-card cp-kb-reader-card" aria-label="Knowledge Base article content">
            <header className="cp-kb-article-header">
              <div className="cp-kb-article-meta-top">
                <span className="cp-kb-category-badge">
                  {article.categoryName || 'Knowledge Base'}
                </span>
                {formattedUpdated && (
                  <span className="cp-helper-text">Last updated {formattedUpdated}</span>
                )}
                {article.authorName && (
                  <span className="cp-helper-text">By {article.authorName}</span>
                )}
              </div>

              <h1 className="cp-page-title">{article.title}</h1>

              {tags.length > 0 && (
                <div className="cp-kb-tags-row" aria-label="Article tags">
                  {tags.map((tag) => (
                    <span key={tag} className="cp-kb-tag">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </header>

            <div className="cp-kb-reader-body">
              {contentBlocks.length > 0 ? (
                contentBlocks
              ) : (
                <EmptyState
                  icon={<IconBook size={20} />}
                  title="No article content yet"
                  description="This article currently contains no readable content."
                />
              )}
            </div>

            <footer className="cp-kb-reader-footer">
              <div className="cp-kb-feedback-status">
                <strong>Was this article helpful?</strong>
                <span className="cp-helper-text">
                  Helpfulness voting and counters are not provided by the current Knowledge Base
                  API. If your issue remains unresolved, open a support ticket below.
                </span>
              </div>
              <Button variant="secondary" size="sm" onClick={onCreateTicket}>
                <IconPlus size={14} />
                Create Support Ticket
              </Button>
            </footer>
          </article>

          <aside className="cp-kb-article-side" aria-label="Related knowledge resources">
            {relatedArticles.length > 0 && (
              <section className="cp-card" aria-label="Related articles">
                <div className="cp-card-head">
                  <div className="cp-card-head-title">
                    <span className="cp-head-icon" aria-hidden="true">
                      <IconBook size={18} />
                    </span>
                    <h2 className="cp-card-title">Related Articles</h2>
                  </div>
                </div>
                <div className="cp-create-side-body">
                  <ul className="cp-kb-suggest-list">
                    {relatedArticles.map((rel) => (
                      <li key={rel.articleId}>
                        <button
                          type="button"
                          className="cp-kb-related-btn"
                          onClick={() => onOpenArticle?.(rel.articleId)}
                        >
                          <div className="cp-kb-related-copy">
                            <strong>{rel.title}</strong>
                            <span>{rel.categoryName || 'Knowledge Base'}</span>
                          </div>
                          <IconArrowRight size={14} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            <section className="cp-card cp-kb-callout-side" aria-label="Need more help">
              <div className="cp-create-side-body">
                <h2 className="cp-card-title">Couldn&apos;t find the answer?</h2>
                <p className="cp-body-text" style={{ margin: 0, color: '#475569' }}>
                  Create a support ticket to share details with our support team.
                </p>
                <Button variant="primary" size="md" onClick={onCreateTicket}>
                  <IconPlus size={15} />
                  Create Support Ticket
                </Button>
              </div>
            </section>
          </aside>
        </div>
      ) : null}
    </div>
  )
}
