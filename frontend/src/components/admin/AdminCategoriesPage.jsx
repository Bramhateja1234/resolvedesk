import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { formatRelativeTime } from '../../utils/notifications'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { FormField, Input, SearchInput, Select, Textarea } from '../ui/FormControls'
import {
  IconCheck,
  IconClock,
  IconPlus,
  IconRefresh,
  IconTag,
  IconTicket,
} from '../ui/Icons'
import { PaginationControls, Table } from '../ui/Navigation'
import { ConfirmDialog, Modal } from '../ui/Overlay'
import { Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

function validateCategoryForm(form) {
  const name = String(form.categoryName || '').trim()
  const desc = String(form.description || '').trim()
  if (!name) return 'Category name is required.'
  if (name.length < 2) return 'Category name must be at least 2 characters.'
  if (name.length > 100) return 'Category name must be at most 100 characters.'
  if (desc.length > 255) return 'Description must be at most 255 characters.'
  return ''
}

export function AdminCategoriesPage({ onCategoriesChanged }) {
  const { showToast } = useToast()

  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(false)

  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({
    search: '',
    active: '',
    sortBy: 'categoryName',
    sortDir: 'asc',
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

  // Modal state for Create / Edit
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRow, setEditingRow] = useState(null)
  const [form, setForm] = useState({ categoryName: '', description: '', active: true })
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  // Confirmation dialogs
  const [statusTarget, setStatusTarget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setFilters((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 240)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters.search])

  useEffect(() => {
    let cancelled = false
    async function loadSummary() {
      try {
        const { data } = await api.get('/categories/summary')
        if (!cancelled) {
          if (data && typeof data.totalCategories === 'number') {
            setSummary(data)
            setSummaryError(false)
          } else {
            setSummary(null)
            setSummaryError(true)
          }
        }
      } catch {
        if (!cancelled) {
          setSummary(null)
          setSummaryError(true)
        }
      }
    }
    loadSummary()
    return () => {
      cancelled = true
    }
  }, [refreshTick])

  useEffect(() => {
    let cancelled = false
    const seq = reqSeqRef.current + 1
    reqSeqRef.current = seq

    async function loadPage() {
      try {
        const params = {
          page: filters.page,
          size: filters.size,
          sortBy: filters.sortBy,
          sortDir: filters.sortDir,
        }
        if (filters.search) params.search = filters.search
        if (filters.active !== '') params.active = filters.active === 'true'

        const { data } = await api.get('/categories/paged', { params })
        if (cancelled || seq !== reqSeqRef.current) return
        if (data && Array.isArray(data.content)) {
          setPageData(data)
          setError('')
        } else {
          setPageData({ content: [], page: 0, size: filters.size, totalPages: 0, totalElements: 0 })
          setError('Unable to parse categories response from server.')
        }
      } catch (err) {
        if (cancelled || seq !== reqSeqRef.current) return
        setError(getApiError(err, 'Unable to load categories'))
      } finally {
        if (!cancelled && seq === reqSeqRef.current) {
          setLoading(false)
        }
      }
    }
    loadPage()
    return () => {
      cancelled = true
    }
  }, [filters, refreshTick])

  const triggerRefresh = useCallback(() => {
    setLoading(true)
    setError('')
    setRefreshTick((t) => t + 1)
  }, [])

  function openCreateModal() {
    setEditingRow(null)
    setForm({ categoryName: '', description: '', active: true })
    setFormError('')
    setModalOpen(true)
  }

  function openEditModal(row) {
    setEditingRow(row)
    setForm({
      categoryName: row.categoryName || '',
      description: row.description || '',
      active: Boolean(row.active),
    })
    setFormError('')
    setModalOpen(true)
  }

  async function handleSaveForm(event) {
    event.preventDefault()
    if (saving) return
    const validation = validateCategoryForm(form)
    if (validation) {
      setFormError(validation)
      return
    }
    setSaving(true)
    setFormError('')
    const payload = {
      categoryName: form.categoryName.trim(),
      description: form.description.trim() || null,
      active: Boolean(form.active),
    }
    try {
      if (editingRow) {
        await api.put(`/categories/${editingRow.categoryId}`, payload)
        showToast(`Category "${payload.categoryName}" updated.`)
      } else {
        await api.post('/categories', payload)
        showToast(`Category "${payload.categoryName}" created.`)
      }
      setModalOpen(false)
      triggerRefresh()
      onCategoriesChanged?.()
    } catch (err) {
      setFormError(getApiError(err, 'Unable to save category'))
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmStatus() {
    if (!statusTarget || actionBusy) return
    setActionBusy(true)
    const nextActive = !statusTarget.active
    try {
      await api.patch(`/categories/${statusTarget.categoryId}/status`, { active: nextActive })
      showToast(
        `Category "${statusTarget.categoryName}" ${nextActive ? 'activated' : 'deactivated'}.`
      )
      setStatusTarget(null)
      triggerRefresh()
      onCategoriesChanged?.()
    } catch (err) {
      showToast(getApiError(err, 'Unable to update category status'), 'error')
    } finally {
      setActionBusy(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || actionBusy) return
    setActionBusy(true)
    try {
      await api.delete(`/categories/${deleteTarget.categoryId}`)
      showToast(`Category "${deleteTarget.categoryName}" deleted.`)
      setDeleteTarget(null)
      triggerRefresh()
      onCategoriesChanged?.()
    } catch (err) {
      showToast(getApiError(err, 'Unable to delete category'), 'error')
    } finally {
      setActionBusy(false)
    }
  }

  function clearFilters() {
    setSearchInput('')
    setLoading(true)
    setError('')
    setFilters({
      search: '',
      active: '',
      sortBy: 'categoryName',
      sortDir: 'asc',
      page: 0,
      size: filters.size,
    })
  }

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      filters.active !== '' ||
      filters.sortBy !== 'categoryName' ||
      filters.sortDir !== 'asc'
  )

  const sortValue = `${filters.sortBy}:${filters.sortDir}`
  const rows = pageData.content || []

  const kpiCards = [
    {
      key: 'total',
      label: 'Total Categories',
      tone: 'blue',
      icon: <IconTag size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.totalCategories) : '…',
      isText: summaryError,
      sub: 'Configured ticket & KB taxonomy',
    },
    {
      key: 'active',
      label: 'Active Categories',
      tone: 'green',
      icon: <IconCheck size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.activeCategories) : '…',
      isText: summaryError,
      sub: 'Selectable for new tickets',
    },
    {
      key: 'inactive',
      label: 'Inactive Categories',
      tone: 'amber',
      icon: <IconClock size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.inactiveCategories) : '…',
      isText: summaryError,
      sub: 'Blocked on new ticket creation',
    },
    {
      key: 'inUse',
      label: 'Categories In Use',
      tone: 'indigo',
      icon: <IconTicket size={16} />,
      value: summaryError ? 'Unavailable' : summary ? String(summary.categoriesInUse) : '…',
      isText: summaryError,
      sub: 'Referenced by tickets or KB articles',
    },
  ]

  return (
    <div className="acat-root">
      <div className="acat-header">
        <div className="acat-header-copy">
          <h1 className="acat-title">Category Management</h1>
          <p className="acat-subtitle">
            Organize support categories, active status, and ticket routing taxonomy.
          </p>
        </div>

        <div className="acat-header-actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={triggerRefresh}>
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateModal}>
            <IconPlus size={14} />
            Create Category
          </Button>
        </div>
      </div>

      <div className="acat-kpi-grid">
        {kpiCards.map((card) => (
          <div key={card.key} className={`acat-kpi-card is-${card.tone}`}>
            <div className="acat-kpi-top">
              <span className="acat-kpi-label">{card.label}</span>
              <span className={`acat-kpi-icon is-${card.tone}`}>{card.icon}</span>
            </div>
            <div className={`acat-kpi-value ${card.isText ? 'is-text' : ''}`}>{card.value}</div>
            <span className="acat-kpi-sub">{card.sub}</span>
          </div>
        ))}
      </div>

      <Card>
        <div className="acat-filter-bar" role="group" aria-label="Category filters">
          <div className="acat-search">
            <SearchInput
              placeholder="Search name or description..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>

          <Select
            size="sm"
            className="acat-select"
            aria-label="Filter by status"
            value={filters.active}
            onChange={(e) => {
              setLoading(true)
              setFilters((prev) => ({ ...prev, active: e.target.value, page: 0 }))
            }}
          >
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </Select>

          <Select
            size="sm"
            className="acat-select"
            aria-label="Sort categories"
            value={sortValue}
            onChange={(e) => {
              const [sortBy, sortDir] = e.target.value.split(':')
              setLoading(true)
              setFilters((prev) => ({ ...prev, sortBy, sortDir, page: 0 }))
            }}
          >
            <option value="categoryName:asc">Name (A → Z)</option>
            <option value="categoryName:desc">Name (Z → A)</option>
            <option value="createdAt:desc">Newest first</option>
            <option value="categoryId:asc">ID (Low → High)</option>
            <option value="active:desc">Active first</option>
          </Select>

          {hasActiveFilters && (
            <Button variant="secondary" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </div>

        {loading && rows.length === 0 ? (
          <div className="acat-state-pad">
            <LoadingState label="Loading categories..." rows={5} />
          </div>
        ) : error && rows.length === 0 ? (
          <div className="acat-state-pad">
            <ErrorState message={error} onRetry={triggerRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="acat-state-pad">
            <EmptyState
              icon={<IconTag size={18} />}
              title={hasActiveFilters ? 'No matching categories' : 'No categories configured'}
              description={
                hasActiveFilters
                  ? 'Try clearing or broadening your search and status filters.'
                  : 'Create your first support category to classify customer tickets.'
              }
            />
          </div>
        ) : (
          <>
            <div className="acat-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Category Name</th>
                    <th>Description</th>
                    <th>Status</th>
                    <th>Tickets</th>
                    <th>KB Articles</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const isReferenced = row.ticketCount > 0 || row.articleCount > 0
                    return (
                      <tr key={row.categoryId} className={!row.active ? 'acat-row-inactive' : ''}>
                        <td className="acat-id">#{row.categoryId}</td>
                        <td className="acat-name">{row.categoryName}</td>
                        <td className="acat-desc">{row.description || '—'}</td>
                        <td>
                          <Badge tone={row.active ? 'success' : 'neutral'} dot>
                            {row.active ? 'ACTIVE' : 'INACTIVE'}
                          </Badge>
                        </td>
                        <td><strong>{row.ticketCount}</strong></td>
                        <td>{row.articleCount}</td>
                        <td className="acat-muted">
                          {row.createdAt ? formatRelativeTime(row.createdAt) : '—'}
                        </td>
                        <td>
                          <div className="acat-actions">
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={() => openEditModal(row)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={actionBusy}
                              onClick={() => setStatusTarget(row)}
                            >
                              {row.active ? 'Deactivate' : 'Activate'}
                            </Button>
                            <Button
                              variant="link-danger"
                              size="sm"
                              disabled={actionBusy || isReferenced}
                              title={
                                isReferenced
                                  ? 'Cannot delete while linked to tickets or Knowledge Base articles. Deactivate instead.'
                                  : 'Delete unused category'
                              }
                              onClick={() => setDeleteTarget(row)}
                            >
                              {isReferenced ? 'In use' : 'Delete'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </div>

            <div className="acat-mobile-list">
              {rows.map((row) => {
                const isReferenced = row.ticketCount > 0 || row.articleCount > 0
                return (
                  <div
                    key={`m-${row.categoryId}`}
                    className={`acat-mobile-card ${!row.active ? 'is-inactive' : ''}`}
                  >
                    <div className="acat-mobile-top">
                      <div>
                        <strong className="acat-name">{row.categoryName}</strong>
                        <span className="acat-id-sub"> #{row.categoryId}</span>
                      </div>
                      <Badge tone={row.active ? 'success' : 'neutral'} dot>
                        {row.active ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </div>
                    <p className="acat-mobile-desc">{row.description || 'No description provided.'}</p>
                    <div className="acat-mobile-meta">
                      <span>Tickets: <strong>{row.ticketCount}</strong></span>
                      <span>KB Articles: <strong>{row.articleCount}</strong></span>
                      <span>{row.createdAt ? formatRelativeTime(row.createdAt) : '—'}</span>
                    </div>
                    <div className="acat-actions">
                      <Button variant="soft" size="sm" onClick={() => openEditModal(row)}>
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={actionBusy}
                        onClick={() => setStatusTarget(row)}
                      >
                        {row.active ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        variant="link-danger"
                        size="sm"
                        disabled={actionBusy || isReferenced}
                        onClick={() => setDeleteTarget(row)}
                      >
                        {isReferenced ? 'In use' : 'Delete'}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>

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

      <div className="acat-policy-note">
        <IconTag size={15} />
        <span>
          <strong>Safe Lifecycle Policy:</strong> Categories linked to tickets or Knowledge Base articles cannot be physically deleted (no cascading data loss). Deactivating a category preserves existing tickets while blocking new ticket creation and reclassification to that inactive category server-side.
        </span>
      </div>

      <Modal
        open={modalOpen}
        size="md"
        title={editingRow ? 'Edit Category' : 'Create Category'}
        subtitle={
          editingRow
            ? `Category #${editingRow.categoryId} • Existing ticket and KB links remain preserved.`
            : 'Add a support category for Customer and Agent workflows.'
        }
        titleId="admin-cat-modal-title"
        onClose={() => {
          if (!saving) setModalOpen(false)
        }}
      >
        <form className="acat-form" onSubmit={handleSaveForm} noValidate>
          {formError && <Alert variant="error">{formError}</Alert>}

          <FormField
            label="Category Name"
            htmlFor="acat-name-input"
            helper={`${form.categoryName.length}/100 characters`}
            required
          >
            <Input
              id="acat-name-input"
              required
              maxLength={100}
              placeholder="e.g., Billing & Invoices"
              value={form.categoryName}
              onChange={(e) => setForm((prev) => ({ ...prev, categoryName: e.target.value }))}
            />
          </FormField>

          <FormField
            label="Description"
            htmlFor="acat-desc-input"
            helper={`${form.description.length}/255 characters`}
          >
            <Textarea
              id="acat-desc-input"
              rows={3}
              maxLength={255}
              placeholder="Optional description shown to administrators"
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            />
          </FormField>

          <label className="acat-checkbox-row" htmlFor="acat-active-input">
            <input
              id="acat-active-input"
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
            />
            <span>Active (available for new ticket creation and reclassification)</span>
          </label>

          <div className="acat-form-actions">
            <Button
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              {saving ? 'Saving...' : editingRow ? 'Save Changes' : 'Create Category'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.active ? 'Deactivate Category' : 'Activate Category'}
        message={
          statusTarget?.active
            ? `Deactivate "${statusTarget?.categoryName}"? Existing linked tickets (${statusTarget?.ticketCount || 0}) and KB articles (${statusTarget?.articleCount || 0}) will be preserved, but new tickets can no longer select this category.`
            : `Activate "${statusTarget?.categoryName}" so customers and agents can select it for new tickets again?`
        }
        confirmLabel={statusTarget?.active ? 'Deactivate' : 'Activate'}
        danger={Boolean(statusTarget?.active)}
        busy={actionBusy}
        onConfirm={handleConfirmStatus}
        onCancel={() => setStatusTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Category"
        message={`Permanently delete unused category "${deleteTarget?.categoryName}"? This action cannot be undone.`}
        confirmLabel="Delete Category"
        danger
        busy={actionBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
