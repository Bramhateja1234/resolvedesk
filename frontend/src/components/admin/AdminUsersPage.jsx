import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getApiError } from '../../api/client'
import { Button } from '../ui/Button'
import { Alert, Badge, EmptyState, ErrorState, LoadingState } from '../ui/Feedback'
import { SearchInput, Select } from '../ui/FormControls'
import { IconDownload, IconRefresh, IconShield, IconUser, IconUsers } from '../ui/Icons'
import { PaginationControls, Table } from '../ui/Navigation'
import { ConfirmDialog } from '../ui/Overlay'
import { Avatar, Card } from '../ui/Surface'
import { useToast } from '../ui/useToast'

const SORT_OPTIONS = [
  { value: 'userId:desc', label: 'Newest ID', sortBy: 'userId', sortDir: 'desc' },
  { value: 'userId:asc', label: 'Oldest ID', sortBy: 'userId', sortDir: 'asc' },
  { value: 'name:asc', label: 'Name (A–Z)', sortBy: 'name', sortDir: 'asc' },
  { value: 'name:desc', label: 'Name (Z–A)', sortBy: 'name', sortDir: 'desc' },
  { value: 'email:asc', label: 'Email (A–Z)', sortBy: 'email', sortDir: 'asc' },
  { value: 'createdAt:desc', label: 'Joined (Newest)', sortBy: 'createdAt', sortDir: 'desc' },
  { value: 'createdAt:asc', label: 'Joined (Oldest)', sortBy: 'createdAt', sortDir: 'asc' },
  { value: 'role:asc', label: 'Role (A–Z)', sortBy: 'role', sortDir: 'asc' },
  { value: 'active:desc', label: 'Status (Active first)', sortBy: 'active', sortDir: 'desc' },
]

const PAGE_SIZE_OPTIONS = [10, 20, 50]

function formatMemberDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString()
}

function getRoleTone(role) {
  switch (String(role || '').toUpperCase()) {
    case 'ADMIN':
      return 'brand'
    case 'AGENT':
      return 'info'
    default:
      return 'neutral'
  }
}

export function AdminUsersPage({ currentUser, onUsersChanged }) {
  const { showToast } = useToast()

  const [summary, setSummary] = useState(null)
  const [summaryError, setSummaryError] = useState(false)

  const [usersPage, setUsersPage] = useState({
    content: [],
    page: 0,
    size: 10,
    totalPages: 0,
    totalElements: 0,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({
    search: '',
    role: '',
    active: '',
    sort: 'userId:desc',
    page: 0,
    size: 10,
  })

  const [refreshTick, setRefreshTick] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmState, setConfirmState] = useState(null)
  const [busy, setBusy] = useState(false)

  const [selectedUserId, setSelectedUserId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailReqSeqRef = useRef(0)

  // Debounce search text into server-side query param
  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === filters.search) return undefined
    const timer = window.setTimeout(() => {
      setLoading(true)
      setFilters((prev) => ({ ...prev, search: trimmed, page: 0 }))
    }, 220)
    return () => window.clearTimeout(timer)
  }, [searchInput, filters.search])

  // Load KPI summary from /api/users/summary
  useEffect(() => {
    let cancelled = false
    async function loadSummary() {
      try {
        const { data } = await api.get('/users/summary')
        if (!cancelled) {
          if (data && typeof data === 'object' && !Array.isArray(data) && typeof data.totalUsers === 'number') {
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

  // Load server-side paginated users list
  useEffect(() => {
    let cancelled = false
    async function loadUsers() {
      setLoading(true)
      setLoadError('')
      const sortMeta = SORT_OPTIONS.find((s) => s.value === filters.sort) || SORT_OPTIONS[0]
      const params = {
        page: filters.page,
        size: filters.size,
        sortBy: sortMeta.sortBy,
        sortDir: sortMeta.sortDir,
      }
      if (filters.search) params.search = filters.search
      if (filters.role) params.role = filters.role
      if (filters.active !== '') params.active = filters.active === 'true'

      try {
        const { data } = await api.get('/users/paged', { params })
        if (!cancelled) {
          if (data && !Array.isArray(data) && Array.isArray(data.content)) {
            setUsersPage(data)
          } else {
            setUsersPage({ content: [], page: 0, size: filters.size, totalPages: 0, totalElements: 0 })
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(getApiError(err, 'Unable to load users list'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    loadUsers()
    return () => {
      cancelled = true
    }
  }, [filters, refreshTick])

  const loadUserDetail = useCallback(async (userId) => {
    const seq = ++detailReqSeqRef.current
    setDetailLoading(true)
    setDetailError('')
    try {
      const { data } = await api.get(`/users/${userId}`)
      if (detailReqSeqRef.current === seq) {
        setDetail(data && !Array.isArray(data) ? data : null)
      }
    } catch (err) {
      if (detailReqSeqRef.current === seq) {
        setDetail(null)
        setDetailError(getApiError(err, 'Unable to load user details'))
      }
    } finally {
      if (detailReqSeqRef.current === seq) {
        setDetailLoading(false)
      }
    }
  }, [])

  function openUserDetail(userId) {
    setSelectedUserId(userId)
    setDetail(null)
    setDetailError('')
    loadUserDetail(userId)
  }

  function closeUserDetail() {
    detailReqSeqRef.current += 1
    setSelectedUserId(null)
    setDetail(null)
    setDetailError('')
    setDetailLoading(false)
  }

  useEffect(() => {
    if (!selectedUserId) return undefined
    function handleEsc(e) {
      if (e.key === 'Escape' && !confirmState) closeUserDetail()
    }
    window.addEventListener('keydown', handleEsc)
    return () => window.removeEventListener('keydown', handleEsc)
  }, [selectedUserId, confirmState])

  const hasActiveFilters = Boolean(
    searchInput.trim() || filters.role || filters.active !== '' || filters.sort !== 'userId:desc'
  )

  function handleRefresh() {
    setActionError('')
    setRefreshTick((t) => t + 1)
    if (selectedUserId) loadUserDetail(selectedUserId)
  }

  function handleClearFilters() {
    setSearchInput('')
    setFilters((prev) => ({
      ...prev,
      search: '',
      role: '',
      active: '',
      sort: 'userId:desc',
      page: 0,
    }))
  }

  async function handleExportCsv() {
    if (exporting) return
    setExporting(true)
    setActionError('')
    try {
      const sortMeta = SORT_OPTIONS.find((s) => s.value === filters.sort) || SORT_OPTIONS[0]
      const params = {
        sortBy: sortMeta.sortBy,
        sortDir: sortMeta.sortDir,
      }
      if (filters.search) params.search = filters.search
      if (filters.role) params.role = filters.role
      if (filters.active !== '') params.active = filters.active === 'true'

      const res = await api.get('/users/export', { params, responseType: 'blob' })
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'resolvedesk-users.csv'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      showToast('User export downloaded.')
    } catch (err) {
      setActionError(getApiError(err, 'Unable to export users CSV'))
    } finally {
      setExporting(false)
    }
  }

  function promptStatusChange(userRow) {
    const nextActive = !userRow.active
    setConfirmState({
      title: nextActive ? 'Activate Account' : 'Deactivate Account',
      message: nextActive
        ? `Reactivate ${userRow.name} (${userRow.email})? They will be able to sign in again immediately.`
        : `Deactivate ${userRow.name} (${userRow.email})? Their active session will be invalidated immediately and they will be blocked from signing in until reactivated.`,
      confirmLabel: nextActive ? 'Activate Account' : 'Deactivate Account',
      danger: !nextActive,
      run: async () => {
        await api.patch(`/users/${userRow.userId}/status`, { active: nextActive })
        const msg = `${userRow.name} has been ${nextActive ? 'activated' : 'deactivated'}.`
        setNotice(msg)
        showToast(msg)
      },
    })
  }

  function promptRoleChange(userRow, nextRole) {
    const currentRole = String(userRow.role || '').toUpperCase()
    const targetRole = String(nextRole || '').toUpperCase()
    if (!targetRole || targetRole === currentRole) return
    if (targetRole === 'ADMIN') return

    setConfirmState({
      title: 'Change User Role',
      message: `Change ${userRow.name} (${userRow.email}) from ${currentRole} to ${targetRole}? ${
        targetRole === 'AGENT'
          ? 'They will gain access to the Agent Portal, unassigned queue, and staff ticket tools.'
          : 'They will lose Agent Portal staff access and return to Customer Portal permissions.'
      }`,
      confirmLabel: 'Confirm Role Change',
      danger: false,
      run: async () => {
        await api.put(`/users/${userRow.userId}/role`, { role: targetRole })
        const msg = `Updated ${userRow.name}'s role to ${targetRole}.`
        setNotice(msg)
        showToast(msg)
      },
    })
  }

  async function executeConfirmedAction() {
    if (!confirmState || busy) return
    setBusy(true)
    setActionError('')
    setNotice('')
    try {
      await confirmState.run()
      setConfirmState(null)
      setRefreshTick((t) => t + 1)
      if (selectedUserId) {
        await loadUserDetail(selectedUserId)
      }
      onUsersChanged?.()
    } catch (err) {
      setActionError(getApiError(err, 'Unable to update user account'))
      setConfirmState(null)
    } finally {
      setBusy(false)
    }
  }

  const kpiCards = [
    {
      id: 'total',
      label: 'Total Users',
      value: summary ? summary.totalUsers : summaryError ? 'Unavailable' : '—',
      sub: summary ? 'All registered accounts' : 'Count unavailable',
      tone: 'blue',
      icon: <IconUsers size={18} />,
    },
    {
      id: 'customers',
      label: 'Total Customers',
      value: summary ? summary.totalCustomers : summaryError ? 'Unavailable' : '—',
      sub: summary ? 'Customer role accounts' : 'Count unavailable',
      tone: 'violet',
      icon: <IconUser size={18} />,
    },
    {
      id: 'agents',
      label: 'Active Agents',
      value: summary ? summary.activeAgents : summaryError ? 'Unavailable' : '—',
      sub: summary ? 'Enabled support agents' : 'Count unavailable',
      tone: 'green',
      icon: <IconShield size={18} />,
    },
    {
      id: 'inactive',
      label: 'Inactive Users',
      value: summary ? summary.inactiveUsers : summaryError ? 'Unavailable' : '—',
      sub: summary ? 'Deactivated accounts' : 'Count unavailable',
      tone: 'amber',
      icon: <IconUser size={18} />,
    },
  ]

  const rows = usersPage.content || []
  const isDetailSelf = detail && detail.userId === currentUser?.userId
  const isDetailAdmin = detail && String(detail.role).toUpperCase() === 'ADMIN'

  return (
    <div className="aum-root" aria-label="User Management">
      {/* Page Header */}
      <header className="aum-header">
        <div className="aum-header-copy">
          <h1 className="aum-title">User Management</h1>
          <p className="aum-subtitle">Manage customers, agents and platform administrators.</p>
        </div>
        <div className="aum-header-actions">
          <Button variant="secondary" size="sm" onClick={handleRefresh} disabled={loading}>
            <IconRefresh size={14} />
            Refresh
          </Button>
          <Button variant="primary" size="sm" onClick={handleExportCsv} loading={exporting}>
            <IconDownload size={14} />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </Button>
        </div>
      </header>

      {actionError && <Alert variant="error">{actionError}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {/* 4 KPI Cards (real DB counts from /api/users/summary) */}
      <section className="aum-kpi-grid" aria-label="User summary metrics">
        {kpiCards.map((card) => (
          <article key={card.id} className={`aum-kpi-card is-${card.tone}`}>
            <div className="aum-kpi-top">
              <span className="aum-kpi-label">{card.label}</span>
              <span className={`aum-kpi-icon is-${card.tone}`} aria-hidden="true">
                {card.icon}
              </span>
            </div>
            <strong className={`aum-kpi-value ${typeof card.value === 'string' && card.value.length > 3 ? 'is-text' : ''}`}>
              {card.value}
            </strong>
            <span className="aum-kpi-sub">{card.sub}</span>
          </article>
        ))}
      </section>

      {/* Main Users Card */}
      <Card>
        {/* Filter Bar */}
        <div className="aum-filter-bar" role="region" aria-label="User filters">
          <SearchInput
            className="aum-search"
            aria-label="Search users"
            placeholder="Search name, email or #ID..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />

          <Select
            size="sm"
            className="aum-filter-select"
            aria-label="Filter by role"
            value={filters.role}
            onChange={(e) => {
              setLoading(true)
              setFilters((prev) => ({ ...prev, role: e.target.value, page: 0 }))
            }}
          >
            <option value="">All roles</option>
            <option value="CUSTOMER">CUSTOMER</option>
            <option value="AGENT">AGENT</option>
            <option value="ADMIN">ADMIN</option>
          </Select>

          <Select
            size="sm"
            className="aum-filter-select"
            aria-label="Filter by account status"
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
            className="aum-filter-select"
            aria-label="Sort users"
            value={filters.sort}
            onChange={(e) => {
              setLoading(true)
              setFilters((prev) => ({ ...prev, sort: e.target.value, page: 0 }))
            }}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                Sort: {opt.label}
              </option>
            ))}
          </Select>

          <Select
            size="sm"
            className="aum-page-size"
            aria-label="Users per page"
            value={filters.size}
            onChange={(e) => {
              setLoading(true)
              setFilters((prev) => ({ ...prev, size: Number(e.target.value), page: 0 }))
            }}
          >
            {PAGE_SIZE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </Select>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={handleClearFilters}>
              Clear filters
            </Button>
          )}
        </div>

        {/* Content States */}
        {loading ? (
          <div className="aum-state-pad">
            <LoadingState label="Loading users..." rows={5} />
          </div>
        ) : loadError ? (
          <div className="aum-state-pad">
            <ErrorState message={loadError} onRetry={handleRefresh} />
          </div>
        ) : rows.length === 0 ? (
          <div className="aum-state-pad">
            <EmptyState
              icon={<IconUsers size={20} />}
              title={hasActiveFilters ? 'No users match your filters' : 'No users found'}
              description={
                hasActiveFilters
                  ? 'Try adjusting search criteria, role, or account status filters.'
                  : 'Registered accounts will appear here once created.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" onClick={handleClearFilters}>
                    Clear filters
                  </Button>
                ) : null
              }
            />
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="aum-table-view">
              <Table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>ID</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Member Since</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => {
                    const isSelf = u.userId === currentUser?.userId
                    const isAdminAccount = String(u.role || '').toUpperCase() === 'ADMIN'
                    const roleLocked = isSelf || isAdminAccount
                    return (
                      <tr key={u.userId}>
                        <td>
                          <button
                            type="button"
                            className="aum-user-link"
                            onClick={() => openUserDetail(u.userId)}
                          >
                            <Avatar name={u.name} size="sm" />
                            <span className="aum-user-name-col">
                              <strong>{u.name}</strong>
                              {isSelf && <span className="aum-you-tag">You</span>}
                            </span>
                          </button>
                        </td>
                        <td className="aum-id-cell">#{u.userId}</td>
                        <td className="aum-email-cell">{u.email}</td>
                        <td className="aum-muted-cell">{u.phone || '—'}</td>
                        <td>
                          <Select
                            size="sm"
                            className="aum-role-select"
                            aria-label={`Role for ${u.email}`}
                            value={String(u.role || '').toUpperCase()}
                            disabled={roleLocked}
                            title={
                              isSelf
                                ? 'Administrators cannot change their own role'
                                : isAdminAccount
                                  ? 'Administrator roles cannot be modified here'
                                  : undefined
                            }
                            onChange={(e) => promptRoleChange(u, e.target.value)}
                          >
                            {isAdminAccount ? (
                              <option value="ADMIN">ADMIN</option>
                            ) : (
                              <>
                                <option value="CUSTOMER">CUSTOMER</option>
                                <option value="AGENT">AGENT</option>
                              </>
                            )}
                          </Select>
                        </td>
                        <td>
                          <Badge tone={u.active ? 'success' : 'neutral'} dot>
                            {u.active ? 'ACTIVE' : 'INACTIVE'}
                          </Badge>
                        </td>
                        <td className="aum-muted-cell">{formatMemberDate(u.createdAt)}</td>
                        <td>
                          <div className="aum-row-actions">
                            <Button
                              variant="soft"
                              size="sm"
                              onClick={() => openUserDetail(u.userId)}
                            >
                              View
                            </Button>
                            <Button
                              variant={u.active ? 'link-danger' : 'link'}
                              disabled={isSelf || (u.active && isAdminAccount)}
                              title={
                                isSelf
                                  ? 'Administrators cannot deactivate their own account'
                                  : isAdminAccount && u.active
                                    ? 'Admin accounts cannot be deactivated'
                                    : undefined
                              }
                              onClick={() => promptStatusChange(u)}
                            >
                              {u.active ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </div>

            {/* Mobile Card List (<= 680px) */}
            <div className="aum-mobile-list" role="list" aria-label="Users list">
              {rows.map((u) => {
                const isSelf = u.userId === currentUser?.userId
                const isAdminAccount = String(u.role || '').toUpperCase() === 'ADMIN'
                return (
                  <article key={u.userId} className="aum-mobile-card" role="listitem">
                    <div className="aum-mobile-top">
                      <button
                        type="button"
                        className="aum-user-link"
                        onClick={() => openUserDetail(u.userId)}
                      >
                        <Avatar name={u.name} size="sm" />
                        <span className="aum-user-name-col">
                          <strong>{u.name}</strong>
                          <span className="aum-muted-cell">#{u.userId} · {u.email}</span>
                        </span>
                      </button>
                      <Badge tone={u.active ? 'success' : 'neutral'} dot>
                        {u.active ? 'ACTIVE' : 'INACTIVE'}
                      </Badge>
                    </div>
                    <div className="aum-mobile-meta">
                      <Badge tone={getRoleTone(u.role)}>{String(u.role || '').toUpperCase()}</Badge>
                      <span>{u.phone || 'No phone'}</span>
                      <span>Joined {formatMemberDate(u.createdAt)}</span>
                    </div>
                    <div className="aum-mobile-actions">
                      <Button variant="soft" size="sm" onClick={() => openUserDetail(u.userId)}>
                        View Details
                      </Button>
                      <Button
                        variant={u.active ? 'danger' : 'secondary'}
                        size="sm"
                        disabled={isSelf || (u.active && isAdminAccount)}
                        onClick={() => promptStatusChange(u)}
                      >
                        {u.active ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </article>
                )
              })}
            </div>

            <PaginationControls
              page={usersPage.page}
              totalPages={usersPage.totalPages}
              totalElements={usersPage.totalElements}
              onPageChange={(nextPage) => {
                setLoading(true)
                setFilters((prev) => ({ ...prev, page: nextPage }))
              }}
            />
          </>
        )}
      </Card>

      {/* User Details Right Side Panel */}
      {selectedUserId && (
        <div
          className="aum-panel-backdrop"
          role="presentation"
          onClick={closeUserDetail}
        >
          <aside
            className="aum-panel"
            role="dialog"
            aria-modal="true"
            aria-label="User details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="aum-drawer-body">
              <div className="aum-drawer-head">
                <h2>User Details</h2>
                <Button variant="ghost" size="sm" onClick={closeUserDetail}>
                  Close
                </Button>
              </div>

              {detailLoading ? (
                <LoadingState label="Loading user details..." rows={4} />
              ) : detailError ? (
                <ErrorState message={detailError} onRetry={() => loadUserDetail(selectedUserId)} />
              ) : !detail ? (
                <EmptyState title="User unavailable" description="Select a user from the table to inspect details." />
              ) : (
                <>
                  <div className="aum-detail-hero">
                    <Avatar name={detail.name} size="md" />
                    <div className="aum-detail-hero-text">
                      <strong>{detail.name}</strong>
                      <span>{detail.email}</span>
                      <div className="aum-detail-badges">
                        <Badge tone={getRoleTone(detail.role)}>{detail.role}</Badge>
                        <Badge tone={detail.active ? 'success' : 'neutral'} dot>
                          {detail.active ? 'ACTIVE' : 'INACTIVE'}
                        </Badge>
                      </div>
                    </div>
                  </div>

                  <dl className="aum-detail-dl">
                    <div>
                      <dt>User ID</dt>
                      <dd>#{detail.userId}</dd>
                    </div>
                    <div>
                      <dt>Email</dt>
                      <dd>{detail.email}</dd>
                    </div>
                    <div>
                      <dt>Phone</dt>
                      <dd>{detail.phone || 'Not provided'}</dd>
                    </div>
                    <div>
                      <dt>Member Since</dt>
                      <dd>{formatMemberDate(detail.createdAt)}</dd>
                    </div>
                    <div>
                      <dt>Account Role</dt>
                      <dd>{detail.role}</dd>
                    </div>
                    <div>
                      <dt>Account Status</dt>
                      <dd>{detail.active ? 'Active' : 'Inactive'}</dd>
                    </div>
                  </dl>

                  <section className="aum-stat-section" aria-label="Submitted ticket statistics">
                    <h3>Submitted Tickets</h3>
                    <div className="aum-mini-stats">
                      <div><strong>{detail.submittedTickets?.total ?? 0}</strong><span>Total</span></div>
                      <div><strong>{detail.submittedTickets?.open ?? 0}</strong><span>Open</span></div>
                      <div><strong>{detail.submittedTickets?.inProgress ?? 0}</strong><span>In Progress</span></div>
                      <div><strong>{detail.submittedTickets?.resolved ?? 0}</strong><span>Resolved</span></div>
                      <div><strong>{detail.submittedTickets?.closed ?? 0}</strong><span>Closed</span></div>
                    </div>
                  </section>

                  {(String(detail.role).toUpperCase() !== 'CUSTOMER' || (detail.assignedTickets?.total ?? 0) > 0) && (
                    <section className="aum-stat-section" aria-label="Assigned ticket statistics">
                      <h3>Assigned Tickets</h3>
                      <div className="aum-mini-stats">
                        <div><strong>{detail.assignedTickets?.total ?? 0}</strong><span>Total</span></div>
                        <div><strong>{detail.assignedTickets?.open ?? 0}</strong><span>Open</span></div>
                        <div><strong>{detail.assignedTickets?.inProgress ?? 0}</strong><span>In Progress</span></div>
                        <div><strong>{detail.assignedTickets?.resolved ?? 0}</strong><span>Resolved</span></div>
                        <div><strong>{detail.assignedTickets?.closed ?? 0}</strong><span>Closed</span></div>
                      </div>
                    </section>
                  )}

                  <section className="aum-detail-actions" aria-label="Account actions">
                    <h3>Account Actions</h3>
                    <p className="ui-field-helper">
                      {isDetailSelf
                        ? 'You cannot deactivate or change the role of your own administrator account.'
                        : isDetailAdmin
                          ? 'Administrator accounts cannot be deactivated or modified through user management.'
                          : 'Changes take effect immediately and deactivate active JWT sessions when disabled.'}
                    </p>
                    {!isDetailSelf && !isDetailAdmin && (
                      <div className="aum-drawer-btns">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            promptRoleChange(
                              detail,
                              String(detail.role).toUpperCase() === 'AGENT' ? 'CUSTOMER' : 'AGENT'
                            )
                          }
                        >
                          {String(detail.role).toUpperCase() === 'AGENT'
                            ? 'Switch Role to CUSTOMER'
                            : 'Promote Role to AGENT'}
                        </Button>
                        <Button
                          variant={detail.active ? 'danger' : 'primary'}
                          size="sm"
                          onClick={() => promptStatusChange(detail)}
                        >
                          {detail.active ? 'Deactivate Account' : 'Activate Account'}
                        </Button>
                      </div>
                    )}
                    <p className="aum-privacy-note">
                      Only permitted profile fields and aggregate ticket counts are shown. Password
                      hashes, reset tokens, and session tokens are never exposed.
                    </p>
                  </section>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={Boolean(confirmState?.danger)}
        busy={busy}
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  )
}
