import { Fragment, useCallback, useEffect, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, Badge, ErrorState, LoadingState } from '../ui/Feedback'
import { IconBook, IconChevronLeft, IconClock, IconRefresh } from '../ui/Icons'
import { Card } from '../ui/Surface'

function formatDateTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  if (Number.isNaN(dt.getTime())) return String(value)
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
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
 * Pure React inline renderer for [label](https://...) and bare http(s) URLs.
 * Never uses dangerouslySetInnerHTML or executes untrusted HTML/scripts.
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
          className="akb-inline-link"
        >
          {match[1] ? label : cleanTrailing}
        </a>
      )
      if (!match[1] && suffix) nodes.push(suffix)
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
 * Renders plain/lightweight-markdown article text using safe React nodes only
 * (zero HTML injection / stored XSS protection).
 */
function renderSafeArticleBlocks(rawContent) {
  if (!rawContent || !String(rawContent).trim()) return []
  const lines = String(rawContent).replace(/\r\n?/g, '\n').split('\n')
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
        <HeadingTag key={`h-${i}`} className="akb-article-heading">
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
        <ul key={`ul-${start}`} className="akb-article-list">
          {items.map((item, idx) => (
            <li key={`li-${start}-${idx}`}>{renderInlineTokens(item, `ul-${start}-${idx}`)}</li>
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
        <ol key={`ol-${start}`} className="akb-article-list akb-article-list--ordered">
          {items.map((item, idx) => (
            <li key={`oli-${start}-${idx}`}>{renderInlineTokens(item, `ol-${start}-${idx}`)}</li>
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
      <p key={`p-${start}`} className="akb-article-para">
        {renderInlineTokens(paraLines.join(' '), `p-${start}`)}
      </p>
    )
  }

  return blocks
}

export function AgentKbArticlePage({ articleId, invalidArticleId = false, onBack }) {
  const [article, setArticle] = useState(null)
  const [loading, setLoading] = useState(!invalidArticleId && Boolean(articleId))
  const [error, setError] = useState('')
  const [errorStatus, setErrorStatus] = useState(null)

  const fetchArticle = useCallback(async () => {
    if (invalidArticleId || !articleId) return
    setLoading(true)
    setError('')
    setErrorStatus(null)
    try {
      const { data } = await api.get(`/kb/agent/articles/${articleId}`)
      if (data && typeof data.articleId === 'number') {
        setArticle(data)
      } else {
        setArticle(null)
        setError('Unable to parse article response.')
      }
    } catch (err) {
      setArticle(null)
      setErrorStatus(err?.response?.status ?? null)
      setError(getApiError(err, 'Unable to load article'))
    } finally {
      setLoading(false)
    }
  }, [articleId, invalidArticleId])

  useEffect(() => {
    if (invalidArticleId || !articleId) return undefined
    let cancelled = false
    async function init() {
      try {
        const { data } = await api.get(`/kb/agent/articles/${articleId}`)
        if (cancelled) return
        if (data && typeof data.articleId === 'number') {
          setArticle(data)
        } else {
          setArticle(null)
          setError('Unable to parse article response.')
        }
      } catch (err) {
        if (cancelled) return
        setArticle(null)
        setErrorStatus(err?.response?.status ?? null)
        setError(getApiError(err, 'Unable to load article'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [articleId, invalidArticleId])

  if (invalidArticleId) {
    return (
      <div className="akb-root">
        <div className="akb-back-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to Knowledge Base
          </Button>
        </div>
        <Card>
          <div className="akb-state-pad">
            <ErrorState message="Invalid article ID. Please select an article from the Knowledge Base." />
          </div>
        </Card>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="akb-root">
        <div className="akb-back-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to Knowledge Base
          </Button>
        </div>
        <Card>
          <div className="akb-state-pad">
            <LoadingState label="Loading article..." rows={6} />
          </div>
        </Card>
      </div>
    )
  }

  if (error || !article) {
    const unavailable = errorStatus === 403 || errorStatus === 404
    return (
      <div className="akb-root">
        <div className="akb-back-row">
          <Button variant="secondary" size="sm" onClick={onBack}>
            <IconChevronLeft size={14} />
            Back to Knowledge Base
          </Button>
        </div>
        <Card>
          <div className="akb-state-pad">
            {unavailable ? (
              <Alert variant="warning">
                {errorStatus === 403
                  ? 'This article is no longer published or is unavailable to agents.'
                  : 'This knowledge base article could not be found.'}
              </Alert>
            ) : (
              <ErrorState message={error || 'Article unavailable.'} onRetry={fetchArticle} />
            )}
          </div>
        </Card>
      </div>
    )
  }

  const blocks = renderSafeArticleBlocks(article.content)

  return (
    <div className="akb-root">
      <div className="akb-back-row">
        <Button variant="secondary" size="sm" onClick={onBack}>
          <IconChevronLeft size={14} />
          Back to Knowledge Base
        </Button>
        <Button variant="secondary" size="sm" loading={loading} onClick={fetchArticle}>
          <IconRefresh size={14} />
          Refresh
        </Button>
      </div>

      <Card>
        <article className="akb-detail">
          <header className="akb-detail-head">
            <div className="akb-detail-meta-top">
              <Badge tone="brand">
                <IconBook size={12} />
                {article.categoryName || 'General'}
              </Badge>
              <Badge tone="success">Published</Badge>
            </div>
            <h1 className="akb-detail-title">{article.title}</h1>
            <div className="akb-detail-times">
              <span>
                <IconClock size={13} aria-hidden="true" />
                Published: {formatDateTime(article.publishedAt)}
              </span>
              <span>Last updated: {formatDateTime(article.updatedAt)}</span>
            </div>
          </header>

          <div className="akb-detail-body" aria-label="Article content">
            {blocks.length > 0 ? blocks : <p className="akb-article-para">No content available.</p>}
          </div>

          {Array.isArray(article.tags) && article.tags.length > 0 && (
            <footer className="akb-detail-footer">
              <strong>Tags:</strong>
              <div className="akb-tags">
                {article.tags.map((tag, idx) => (
                  <span key={`${tag}-${idx}`} className="akb-tag">
                    {tag}
                  </span>
                ))}
              </div>
            </footer>
          )}
        </article>
      </Card>
    </div>
  )
}
