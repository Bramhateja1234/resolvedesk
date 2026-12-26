import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { formatRelativeTime } from '../../utils/notifications'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { FormField, Input, SearchInput, Select, Textarea } from '../ui/FormControls'
import {
  IconBook,
  IconCheck,
  IconClock,
  IconPlus,
  IconRefresh,
} from '../ui/Icons'
import { PaginationControls, Table } from '../ui/Navigation'
import { ConfirmDialog, Modal } from '../ui/Overlay'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

function validateArticleForm(form) {
  const title = String(form.title || '').trim()
  const content = String(form.content || '').trim()
  const tags = String(form.tags || '').trim()
  if (!title) return 'Article title is required.'
  if (title.length < 3) return 'Article title must be at least 3 characters.'
  if (title.length > 200) return 'Article title must be at most 200 characters.'
  if (!content) return 'Article content is required.'
  if (content.length < 10) return 'Article content must be at least 10 characters.'
  if (content.length > 15000) return 'Article content must be at most 15,000 characters.'
  if (tags.length > 250) return 'Tags must be at most 250 characters.'
  return ''
}

function excerpt(text, maxLen = 84) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 3)}...`
}

function formatDateTime(value) {
  if (!value) return '—'
  const dt = new Date(value)
  return Number.isNaN(dt.getTime()) ? String(value) : dt.toLocaleString()
}

export function AdminKnowledgeBasePage({ categories: fallbackCategories = [] }) {
  const { showToast } = useToast()

  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(false)
  const [allCategories, setAllCategories] = useState(fallbackCategories)

  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({
    query: '',
    categoryId: '',
    published: '',
    sortBy: 'updatedAt',
    sortDir: 'desc',
    page: 0,
    size: 12,
  })
  const [pageData, setPageData] = useState({
    content: [],
    page: 0,
    size: 12,
    totalPages: 0,
    totalElements: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)
  const reqSeqRef = useRef(0)

  // Modals
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingArticle, setEditingArticle] = useState(null)
  const [form, setForm] = useState({
    title: '',
    content: '',
    categoryId: '',
    tags: '',
    published: false,
  })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [previewArticle, setPreviewArticle] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [actionBusyId, setActionBusyId] = useState(null)
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1100px)').matches
      : false
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia('(max-width: 1100px)')
    const onChange = (event) => setIsCompact(event.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.query) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setFilters((prev) => ({ ...prev, query: trimmed, page: 0 }))
    }, 240)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters.query])

  // Load summary + all categories (including inactive so existing links remain visible)
  useEffect(() => {
    let cancelled = false
    async function loadMeta() {
      const [sumRes, catRes] = await Promise.allSettled([
        api.get('/kb/summary'),
        api.get('/categories', { params: { includeInactive: true } }),
      ])
      if (cancelled) return

      if (
        sumRes.status === 'fulfilled' &&
        sumRes.value.data &&
        typeof sumRes.value.data.totalArticles === 'number'
      ) {
        setSummary(sumRes.value.data)
        setSummaryError(false)
      } else {
        setSummary(null)
        setSummaryError(true)
      }

      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value.data) && catRes.value.data.length > 0) {
        setAllCategories(catRes.value.data)
      } else if (fallbackCategories.length > 0) {
        setAllCategories(fallbackCategories)
      }
    }
    loadMeta()
    return () => {
      cancelled = true
    }
  }, [refreshTick, fallbackCategories])

  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadArticles() {
      try {
        const params = {
          page: filters.page,
          size: filters.size,
          sortBy: filters.sortBy,
          sortDir: filters.sortDir,
        }
        if (filters.query) params.query = filters.query
        if (filters.categoryId) params.categoryId = Number(filters.categoryId)
        if (filters.published !== '') params.published = filters.published === 'true'

        const { data } = await api.get('/kb', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
          setError('')
        } else {
          setPageData({ content: [], page: 0, size: filters.size, totalPages: 0, totalElements: 0 })
          setError('Unable to parse knowledge base response from server.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load knowledge base articles'))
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
  }, [filters, refreshTick])

  const triggerRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
  }, [])

  function openCreate() {
    setEditingArticle(null)
    setForm({ title: '', content: '', categoryId: '', tags: '', published: false })
    setFormError('')
    setEditorOpen(true)
  }

  function openEdit(article) {
    setEditingArticle(article)
    setForm({
      title: article.title || '',
      content: article.content || '',
      categoryId: article.categoryId != null ? String(article.categoryId) : '',
      tags: article.tags || '',
      published: Boolean(article.published),
    })
    setFormError('')
    setEditorOpen(true)
  }

  // Only active categories are selectable, except the article's existing deactivated category during edits
  const editorCategoryOptions = useMemo(() => {
    const activeOnes = allCategories.filter((c) => c.active !== false)
    if (
      editingArticle?.categoryId != null &&
      !activeOnes.some((c) => String(c.categoryId) === String(editingArticle.categoryId))
    ) {
      return [
        ...activeOnes,
        {
          categoryId: editingArticle.categoryId,
          categoryName: editingArticle.categoryName || `Category #${editingArticle.categoryId}`,
          active: false,
        },
      ]
    }
    return activeOnes
  }, [allCategories, editingArticle])

  async function saveWithStatus(publishFlag) {
    if (saving) return
    const validation = validateArticleForm(form)
    if (validation) {
      setFormError(validation)
      return
    }
    setSaving(true)
    setFormError('')
    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      categoryId: form.categoryId ? Number(form.categoryId) : null,
      tags: form.tags.trim() || null,
      published: publishFlag,
      version: editingArticle?.version ?? null,
    }
    try {
      if (editingArticle) {
        await api.put(`/kb/${editingArticle.articleId}`, payload)
        showToast(`Article "${payload.title}" updated.`)
      } else {
        await api.post('/kb', payload)
        showToast(publishFlag ? 'Article published.' : 'Draft saved.')
      }
      setEditorOpen(false)
      triggerRefresh()
    } catch (err) {
      setFormError(getApiError(err, 'Unable to save article'))
    } finally {
      setSaving(false)
    }
  }

  async function handleTogglePublish(article) {
    if (actionBusyId !== null) return
    const nextPublished = !article.published
    setActionBusyId(article.articleId)
    try {
      await api.patch(`/kb/${article.articleId}/publish`, null, {
        params: { published: nextPublished },
      })
      showToast(nextPublished ? 'Article published.' : 'Article moved to Draft.')
      if (previewArticle?.articleId === article.articleId) {
        setPreviewArticle((prev) => (prev ? { ...prev, published: nextPublished } : prev))
      }
      triggerRefresh()
    } catch (err) {
      showToast(getApiError(err, 'Unable to update publication status'), 'error')
    } finally {
      setActionBusyId(null)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || actionBusyId !== null) return
    const id = deleteTarget.articleId
    setActionBusyId(id)
    try {
      await api.delete(`/kb/${id}`)
      showToast('Article deleted.')
      if (previewArticle?.articleId === id) {
        setPreviewArticle(null)
      }
      setDeleteTarget(null)
      triggerRefresh()
    } catch (err) {
      showToast(getApiError(err, 'Unable to delete article'), 'error')
    } finally {
      setActionBusyId(null)
    }
  }

  function clearFilters() {
    setSearchInput('')
    setLoading(true)
    setError('')
    setFilters({
      query: '',
      categoryId: '',
      published: '',
      sortBy: 'updatedAt',
      sortDir: 'desc',
      page: 0,
      size: filters.size,
    })
  }

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      filters.categoryId ||
      filters.published !== '' ||
      filters.sortBy !== 'updatedAt' ||
      filters.sortDir !== 'desc'
  )

  const rows = pageData.content || []
  const sortValue = `${filters.sortBy}:${filters.sortDir}`

  const kpiCards = [
    {
      key: 'total',
      label: 'Total Articles',
      tone: 'blue',
      icon: <IconBook size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.totalArticles) : '…',
      isText: summaryError,
      sub: 'All Knowledge Base articles',
    },
    {
      key: 'published',
      label: 'Published Articles',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.publishedArticles) : '…',
      isText: summaryError,
      sub: 'Visible to Customer Portal users',
    },
    {
      key: 'draft',
      label: 'Draft Articles',
      tone: 'amber',
      icon: <IconClock size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.draftArticles) : '…',
      isText: summaryError,
      sub: 'Admin preview only (blocked for customers)',
    },
  ]

  return (
    <div className="akb-root">
      <div className="akb-header">
        <div className="akb-header-copy">
          <h1 className="akb-title">Knowledge Base Management</h1>
          <p className="akb-subtitle">
            Author, review, publish, and organize ResolveDesk help articles.
          </p>
        </div>

        <div className="akb-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openCreate}>
            <IconPlus size={14} />
            Create Article
          </Button>
        </div>
      </div>

      <div className="akb-kpi-grid">
        {kpiCards.map((card) => (
          <div key={card.key} className={`akb-kpi-card is-${card.tone}`}>
            <div className="akb-kpi-top">
              <span className="akb-kpi-label">{card.label}</span>
              <span className={`akb-kpi-icon is-${card.tone}`}>{card.icon}</span>
            </div>
            <div className={`akb-kpi-value ${card.isText ? 'is-text' : ''}`}>{card.value}</div>
            <span className="akb-kpi-sub">{card.sub}</span>
          </div>
        ))}
      </div>

      <Card>
        <div className="akb-filter-bar" role="group" aria-label="Knowledge Base filters">
          <div className="akb-search">
            <SearchInput
              placeholder="Search title, content, or tags..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <Select
            size="sm"
            className="akb-select"
            aria-label="Filter by publication status"
            value={filters.published}
            onChange={(e) => {
              setLoading(true)
              setFilters((prev) => ({ ...prev, published: e.target.value, page: 0 }))
            }}
          >
            <option value="">All statuses</option>
            <option value="true">Published</option>
            <option value="false">Draft</option>
          </Select>

          <Select
            size="sm"
            className="akb-select"
            aria-label="Filter by category"
            value={filters.categoryId}
            onChange={(e) => {
              setLoading(true)
              setFilters((prev) => ({ ...prev, categoryId: e.target.value, page: 0 }))
            }}
          >
            <option value="">All categories</option>
            {allCategories.map((cat) => (
              <option key={cat.categoryId} value={cat.categoryId}>
                {cat.categoryName}
                {cat.active === false ? ' (Inactive)' : ''}
              </option>
            ))}
          </Select>

          <Select
            size="sm"
            className="akb-select"
            aria-label="Sort articles"
            value={sortValue}
            onChange={(e) => {
              const [sortBy, sortDir] = e.target.value.split(':')
              setLoading(true)
              setFilters((prev) => ({ ...prev, sortBy, sortDir, page: 0 }))
            }}
          >
            <option value="updatedAt:desc">Recently updated</option>
            <option value="createdAt:desc">Newest created</option>
            <option value="createdAt:asc">Oldest created</option>
            <option value="title:asc">Title (A → Z)</option>
            <option value="title:desc">Title (Z → A)</option>
          </Select>

          {hasActiveFilters && (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </div>

        {loading && rows.length === 0 ? (
          <div className="akb-state-pad">
            <LoadingState label="Loading knowledge base articles..." rows={5} />
          </div>
        ) : error && rows.length === 0 ? (
          <div className="akb-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="akb-state-pad">
            <EmptyState
              icon={<IconBook size={18} />}
              title={hasActiveFilters ? 'No matching articles' : 'No knowledge base articles yet'}
              description={
                hasActiveFilters
                  ? 'Try clearing or broadening your search, category, or status filters.'
                  : 'Create your first help article as a Draft or publish it straight to customers.'
              }
            />
          </div>
        ) : (
          <>
            {!isCompact ? (
              <div className="akb-table-view">
                <Table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Article Title</th>
                      <th>Content Preview</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th>Updated</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((article) => (
                      <tr key={article.articleId} className={!article.published ? 'akb-row-draft' : ''}>
                        <td className="akb-id">#{article.articleId}</td>
                        <td>
                          <button
                            type="button"
                            className="akb-title-btn"
                            onClick={() => setPreviewArticle(article)}
                          >
                            {article.title}
                          </button>
                        </td>
                        <td className="akb-preview">{excerpt(article.content)}</td>
                        <td>
                          {article.categoryName ? (
                            <span className="akb-cat-cell">
                              {article.categoryName}
                              {article.categoryActive === false && (
                                <Badge tone="neutral">Inactive</Badge>
                              )}
                            </span>
                          ) : (
                            'Uncategorized'
                          )}
                        </td>
                        <td>
                          <Badge tone={article.published ? 'success' : 'warning'} dot>
                            {article.published ? 'Published' : 'Draft'}
                          </Badge>
                        </td>
                        <td className="akb-muted" title={formatDateTime(article.createdAt)}>
                          {article.createdAt ? formatRelativeTime(article.createdAt) : '—'}
                        </td>
                        <td className="akb-muted" title={formatDateTime(article.updatedAt)}>
                          {article.updatedAt ? formatRelativeTime(article.updatedAt) : '—'}
                        </td>
                        <td>
                          <div className="akb-actions">
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={() => setPreviewArticle(article)}
                            >
                              Preview
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEdit(article)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant={article.published ? 'secondary' : 'primary'}
                              size="sm"
                              loading={actionBusyId === article.articleId}
                              disabled={actionBusyId !== null}
                              onClick={() => handleTogglePublish(article)}
                            >
                              {article.published ? 'Unpublish' : 'Publish'}
                            </Button>
                            <Button
                              variant="link-danger"
                              size="sm"
                              disabled={actionBusyId !== null}
                              onClick={() => setDeleteTarget(article)}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : (
              <div className="akb-mobile-list">
                {rows.map((article) => (
                  <div
                    key={`m-${article.articleId}`}
                    className={`akb-mobile-card ${!article.published ? 'is-draft' : ''}`}
                  >
                    <div className="akb-mobile-top">
                      <button
                        type="button"
                        className="akb-title-btn"
                        onClick={() => setPreviewArticle(article)}
                      >
                        {article.title}
                      </button>
                      <Badge tone={article.published ? 'success' : 'warning'} dot>
                        {article.published ? 'Published' : 'Draft'}
                      </Badge>
                    </div>
                    <p className="akb-mobile-preview">{excerpt(article.content, 110)}</p>
                    <div className="akb-mobile-meta">
                      <span>#{article.articleId}</span>
                      <span>
                        {article.categoryName || 'Uncategorized'}
                        {article.categoryActive === false ? ' (Inactive)' : ''}
                      </span>
                      <span>Updated {article.updatedAt ? formatRelativeTime(article.updatedAt) : '—'}</span>
                    </div>
                    <div className="akb-actions">
                      <Button variant="soft" size="sm" onClick={() => setPreviewArticle(article)}>
                        Preview
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => openEdit(article)}>
                        Edit
                      </Button>
                      <Button
                        variant={article.published ? 'secondary' : 'primary'}
                        size="sm"
                        loading={actionBusyId === article.articleId}
                        disabled={actionBusyId !== null}
                        onClick={() => handleTogglePublish(article)}
                      >
                        {article.published ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Button
                        variant="link-danger"
                        size="sm"
                        disabled={actionBusyId !== null}
                        onClick={() => setDeleteTarget(article)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <PaginationControls
              page={pageData.page}
              totalPages={pageData.totalPages}
              totalElements={pageData.totalElements}
              onPageChange={(nextPage) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, page: nextPage }))
              }}
            />
          </>
        )}
      </Card>

      <div className="akb-policy-note">
        <IconBook size={15} />
        <span>
          <strong>Schema &amp; Security Policy:</strong> The Knowledge Base schema supports <code>title</code>, <code>content</code>, <code>category</code>, <code>tags</code>, and <code>published</code> (no separate short-description, archive status, or view-count columns exist). Draft articles are blocked server-side for customers. Article previews render plain text safely without executing HTML or scripts.
        </span>
      </div>

      {/* Create / Edit Modal */}
      <Modal
        open={editorOpen}
        size="lg"
        title={editingArticle ? 'Edit Article' : 'Create Article'}
        subtitle={
          editingArticle
            ? `Article #${editingArticle.articleId} • Created ${formatDateTime(editingArticle.createdAt)}`
            : 'Write a help article and save it as a Draft or publish it immediately.'
        }
        titleId="admin-kb-editor-title"
        onClose={() => {
          if (!saving) setEditorOpen(false)
        }}
      >
        <form
          className="akb-form"
          onSubmit={(e) => {
            e.preventDefault()
            saveWithStatus(form.published)
          }}
          noValidate
        >
          {formError && <Alert variant="error">{formError}</Alert>}

          <FormField
            label="Article Title"
            htmlFor="akb-title-input"
            helper={`${form.title.length}/200 characters`}
            required
          >
            <Input
              id="akb-title-input"
              required
              maxLength={200}
              placeholder="e.g., How to reset your account password"
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            />
          </FormField>

          <div className="akb-form-row">
            <FormField label="Category" htmlFor="akb-category-input">
              <Select
                id="akb-category-input"
                value={form.categoryId}
                onChange={(e) => setForm((prev) => ({ ...prev, categoryId: e.target.value }))}
              >
                <option value="">Uncategorized</option>
                {editorCategoryOptions.map((cat) => (
                  <option key={cat.categoryId} value={cat.categoryId}>
                    {cat.categoryName}
                    {cat.active === false ? ' (Inactive — current)' : ''}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Tags (optional)"
              htmlFor="akb-tags-input"
              helper={`${form.tags.length}/250 characters`}
            >
              <Input
                id="akb-tags-input"
                maxLength={250}
                placeholder="billing, password, login"
                value={form.tags}
                onChange={(e) => setForm((prev) => ({ ...prev, tags: e.target.value }))}
              />
            </FormField>
          </div>

          <FormField
            label="Article Content (plain text)"
            htmlFor="akb-content-input"
            helper={`${form.content.length}/15,000 characters — rendered safely without HTML execution`}
            required
          >
            <Textarea
              id="akb-content-input"
              required
              rows={8}
              maxLength={15000}
              placeholder="Write clear, step-by-step instructions..."
              value={form.content}
              onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
            />
          </FormField>

          <div className="akb-form-actions">
            <Button
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={() => setEditorOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={saving && !form.published}
              disabled={saving}
              onClick={() => {
                setForm((prev) => ({ ...prev, published: false }))
                saveWithStatus(false)
              }}
            >
              Save as Draft
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={saving && form.published}
              disabled={saving}
              onClick={() => {
                setForm((prev) => ({ ...prev, published: true }))
                saveWithStatus(true)
              }}
            >
              {editingArticle?.published ? 'Save & Keep Published' : 'Save & Publish'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Safe Plain-Text Preview Modal */}
      <Modal
        open={Boolean(previewArticle)}
        size="lg"
        title={previewArticle?.title || 'Article Preview'}
        subtitle={
          previewArticle
            ? `Article #${previewArticle.articleId} • ${previewArticle.published ? 'Published' : 'Draft (Admin-only preview)'}`
            : ''
        }
        titleId="admin-kb-preview-title"
        onClose={() => setPreviewArticle(null)}
      >
        {previewArticle && (
          <div className="akb-preview-body">
            <div className="akb-preview-badges">
              <Badge tone={previewArticle.published ? 'success' : 'warning'} dot>
                {previewArticle.published ? 'Published' : 'Draft'}
              </Badge>
              <Badge tone="neutral">
                {previewArticle.categoryName || 'Uncategorized'}
                {previewArticle.categoryActive === false ? ' (Inactive)' : ''}
              </Badge>
              {previewArticle.tags &&
                previewArticle.tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .map((tag, idx) => (
                    <Badge key={`${tag}-${idx}`} tone="brand">
                      {tag}
                    </Badge>
                  ))}
            </div>

            {/* Rendered strictly as React text node — prevents stored/reflected XSS */}
            <div className="akb-preview-content">{previewArticle.content}</div>

            <div className="akb-preview-meta">
              <span>Author: {previewArticle.authorName || 'System'}</span>
              <span>Created: {formatDateTime(previewArticle.createdAt)}</span>
              <span>Updated: {formatDateTime(previewArticle.updatedAt)}</span>
            </div>

            <div className="akb-form-actions">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const target = previewArticle
                  setPreviewArticle(null)
                  openEdit(target)
                }}
              >
                Edit Article
              </Button>
              <Button
                variant={previewArticle.published ? 'secondary' : 'primary'}
                size="sm"
                loading={actionBusyId === previewArticle.articleId}
                onClick={() => handleTogglePublish(previewArticle)}
              >
                {previewArticle.published ? 'Unpublish' : 'Publish'}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setPreviewArticle(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Article"
        message={`Permanently delete "${deleteTarget?.title || ''}"? This cannot be undone and removes the article from the Knowledge Base immediately.`}
        confirmLabel="Delete Article"
        danger
        busy={actionBusyId !== null}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
