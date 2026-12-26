import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { SearchInput, Select } from '../ui/FormControls'
import {
  IconArrowRight,
  IconBook,
  IconClock,
  IconClose,
  IconRefresh,
} from '../ui/Icons'
import { Card } from '../ui/Surface'

const PAGE_SIZES = [10, 20, 50]

const SORT_OPTIONS = [
  { value: 'updatedAt:desc', label: 'Recently updated' },
  { value: 'createdAt:desc', label: 'Newest published' },
  { value: 'createdAt:asc', label: 'Oldest published' },
  { value: 'title:asc', label: 'Title (A–Z)' },
  { value: 'title:desc', label: 'Title (Z–A)' },
]

function formatShortDate(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime())
    ? String(value)
    : dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function AgentKnowledgeBasePage({ categories = [], onOpenArticle }) {
  const [draftQuery, setDraftQuery] = useState('')
  const [draftCategoryId, setDraftCategoryId] = useState('')

  const [applied, setApplied] = useState({
    query: '',
    categoryId: '',
    sortBy: 'updatedAt',
    sortDirection: 'desc',
    page: 0,
    size: 10,
  })

  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: 10,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [localTick, setLocalTick] = useState(0)
  const reqSeqRef = useRef(0)

  // Debounced server-side search (300ms)
  useEffect(() => {
    const trimmed = draftQuery.trim()
    if (trimmed === applied.query) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setApplied((prev) => ({ ...prev, query: trimmed, page: 0 }))
    }, 300)
    return () => window.clearTimeout(timer)
  }, [draftQuery, applied.query])

  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadArticles() {
      try {
        const params = {
          page: applied.page,
          size: applied.size,
          sortBy: applied.sortBy,
          sortDirection: applied.sortDirection,
        }
        if (applied.query) params.query = applied.query
        if (applied.categoryId) params.categoryId = Number(applied.categoryId)

        const { data } = await api.get('/kb/agent/articles', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
          setError('')
        } else {
          setPageData({
            content: [],
            page: 0,
            size: applied.size,
            totalElements: 0,
            totalPages: 0,
            first: true,
            last: true,
          })
          setError('Unable to parse knowledge base response.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load published articles'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadArticles()
    return () => {
      cancelled = true
    }
  }, [applied, localTick])

  const triggerRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setLocalTick((t) => t + 1)
  }, [])

  function handleApplyFilters(event) {
    event?.preventDefault()
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      query: draftQuery.trim(),
      categoryId: draftCategoryId,
      page: 0,
    }))
  }

  function handleClearFilters() {
    setDraftQuery('')
    setDraftCategoryId('')
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      query: '',
      categoryId: '',
      sortBy: 'updatedAt',
      sortDirection: 'desc',
      page: 0,
    }))
  }

  function handleSortChange(value) {
    const [sortBy, sortDirection] = String(value || 'updatedAt:desc').split(':')
    setLoading(true)
    setApplied((prev) => ({
      ...prev,
      sortBy: sortBy || 'updatedAt',
      sortDirection: sortDirection || 'desc',
      page: 0,
    }))
  }

  const activeCategoryName = useMemo(() => {
    if (!applied.categoryId) return ''
    const match = categories.find((c) => String(c.categoryId) === String(applied.categoryId))
    return match?.categoryName || `Category #${applied.categoryId}`
  }, [applied.categoryId, categories])

  const activeChips = useMemo(() => {
    const chips = []
    if (applied.query) chips.push(`Search: "${applied.query}"`)
    if (activeCategoryName) chips.push(`Category: ${activeCategoryName}`)
    return chips
  }, [applied.query, activeCategoryName])

  const articles = pageData.content || []
  const totalPages = Math.max(1, pageData.totalPages || 0)
  const sortValue = `${applied.sortBy}:${applied.sortDirection}`

  return (
    <div className="akb-root">
      <header className="akb-header">
        <div className="akb-header-copy">
          <h1 className="akb-title">Knowledge Base</h1>
          <p className="akb-subtitle">
            Find published articles and troubleshooting guidance
            {typeof pageData.totalElements === 'number' && !loading
              ? ` · ${pageData.totalElements} published article${pageData.totalElements === 1 ? '' : 's'}`
              : ''}
            .
          </p>
        </div>

        <div className="akb-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
        </div>
      </header>

      <Card>
        <form className="akb-filter-panel" onSubmit={handleApplyFilters} noValidate>
          <div className="akb-filter-row">
            <div className="akb-search-wrap">
              <SearchInput
                aria-label="Search knowledge base articles"
                placeholder="Search article title or content..."
                value={draftQuery}
                onChange={(e) => setDraftQuery(e.target.value)}
              />
              {draftQuery && (
                <button
                  type="button"
                  className="akb-search-clear"
                  aria-label="Clear search"
                  onClick={() => setDraftQuery('')}
                >
                  <IconClose size={13} />
                </button>
              )}
            </div>

            <Select
              size="sm"
              className="akb-filter-select"
              aria-label="Filter by category"
              value={draftCategoryId}
              onChange={(e) => setDraftCategoryId(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c.categoryId} value={c.categoryId}>
                  {c.categoryName}
                </option>
              ))}
            </Select>

            <Select
              size="sm"
              className="akb-filter-select"
              aria-label="Sort articles"
              value={sortValue}
              onChange={(e) => handleSortChange(e.target.value)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>

            <div className="akb-filter-actions">
              <Button type="submit" variant="primary" size="sm">
                Apply Filters
              </Button>
              <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                Clear Filters
              </Button>
            </div>
          </div>

          {activeChips.length > 0 && (
            <div className="akb-chips" aria-label="Active filters">
              {activeChips.map((chip) => (
                <span key={chip} className="akb-chip">
                  {chip}
                </span>
              ))}
            </div>
          )}
        </form>

        {loading && articles.length === 0 ? (
          <div className="akb-state-pad">
            <LoadingState label="Loading published articles..." rows={6} />
          </div>
        ) : error && articles.length === 0 ? (
          <div className="akb-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : articles.length === 0 ? (
          <div className="akb-state-pad">
            <EmptyState
              icon={<IconBook size={18} />}
              title={activeChips.length > 0 ? 'No matching articles found' : 'No published articles yet'}
              description={
                activeChips.length > 0
                  ? 'Try clearing or broadening your search or category filter.'
                  : 'Published troubleshooting guides will appear here once approved by administrators.'
              }
            />
          </div>
        ) : (
          <>
            <div className="akb-grid" aria-label="Published knowledge base articles">
              {articles.map((article) => (
                <article key={article.articleId} className="akb-card">
                  <div className="akb-card-top">
                    <Badge tone="brand">{article.categoryName || 'General'}</Badge>
                    <span className="akb-card-date">
                      <IconClock size={12} aria-hidden="true" />
                      {formatShortDate(article.publishedAt || article.updatedAt)}
                    </span>
                  </div>

                  <h2 className="akb-card-title">
                    <button
                      type="button"
                      className="akb-title-btn"
                      onClick={() => onOpenArticle?.(article.articleId)}
                    >
                      {article.title}
                    </button>
                  </h2>

                  <p className="akb-card-summary">{article.summary || 'Open article to read full guidance.'}</p>

                  {Array.isArray(article.tags) && article.tags.length > 0 && (
                    <div className="akb-tags">
                      {article.tags.slice(0, 4).map((tag, idx) => (
                        <span key={`${tag}-${idx}`} className="akb-tag">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="akb-card-footer">
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => onOpenArticle?.(article.articleId)}
                    >
                      Read Article
                      <IconArrowRight size={13} />
                    </Button>
                  </div>
                </article>
              ))}
            </div>

            <div className="akb-pagination">
              <div className="akb-page-info">
                <span>
                  Page <strong>{pageData.page + 1}</strong> of <strong>{totalPages}</strong> ·{' '}
                  {pageData.totalElements} article{pageData.totalElements === 1 ? '' : 's'}
                </span>
                <label className="akb-size-picker">
                  <span>Rows</span>
                  <Select
                    size="sm"
                    aria-label="Rows per page"
                    value={applied.size}
                    onChange={(e) => {
                      setLoading(true)
                      setApplied((prev) => ({
                        ...prev,
                        size: Number(e.target.value),
                        page: 0,
                      }))
                    }}
                  >
                    {PAGE_SIZES.map((sz) => (
                      <option key={sz} value={sz}>
                        {sz}
                      </option>
                    ))}
                  </Select>
                </label>
              </div>

              <div className="akb-page-btns">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page <= 0}
                  onClick={() => {
                    setLoading(true)
                    setApplied((prev) => ({ ...prev, page: 0 }))
                  }}
                >
                  First
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page <= 0}
                  onClick={() => {
                    setLoading(true)
                    setApplied((prev) => ({ ...prev, page: Math.max(0, prev.page - 1) }))
                  }}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page + 1 >= pageData.totalPages}
                  onClick={() => {
                    setLoading(true)
                    setApplied((prev) => ({ ...prev, page: prev.page + 1 }))
                  }}
                >
                  Next
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page + 1 >= pageData.totalPages}
                  onClick={() => {
                    setLoading(true)
                    setApplied((prev) => ({
                      ...prev,
                      page: Math.max(0, (pageData.totalPages || 1) - 1),
                    }))
                  }}
                >
                  Last
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}
