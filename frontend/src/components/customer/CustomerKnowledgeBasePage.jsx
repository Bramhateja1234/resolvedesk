import { useEffect, useState } from 'react'
import { Button } from '../ui/Button'
import { EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import {
  IconAlert,
  IconArrowRight,
  IconBook,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconPlus,
  IconRefresh,
  IconSearch,
} from '../ui/Icons'

const KB_PAGE_SIZE = 8

function formatKbDate(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function parseTags(rawTags) {
  if (!rawTags || typeof rawTags !== 'string') return []
  return rawTags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 4)
}

function toCleanExcerpt(content, maxLength = 165) {
  if (!content || typeof content !== 'string') {
    return 'No summary preview available.'
  }
  const plain = content
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/gi, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!plain) return 'No summary preview available.'
  if (plain.length <= maxLength) return plain
  return `${plain.slice(0, maxLength).trimEnd()}...`
}

export function CustomerKnowledgeBasePage({
  articlesPage,
  categories = [],
  categoriesLoading = false,
  categoriesError = '',
  onRetryCategories,
  filters,
  loading = false,
  loadError = '',
  onUpdateFilters,
  onClearFilters,
  onPageChange,
  onRetryArticles,
  onOpenArticle,
  onCreateTicket,
}) {
  const [draftState, setDraftState] = useState(() => ({
    base: filters.query || '',
    value: filters.query || '',
  }))
  const draftQuery =
    (filters.query || '') !== draftState.base ? (filters.query || '') : draftState.value

  // Controlled debounce when user types so backend search stays responsive without hammering API
  useEffect(() => {
    if (draftQuery === (filters.query || '')) return undefined
    const timer = window.setTimeout(() => {
      onUpdateFilters?.({ query: draftQuery })
    }, 260)
    return () => window.clearTimeout(timer)
  }, [draftQuery, filters.query, onUpdateFilters])

  const articles = articlesPage?.content || []
  const page = articlesPage?.page ?? filters.page ?? 0
  const totalPages = articlesPage?.totalPages ?? 0
  const totalElements = articlesPage?.totalElements ?? articles.length
  const size = articlesPage?.size ?? KB_PAGE_SIZE

  const hasActiveFilters = Boolean(filters.query?.trim() || filters.categoryId)

  const activeCategoryObj = categories.find(
    (cat) => Number(cat.categoryId) === Number(filters.categoryId)
  )

  const startRow = totalElements === 0 ? 0 : page * size + 1
  const endRow = totalElements === 0 ? 0 : Math.min(totalElements, page * size + articles.length)

  function handleSearchSubmit(event) {
    event.preventDefault()
    if (draftQuery !== (filters.query || '')) {
      onUpdateFilters?.({ query: draftQuery })
    }
  }

  function handleClearSearch() {
    setDraftState({ base: '', value: '' })
    if (filters.query) {
      onUpdateFilters?.({ query: '' })
    }
  }

  return (
    <div className="cp-kb">
      {/* 4. Page Header */}
      <header className="cp-page-header-bar">
        <div className="cp-page-header-copy">
          <h1 className="cp-page-title">Knowledge Base</h1>
          <p className="cp-subtitle">
            Find answers, guides, and solutions to common questions.
          </p>
        </div>
        <button
          type="button"
          className="cp-create-btn"
          onClick={onCreateTicket}
        >
          <IconPlus size={16} aria-hidden="true" />
          <span>Create Ticket</span>
        </button>
      </header>

      {/* 5 & 6. Prominent Search & Dynamic Category Navigation */}
      <section className="cp-card cp-kb-search-card" aria-label="Search knowledge base">
        <form className="cp-kb-search-form" onSubmit={handleSearchSubmit} role="search">
          <div className="cp-kb-search-input-wrap">
            <span className="cp-mt-search-icon" aria-hidden="true">
              <IconSearch size={17} />
            </span>
            <input
              id="cp-kb-search"
              type="search"
              className="cp-kb-search-input"
              aria-label="Search knowledge base articles"
              placeholder="Search articles by title, keywords, or topic..."
              value={draftQuery}
              onChange={(e) =>
                setDraftState({ base: filters.query || '', value: e.target.value })
              }
            />
            {draftQuery && (
              <button
                type="button"
                className="cp-mt-clear-search"
                aria-label="Clear search"
                onClick={handleClearSearch}
              >
                <IconClose size={14} />
              </button>
            )}
          </div>
          <Button type="submit" variant="primary" size="md">
            <IconSearch size={15} />
            Search
          </Button>
        </form>

        {/* Dynamic Category Chips from GET /api/categories */}
        <div className="cp-kb-category-section">
          <div className="cp-kb-category-head">
            <span className="cp-field-label-inline">Browse by Category</span>
            {categoriesLoading && (
              <span className="cp-helper-text">Loading categories...</span>
            )}
          </div>

          {categoriesError ? (
            <div className="cp-category-error-box" role="alert">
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
          ) : (
            <div
              className="cp-kb-category-list"
              role="group"
              aria-label="Knowledge Base categories"
            >
              <button
                type="button"
                aria-pressed={!filters.categoryId}
                className={`cp-kb-cat-chip ${!filters.categoryId ? 'is-active' : ''}`}
                onClick={() => onUpdateFilters?.({ categoryId: '' })}
              >
                All Articles
              </button>
              {categories.map((category) => {
                const isActive = Number(filters.categoryId) === Number(category.categoryId)
                return (
                  <button
                    key={category.categoryId}
                    type="button"
                    aria-pressed={isActive}
                    className={`cp-kb-cat-chip ${isActive ? 'is-active' : ''}`}
                    onClick={() =>
                      onUpdateFilters?.({
                        categoryId: isActive ? '' : String(category.categoryId),
                      })
                    }
                  >
                    {category.categoryName}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="cp-filter-meta">
          <span className="cp-match-count">
            {hasActiveFilters ? (
              <>
                Showing <strong>{totalElements}</strong> matching article
                {totalElements === 1 ? '' : 's'}
                {activeCategoryObj ? ` in ${activeCategoryObj.categoryName}` : ''}
              </>
            ) : (
              <>
                <strong>{totalElements}</strong> published article
                {totalElements === 1 ? '' : 's'} available
              </>
            )}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              className="cp-clear-filters-btn"
              onClick={() => {
                setDraftState({ base: '', value: '' })
                onClearFilters?.()
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      </section>

      {/* 7 & 8. Published Articles Section (No fabricated featured/popular metrics) */}
      <section className="cp-card cp-kb-results-card" aria-label="Knowledge Base articles">
        <div className="cp-card-head">
          <div className="cp-card-head-title">
            <span className="cp-head-icon" aria-hidden="true">
              <IconBook size={18} />
            </span>
            <h2 className="cp-card-title">
              {activeCategoryObj ? `${activeCategoryObj.categoryName} Articles` : 'All Articles'}
            </h2>
          </div>
          <span className="cp-helper-text">Sorted by most recently updated</span>
        </div>

        {loading ? (
          <div className="cp-kb-body">
            <LoadingState label="Loading knowledge base articles..." rows={5} />
          </div>
        ) : loadError && articles.length === 0 ? (
          <div className="cp-kb-body">
            <ErrorState message={loadError} onRetry={onRetryArticles} />
          </div>
        ) : articles.length === 0 ? (
          <div className="cp-kb-body">
            {hasActiveFilters ? (
              <EmptyState
                icon={<IconSearch size={20} />}
                title="No matching articles found"
                description="Try adjusting your search keywords or selecting another category."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setDraftState({ base: '', value: '' })
                      onClearFilters?.()
                    }}
                  >
                    Clear Filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<IconBook size={20} />}
                title="No knowledge base articles available"
                description="There are no published help articles yet. Create a support ticket for personal assistance."
                action={
                  <Button variant="primary" size="sm" onClick={onCreateTicket}>
                    <IconPlus size={14} />
                    Create Support Ticket
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="cp-kb-grid">
              {articles.map((article) => {
                const updatedLabel = formatKbDate(article.updatedAt || article.createdAt)
                const tags = parseTags(article.tags)
                return (
                  <article key={article.articleId} className="cp-kb-article-card">
                    <div className="cp-kb-article-meta-top">
                      <span className="cp-kb-category-badge">
                        {article.categoryName || 'General'}
                      </span>
                      {updatedLabel && (
                        <span className="cp-helper-text">Updated {updatedLabel}</span>
                      )}
                    </div>

                    <h3 className="cp-kb-article-title">
                      <button
                        type="button"
                        className="cp-kb-article-title-btn"
                        onClick={() => onOpenArticle?.(article.articleId)}
                      >
                        {article.title}
                      </button>
                    </h3>

                    <p className="cp-kb-article-excerpt">{toCleanExcerpt(article.content)}</p>

                    {tags.length > 0 && (
                      <div className="cp-kb-tags-row" aria-label="Article tags">
                        {tags.map((tag) => (
                          <span key={tag} className="cp-kb-tag">
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="cp-kb-article-footer">
                      <button
                        type="button"
                        className="cp-view-details-btn"
                        onClick={() => onOpenArticle?.(article.articleId)}
                      >
                        <span>View Article</span>
                        <IconArrowRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="cp-pagination-bar">
              <div className="cp-pagination-summary">
                Showing <strong>{startRow}</strong>–<strong>{endRow}</strong> of{' '}
                <strong>{totalElements}</strong> article{totalElements === 1 ? '' : 's'}
                {totalPages > 0 ? ` · Page ${page + 1} of ${totalPages}` : ''}
              </div>
              <div className="cp-page-nav-btns">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 0 || loading}
                  onClick={() => onPageChange?.(page - 1)}
                >
                  <IconChevronLeft size={14} />
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={totalPages === 0 || page >= totalPages - 1 || loading}
                  onClick={() => onPageChange?.(page + 1)}
                >
                  Next
                  <IconChevronRight size={14} />
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 12. Support Ticket Callout */}
      <section className="cp-card cp-kb-callout" aria-label="Create a support ticket">
        <div className="cp-kb-callout-copy">
          <h2 className="cp-card-title">Couldn&apos;t find the answer?</h2>
          <p className="cp-body-text" style={{ margin: 0, color: '#475569' }}>
            Submit a support ticket with your details and our support team will assist you directly.
          </p>
        </div>
        <Button variant="primary" size="md" onClick={onCreateTicket}>
          <IconPlus size={15} />
          Create Support Ticket
        </Button>
      </section>
    </div>
  )
}
