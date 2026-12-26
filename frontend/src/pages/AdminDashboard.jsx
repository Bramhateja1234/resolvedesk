import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api, getApiError } from '../api/client'
import { AdminAnalyticsPage } from '../components/admin/AdminAnalyticsPage'
import { AdminAssignmentsPage } from '../components/admin/AdminAssignmentsPage'
import { AdminAuditLogsPage } from '../components/admin/AdminAuditLogsPage'
import { AdminCategoriesPage } from '../components/admin/AdminCategoriesPage'
import { AdminKnowledgeBasePage } from '../components/admin/AdminKnowledgeBasePage'
import { AdminNotificationsPage } from '../components/admin/AdminNotificationsPage'
import { AdminOverviewSection } from '../components/admin/AdminOverviewSection'
import { AdminPortalShell } from '../components/admin/AdminPortalShell'
import { AdminProfilePage } from '../components/admin/AdminProfilePage'
import { AdminReportsPage } from '../components/admin/AdminReportsPage'
import { AdminSettingsPage } from '../components/admin/AdminSettingsPage'
import { AdminSystemHealthPage } from '../components/admin/AdminSystemHealthPage'
import { AdminTicketsPage } from '../components/admin/AdminTicketsPage'
import { AdminUsersPage } from '../components/admin/AdminUsersPage'
import { AiAssistantPanel } from '../components/AiAssistantPanel'
import { AiInsightsPanel } from '../components/AiInsightsPanel'
import { PortalWelcomeBanner } from '../components/PortalWelcomeBanner'
import { useSystemHealthProbe } from '../utils/useSystemHealthProbe'
import { TicketDetailModal } from '../components/TicketDetailModal'
import { TicketKanbanBoard } from '../components/TicketKanbanBoard'
import { Button } from '../components/ui/Button'
import {
  Alert,
  EmptyState,
  ErrorState,
  LoadingState,
  PriorityBadge,
  SentimentBadge,
  StatusBadge,
} from '../components/ui/Feedback'
import { FormField, Input, SearchInput, Select, Textarea } from '../components/ui/FormControls'
import { IconColumns, IconList, IconPlus } from '../components/ui/Icons'
import { FilterBar, PaginationControls, Table } from '../components/ui/Navigation'
import { ConfirmDialog, Modal } from '../components/ui/Overlay'
import { Card, CardHeader } from '../components/ui/Surface'
import { useToast } from '../components/ui/useToast'
import { useAuth } from '../context/useAuth'
import {
  buildTicketNotifications,
  getReadNotificationIds,
  saveReadNotificationIds,
} from '../utils/notifications'
import '../styles/admin-dashboard.css'

function resolveInitialAdminTab(pathname) {
  const path = String(pathname || '').toLowerCase()
  if (path.endsWith('/system-health') || path.endsWith('/health')) return 'health'
  if (path.endsWith('/profile')) return 'profile'
  if (path.endsWith('/settings')) return 'settings'
  return 'dashboard'
}

export function AdminDashboard() {
  const { user: currentUser } = useAuth()
  const location = useLocation()
  const userId = currentUser?.userId
  const { showToast } = useToast()
  const { health, runProbe } = useSystemHealthProbe()

  const [activeTab, setActiveTab] = useState(() => resolveInitialAdminTab(location.pathname))
  const [adminDensity, setAdminDensity] = useState('LIGHT')
  const [viewMode, setViewMode] = useState('table')
  const [ticketsTabUnassigned, setTicketsTabUnassigned] = useState(false)
  const [ticketsRefreshVersion, setTicketsRefreshVersion] = useState(0)

  const [stats, setStats] = useState(null)
  const [overview, setOverview] = useState(null)
  const [overviewDays, setOverviewDays] = useState(30)
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState('')
  const [ticketsPage, setTicketsPage] = useState({
    content: [],
    page: 0,
    totalPages: 0,
    totalElements: 0,
  })
  const [usersPage, setUsersPage] = useState({
    content: [],
    page: 0,
    totalPages: 0,
    totalElements: 0,
  })
  const [agents, setAgents] = useState([])
  const [categories, setCategories] = useState([])

  const [ticketFilters, setTicketFilters] = useState({
    search: '',
    status: '',
    priority: '',
    categoryId: '',
    assignedAgentId: '',
    unassignedOnly: false,
    fromDate: '',
    toDate: '',
    page: 0,
  })

  const [userFilters] = useState({
    search: '',
    role: '',
    active: '',
    page: 0,
  })

  const [selectedTicketId, setSelectedTicketId] = useState(null)
  const [confirmState, setConfirmState] = useState(null)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    customerId: '',
    categoryId: '',
    priority: 'MEDIUM',
    subject: '',
    description: '',
  })
  const [creatingTicket, setCreatingTicket] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [readState, setReadState] = useState(() => ({
    userId,
    ids: getReadNotificationIds(userId),
  }))

  const readNotificationIds = useMemo(
    () => (readState.userId === userId ? readState.ids : getReadNotificationIds(userId)),
    [readState, userId]
  )

  const fetchAll = useCallback(async (tFilters, uFilters) => {
    const tParams = {
      page: tFilters.page,
      size: 10,
      sortBy: 'createdAt',
      sortDir: 'desc',
    }
    if (tFilters.search.trim()) tParams.search = tFilters.search.trim()
    if (tFilters.status) tParams.status = tFilters.status
    if (tFilters.priority) tParams.priority = tFilters.priority
    if (tFilters.categoryId) tParams.categoryId = Number(tFilters.categoryId)
    if (tFilters.unassignedOnly) {
      tParams.unassignedOnly = true
    } else if (tFilters.assignedAgentId) {
      tParams.assignedAgentId = Number(tFilters.assignedAgentId)
    }
    if (tFilters.fromDate) tParams.fromDate = tFilters.fromDate
    if (tFilters.toDate) tParams.toDate = tFilters.toDate

    const uParams = { page: uFilters.page, size: 10 }
    if (uFilters.search.trim()) uParams.search = uFilters.search.trim()
    if (uFilters.role) uParams.role = uFilters.role
    if (uFilters.active !== '') uParams.active = uFilters.active === 'true'

    const [statsRes, ticketsRes, usersRes, agentsRes, categoriesRes] =
      await Promise.all([
        api.get('/dashboard/statistics'),
        api.get('/tickets/paged', { params: tParams }),
        api.get('/users/paged', { params: uParams }),
        api.get('/users/agents'),
        api.get('/categories'),
      ])
    setStats(statsRes.data)
    setTicketsPage(ticketsRes.data)
    setUsersPage(usersRes.data)
    setAgents(Array.isArray(agentsRes.data) ? agentsRes.data : [])
    setCategories(Array.isArray(categoriesRes.data) ? categoriesRes.data : [])
  }, [])

  useEffect(() => {
    let cancelled = false
    async function init() {
      try {
        const tParams = {
          page: ticketFilters.page,
          size: 10,
          sortBy: 'createdAt',
          sortDir: 'desc',
        }
        if (ticketFilters.search.trim()) tParams.search = ticketFilters.search.trim()
        if (ticketFilters.status) tParams.status = ticketFilters.status
        if (ticketFilters.priority) tParams.priority = ticketFilters.priority
        if (ticketFilters.categoryId) tParams.categoryId = Number(ticketFilters.categoryId)
        if (ticketFilters.unassignedOnly) {
          tParams.unassignedOnly = true
        } else if (ticketFilters.assignedAgentId) {
          tParams.assignedAgentId = Number(ticketFilters.assignedAgentId)
        }
        if (ticketFilters.fromDate) tParams.fromDate = ticketFilters.fromDate
        if (ticketFilters.toDate) tParams.toDate = ticketFilters.toDate

        const uParams = { page: userFilters.page, size: 10 }
        if (userFilters.search.trim()) uParams.search = userFilters.search.trim()
        if (userFilters.role) uParams.role = userFilters.role
        if (userFilters.active !== '') uParams.active = userFilters.active === 'true'

        const [
          statsRes,
          ticketsRes,
          usersRes,
          agentsRes,
          categoriesRes,
        ] = await Promise.all([
          api.get('/dashboard/statistics'),
          api.get('/tickets/paged', { params: tParams }),
          api.get('/users/paged', { params: uParams }),
          api.get('/users/agents'),
          api.get('/categories'),
        ])
        if (!cancelled) {
          setStats(statsRes.data)
          setTicketsPage(ticketsRes.data)
          setUsersPage(usersRes.data)
          setAgents(Array.isArray(agentsRes.data) ? agentsRes.data : [])
          setCategories(Array.isArray(categoriesRes.data) ? categoriesRes.data : [])
          setLoadError('')
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(getApiError(err, 'Unable to load admin operations data'))
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }
    init()
    return () => {
      cancelled = true
    }
  }, [ticketFilters, userFilters])

  const notifications = useMemo(
    () => buildTicketNotifications(ticketsPage.content || [], 'ADMIN'),
    [ticketsPage.content]
  )

  const fetchOverview = useCallback(async (daysVal) => {
    setOverviewLoading(true)
    setOverviewError('')
    try {
      const { data } = await api.get('/dashboard/admin-overview', { params: { days: daysVal } })
      setOverview(data && !Array.isArray(data) ? data : null)
    } catch (err) {
      setOverviewError(getApiError(err, 'Unable to load admin overview analytics'))
    } finally {
      setOverviewLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    async function initOverview() {
      setOverviewLoading(true)
      setOverviewError('')
      try {
        const { data } = await api.get('/dashboard/admin-overview', { params: { days: overviewDays } })
        if (!cancelled) {
          setOverview(data && !Array.isArray(data) ? data : null)
        }
      } catch (err) {
        if (!cancelled) {
          setOverviewError(getApiError(err, 'Unable to load admin overview analytics'))
        }
      } finally {
        if (!cancelled) {
          setOverviewLoading(false)
        }
      }
    }
    initOverview()
    return () => {
      cancelled = true
    }
  }, [overviewDays])

  const customerAccounts = useMemo(
    () => (usersPage.content || []).filter((u) => String(u.role).toUpperCase() === 'CUSTOMER'),
    [usersPage.content]
  )

  function handleSelectNotification(item) {
    if (item?.id && !readNotificationIds.includes(item.id)) {
      const next = [...readNotificationIds, item.id]
      setReadState({ userId, ids: next })
      saveReadNotificationIds(userId, next)
    }
    if (item?.ticketId) {
      setSelectedTicketId(item.ticketId)
    }
  }

  function handleMarkAllRead() {
    const allIds = notifications.map((item) => item.id)
    setReadState({ userId, ids: allIds })
    saveReadNotificationIds(userId, allIds)
  }

  async function refresh() {
    setError('')
    setLoadError('')
    try {
      await Promise.all([
        fetchAll(ticketFilters, userFilters),
        fetchOverview(overviewDays),
      ])
      setTicketsRefreshVersion((v) => v + 1)
    } catch (err) {
      setLoadError(getApiError(err, 'Unable to refresh admin data'))
    }
  }

  function updateTicketFilter(patch) {
    setLoading(true)
    setTicketFilters((prev) => ({ ...prev, ...patch, page: 0 }))
  }

  async function assignTicketInline(ticketId, agentId) {
    if (!agentId) return
    setError('')
    setNotice('')
    try {
      await api.post('/assignments', {
        ticketId: Number(ticketId),
        agentId: Number(agentId),
      })
      setNotice(`Ticket #${ticketId} assigned.`)
      showToast(`Ticket #${ticketId} assigned.`)
      await fetchAll(ticketFilters, userFilters)
    } catch (err) {
      setError(getApiError(err, 'Unable to assign ticket'))
    }
  }

  async function handleAdminCreateTicket(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setCreatingTicket(true)
    try {
      const payload = {
        subject: createForm.subject,
        description: createForm.description,
        priority: createForm.priority,
        categoryId: Number(createForm.categoryId),
      }
      if (createForm.customerId) {
        payload.customerId = Number(createForm.customerId)
      }
      await api.post('/tickets', payload)
      setCreateModalOpen(false)
      setCreateForm({
        customerId: '',
        categoryId: '',
        priority: 'MEDIUM',
        subject: '',
        description: '',
      })
      setNotice('Ticket created successfully.')
      showToast('Support ticket created.')
      await fetchAll(ticketFilters, userFilters)
    } catch (err) {
      setError(getApiError(err, 'Unable to create ticket'))
    } finally {
      setCreatingTicket(false)
    }
  }

  async function executeConfirmedAction() {
    if (!confirmState) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await confirmState.run()
      setConfirmState(null)
      await fetchAll(ticketFilters, userFilters)
    } catch (err) {
      setError(getApiError(err, 'Operation failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AdminPortalShell
      activeTab={activeTab}
      density={adminDensity}
      onTabChange={(nextTab) => {
        if (nextTab !== 'tickets') setTicketsTabUnassigned(false)
        setActiveTab(nextTab)
      }}
      searchValue={ticketFilters.search}
      onSearchChange={(val) => {
        updateTicketFilter({ search: val })
      }}
      tickets={ticketsPage.content}
      users={usersPage.content}
      ticketCount={stats?.totalTickets ?? 0}
      userCount={stats?.totalUsers ?? 0}
      notifications={notifications}
      readNotificationIds={readNotificationIds}
      onMarkAllNotificationsRead={handleMarkAllRead}
      onSelectNotification={handleSelectNotification}
      onViewAllNotifications={() => setActiveTab('notifications')}
      onOpenTicket={(id) => setSelectedTicketId(id)}
    >
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {activeTab === 'dashboard' && (
        <PortalWelcomeBanner role="admin" name={currentUser?.name} />
      )}

      {activeTab === 'dashboard' && (
        <AdminOverviewSection
          overview={overview}
          overviewLoading={overviewLoading}
          overviewError={overviewError}
          days={overviewDays}
          onDaysChange={(nextDays) => setOverviewDays(nextDays)}
          onRetry={() => fetchOverview(overviewDays)}
          health={health}
          onOpenHealthTab={() => setActiveTab('health')}
          onOpenAnalyticsTab={() => setActiveTab('analytics')}
          onSelectTicket={(id) => setSelectedTicketId(id)}
        />
      )}

      {activeTab === 'profile' ? (
        <AdminProfilePage onNavigateTab={(nextTab) => setActiveTab(nextTab)} />
      ) : activeTab === 'settings' ? (
        <AdminSettingsPage
          onNavigateTab={(nextTab) => setActiveTab(nextTab)}
          onThemeChange={(theme) => setAdminDensity(theme || 'LIGHT')}
        />
      ) : activeTab === 'ai' ? (
        <AiAssistantPanel />
      ) : activeTab === 'kb' ? (
        <AdminKnowledgeBasePage categories={categories} />
      ) : activeTab === 'insights' ? (
        <AiInsightsPanel isAdmin />
      ) : activeTab === 'reports' ? (
        <AdminReportsPage />
      ) : activeTab === 'health' ? (
        <AdminSystemHealthPage onProbeParent={runProbe} />
      ) : activeTab === 'notifications' ? (
        <AdminNotificationsPage onSelectTicket={(id) => setSelectedTicketId(id)} />
      ) : activeTab === 'assignments' ? (
        <AdminAssignmentsPage
          categories={categories}
          onSelectTicket={(id) => setSelectedTicketId(id)}
          onAssignmentsChanged={refresh}
        />
      ) : activeTab === 'audit' ? (
        <AdminAuditLogsPage />
      ) : activeTab === 'categories' ? (
        <AdminCategoriesPage onCategoriesChanged={refresh} />
      ) : activeTab === 'users' ? (
        <AdminUsersPage currentUser={currentUser} onUsersChanged={refresh} />
      ) : activeTab === 'analytics' ? (
        <AdminAnalyticsPage />
      ) : activeTab === 'tickets' ? (
        <AdminTicketsPage
          key={`${ticketsTabUnassigned ? 'unassigned' : 'all'}-${ticketFilters.search ? 's' : 'n'}`}
          agents={agents}
          categories={categories}
          initialSearch={ticketFilters.search}
          initialUnassignedOnly={ticketsTabUnassigned}
          refreshVersion={ticketsRefreshVersion}
          onSelectTicket={(id) => setSelectedTicketId(id)}
          onCreateTicket={() => setCreateModalOpen(true)}
          onTicketsChanged={refresh}
        />
      ) : (
        <Card>
          <CardHeader
            title="All Support Tickets"
            subtitle={`${ticketsPage.totalElements} tickets across all customers and agents`}
            actions={
              <>
                <Button variant="primary" size="sm" onClick={() => setCreateModalOpen(true)}>
                  <IconPlus size={14} />
                  Create Ticket
                </Button>
                <div className="view-switcher" role="group" aria-label="View mode">
                  <button
                    type="button"
                    className={viewMode === 'table' ? 'active' : ''}
                    aria-pressed={viewMode === 'table'}
                    onClick={() => setViewMode('table')}
                  >
                    <IconList size={14} />
                    Table
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'kanban' ? 'active' : ''}
                    aria-pressed={viewMode === 'kanban'}
                    onClick={() => setViewMode('kanban')}
                  >
                    <IconColumns size={14} />
                    Kanban
                  </button>
                </div>
              </>
            }
          />

          <FilterBar>
            <SearchInput
              className="ui-filter-search"
              placeholder="Search subject or description..."
              value={ticketFilters.search}
              onChange={(e) => updateTicketFilter({ search: e.target.value })}
            />
            <Select
              size="sm"
              className="ui-filter-select"
              aria-label="Filter by status"
              value={ticketFilters.status}
              onChange={(e) => updateTicketFilter({ status: e.target.value })}
            >
              <option value="">All statuses</option>
              <option value="OPEN">OPEN</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="CLOSED">CLOSED</option>
            </Select>
            <Select
              size="sm"
              className="ui-filter-select"
              aria-label="Filter by priority"
              value={ticketFilters.priority}
              onChange={(e) => updateTicketFilter({ priority: e.target.value })}
            >
              <option value="">All priorities</option>
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="URGENT">URGENT</option>
            </Select>
            <Select
              size="sm"
              className="ui-filter-select"
              aria-label="Filter by category"
              value={ticketFilters.categoryId}
              onChange={(e) => updateTicketFilter({ categoryId: e.target.value })}
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.categoryId} value={cat.categoryId}>
                  {cat.categoryName}
                </option>
              ))}
            </Select>
            <Select
              size="sm"
              className="ui-filter-select"
              aria-label="Filter by assigned agent"
              value={
                ticketFilters.unassignedOnly ? 'UNASSIGNED' : ticketFilters.assignedAgentId
              }
              onChange={(e) => {
                const val = e.target.value
                if (val === 'UNASSIGNED') {
                  updateTicketFilter({ unassignedOnly: true, assignedAgentId: '' })
                } else {
                  updateTicketFilter({ unassignedOnly: false, assignedAgentId: val })
                }
              }}
            >
              <option value="">All agents</option>
              <option value="UNASSIGNED">Unassigned only</option>
              {agents.map((a) => (
                <option key={a.userId} value={a.userId}>
                  {a.name}
                </option>
              ))}
            </Select>
            <Input
              size="sm"
              type="date"
              className="ui-filter-date"
              aria-label="From date"
              value={ticketFilters.fromDate}
              onChange={(e) => updateTicketFilter({ fromDate: e.target.value })}
            />
            <Input
              size="sm"
              type="date"
              className="ui-filter-date"
              aria-label="To date"
              value={ticketFilters.toDate}
              onChange={(e) => updateTicketFilter({ toDate: e.target.value })}
            />
          </FilterBar>

          {loading ? (
            <LoadingState label="Loading tickets..." rows={5} />
          ) : loadError && ticketsPage.content.length === 0 ? (
            <ErrorState message={loadError} onRetry={refresh} />
          ) : ticketsPage.content.length === 0 ? (
            <EmptyState
              title="No tickets match the selected filters"
              description="Try clearing or broadening your search filters."
            />
          ) : viewMode === 'kanban' ? (
            <TicketKanbanBoard
              tickets={ticketsPage.content}
              showSentiment
              onSelectTicket={(id) => setSelectedTicketId(id)}
            />
          ) : (
            <>
              <Table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Subject</th>
                    <th>Customer</th>
                    <th>Sentiment</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Assigned Agent</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {ticketsPage.content.map((ticket) => (
                    <tr key={ticket.ticketId}>
                      <td>#{ticket.ticketId}</td>
                      <td>
                        <strong style={{ display: 'block', color: 'var(--color-navy)' }}>
                          {ticket.subject}
                        </strong>
                        <span className="ui-field-helper">{ticket.categoryName || 'General'}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{ticket.customerName}</div>
                        <span className="ui-field-helper">{ticket.customerEmail}</span>
                      </td>
                      <td>
                        <SentimentBadge sentiment={ticket.sentiment} />
                      </td>
                      <td>
                        <PriorityBadge priority={ticket.priority} />
                      </td>
                      <td>
                        <StatusBadge status={ticket.status} />
                      </td>
                      <td>
                        <Select
                          size="sm"
                          aria-label={`Assign agent for ticket ${ticket.ticketId}`}
                          value={ticket.assignedAgentId || ''}
                          onChange={(e) => assignTicketInline(ticket.ticketId, e.target.value)}
                        >
                          <option value="">Unassigned</option>
                          {agents.map((agent) => (
                            <option key={agent.userId} value={agent.userId}>
                              {agent.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td>
                        <div className="action-row" style={{ marginTop: 0 }}>
                          <Button
                            variant="soft"
                            size="sm"
                            onClick={() => setSelectedTicketId(ticket.ticketId)}
                          >
                            Inspect
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <PaginationControls
                page={ticketsPage.page}
                totalPages={ticketsPage.totalPages}
                totalElements={ticketsPage.totalElements}
                onPageChange={(nextPage) => {
                  setLoading(true)
                  setTicketFilters((prev) => ({ ...prev, page: nextPage }))
                }}
              />
            </>
          )}
        </Card>
      )}

      {selectedTicketId && (
        <TicketDetailModal
          key={selectedTicketId}
          ticketId={selectedTicketId}
          agents={agents}
          categories={categories}
          onClose={() => setSelectedTicketId(null)}
          onUpdated={refresh}
        />
      )}

      <Modal
        open={createModalOpen}
        size="md"
        title="Create Support Ticket"
        subtitle="Administrative ticket creation (optionally on behalf of a customer)"
        titleId="admin-create-ticket-title"
        onClose={() => setCreateModalOpen(false)}
      >
        <form className="ticket-form" onSubmit={handleAdminCreateTicket}>
          <FormField label="Customer (optional)" htmlFor="admin-create-customer">
            <Select
              id="admin-create-customer"
              value={createForm.customerId}
              onChange={(e) => setCreateForm({ ...createForm, customerId: e.target.value })}
            >
              <option value="">Self (Admin account)</option>
              {customerAccounts.map((cust) => (
                <option key={cust.userId} value={cust.userId}>
                  {cust.name} ({cust.email})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Category" htmlFor="admin-create-category" required>
            <Select
              id="admin-create-category"
              required
              value={createForm.categoryId}
              onChange={(e) => setCreateForm({ ...createForm, categoryId: e.target.value })}
            >
              <option value="">Select category</option>
              {categories.map((cat) => (
                <option key={cat.categoryId} value={cat.categoryId}>
                  {cat.categoryName}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Priority" htmlFor="admin-create-priority">
            <Select
              id="admin-create-priority"
              value={createForm.priority}
              onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="URGENT">URGENT</option>
            </Select>
          </FormField>

          <FormField label="Subject" htmlFor="admin-create-subject" required className="ticket-form-full">
            <Input
              id="admin-create-subject"
              required
              placeholder="Ticket subject"
              value={createForm.subject}
              onChange={(e) => setCreateForm({ ...createForm, subject: e.target.value })}
            />
          </FormField>

          <FormField
            label="Description"
            htmlFor="admin-create-desc"
            required
            className="ticket-form-full"
          >
            <Textarea
              id="admin-create-desc"
              required
              rows={4}
              placeholder="Describe the support issue"
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
            />
          </FormField>

          <div className="ticket-form-actions">
            <Button variant="secondary" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={creatingTicket}>
              {creatingTicket ? 'Creating...' : 'Create Ticket'}
            </Button>
          </div>
        </form>
      </Modal>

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
    </AdminPortalShell>
  )
}
