import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, getApiError } from '../api/client'
import { CustomerAiAssistantPage } from '../components/customer/CustomerAiAssistantPage'
import { CustomerContactSupportPage } from '../components/customer/CustomerContactSupportPage'
import { CustomerCreateTicketPage } from '../components/customer/CustomerCreateTicketPage'
import { CustomerKbArticlePage } from '../components/customer/CustomerKbArticlePage'
import { CustomerKnowledgeBasePage } from '../components/customer/CustomerKnowledgeBasePage'
import { CustomerMyTicketsPage } from '../components/customer/CustomerMyTicketsPage'
import { CustomerNotificationsPage } from '../components/customer/CustomerNotificationsPage'
import { CustomerOverviewPage } from '../components/customer/CustomerOverviewPage'
import { CustomerPortalShell } from '../components/customer/CustomerPortalShell'
import { CustomerProfilePage } from '../components/customer/CustomerProfilePage'
import { CustomerSettingsPage } from '../components/customer/CustomerSettingsPage'
import { CustomerTicketDetailsPage } from '../components/customer/CustomerTicketDetailsPage'
import { Button } from '../components/ui/Button'
import { Alert, EmptyState } from '../components/ui/Feedback'
import { useAuth } from '../context/useAuth'

function mapNotificationTone(eventType) {
  switch (String(eventType || '').toUpperCase()) {
    case 'TICKET_RESOLVED':
    case 'FEEDBACK_SUBMITTED':
      return 'success'
    case 'STATUS_CHANGED':
    case 'TICKET_REOPENED':
      return 'warning'
    case 'TICKET_ASSIGNED':
      return 'info'
    case 'TICKET_CLOSED':
      return 'neutral'
    default:
      return 'brand'
  }
}

function toBellNotificationItem(item) {
  return {
    id: item.notificationId,
    notificationId: item.notificationId,
    ticketId: item.ticketId,
    eventType: item.eventType,
    tone: mapNotificationTone(item.eventType),
    title: item.title,
    description: item.message,
    timestamp: item.createdAt,
    read: Boolean(item.read),
  }
}

const TAB_TO_PATH = {
  overview: '/customer',
  tickets: '/customer/tickets',
  create: '/customer/create',
  kb: '/customer/kb',
  notifications: '/customer/notifications',
  ai: '/customer/ai-assistant',
  profile: '/customer/profile',
  settings: '/customer/settings',
  contact: '/customer/contact-support',
}

const PATH_TO_TAB = Object.fromEntries(
  Object.entries(TAB_TO_PATH).map(([tab, path]) => [path, tab])
)

function parseCustomerRoute(pathname) {
  if (!pathname.startsWith('/customer')) {
    return {
      isUrlRouted: false,
      tab: null,
      routeTicketId: null,
      invalidTicketRoute: false,
      routeArticleId: null,
      invalidArticleRoute: false,
      unknownRoute: false,
    }
  }
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (normalized.startsWith('/customer/tickets/')) {
    const suffix = normalized.slice('/customer/tickets/'.length)
    if (/^\d+$/.test(suffix)) {
      return {
        isUrlRouted: true,
        tab: 'tickets',
        routeTicketId: Number(suffix),
        invalidTicketRoute: false,
        routeArticleId: null,
        invalidArticleRoute: false,
        unknownRoute: false,
      }
    }
    return {
      isUrlRouted: true,
      tab: 'tickets',
      routeTicketId: null,
      invalidTicketRoute: true,
      routeArticleId: null,
      invalidArticleRoute: false,
      unknownRoute: false,
    }
  }
  if (normalized.startsWith('/customer/kb/')) {
    const suffix = normalized.slice('/customer/kb/'.length)
    if (/^\d+$/.test(suffix)) {
      return {
        isUrlRouted: true,
        tab: 'kb',
        routeTicketId: null,
        invalidTicketRoute: false,
        routeArticleId: Number(suffix),
        invalidArticleRoute: false,
        unknownRoute: false,
      }
    }
    return {
      isUrlRouted: true,
      tab: 'kb',
      routeTicketId: null,
      invalidTicketRoute: false,
      routeArticleId: null,
      invalidArticleRoute: true,
      unknownRoute: false,
    }
  }
  const matchedTab = PATH_TO_TAB[normalized] || (normalized === '/customer/ai' ? 'ai' : null)
  return {
    isUrlRouted: true,
    tab: matchedTab || 'not-found',
    routeTicketId: null,
    invalidTicketRoute: false,
    routeArticleId: null,
    invalidArticleRoute: false,
    unknownRoute: !matchedTab,
  }
}

function toIsoDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function resolveDateBounds(activeFilters) {
  const range = activeFilters.dateRange || 'ALL'
  if (range === 'CUSTOM') {
    return {
      fromDate: activeFilters.fromDate || undefined,
      toDate: activeFilters.toDate || undefined,
    }
  }
  const daysMap = { '7D': 7, '30D': 30, '90D': 90 }
  const spanDays = daysMap[range]
  if (!spanDays) return { fromDate: undefined, toDate: undefined }

  const end = new Date()
  const start = new Date(end)
  start.setDate(end.getDate() - (spanDays - 1))
  return {
    fromDate: toIsoDate(start),
    toDate: toIsoDate(end),
  }
}

function matchesCustomerFilters(ticket, activeFilters, bounds) {
  if (!ticket) return false
  if (
    activeFilters.status &&
    String(ticket.status || '').toUpperCase() !== activeFilters.status.toUpperCase()
  ) {
    return false
  }
  if (
    activeFilters.priority &&
    String(ticket.priority || '').toUpperCase() !== activeFilters.priority.toUpperCase()
  ) {
    return false
  }
  if (
    activeFilters.categoryId &&
    Number(ticket.categoryId) !== Number(activeFilters.categoryId)
  ) {
    return false
  }
  if (bounds.fromDate || bounds.toDate) {
    const createdDay = ticket.createdAt ? String(ticket.createdAt).slice(0, 10) : ''
    if (!createdDay) return false
    if (bounds.fromDate && createdDay < bounds.fromDate) return false
    if (bounds.toDate && createdDay > bounds.toDate) return false
  }
  return true
}

const DEFAULT_FILTERS = {
  search: '',
  status: '',
  priority: '',
  categoryId: '',
  dateRange: 'ALL',
  fromDate: '',
  toDate: '',
  sortBy: 'createdAt',
  sortDir: 'desc',
  page: 0,
  size: 10,
}

export function CustomerDashboard() {
  const { user } = useAuth()
  const userId = user?.userId
  const location = useLocation()
  const navigate = useNavigate()

  const routeInfo = useMemo(() => parseCustomerRoute(location.pathname), [location.pathname])
  const [localTab, setLocalTab] = useState('overview')
  const activeTab = routeInfo.isUrlRouted ? routeInfo.tab : localTab

  const [stats, setStats] = useState(null)
  const [ticketsPage, setTicketsPage] = useState({
    content: [],
    page: 0,
    size: 10,
    totalPages: 0,
    totalElements: 0,
  })
  const [overviewTickets, setOverviewTickets] = useState([])
  const [allCustomerTickets, setAllCustomerTickets] = useState([])
  const [publicCommentsByTicket, setPublicCommentsByTicket] = useState({})
  const [categories, setCategories] = useState([])
  const [categoriesLoading, setCategoriesLoading] = useState(true)
  const [categoriesError, setCategoriesError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [filters, setFilters] = useState(DEFAULT_FILTERS)

  const [kbFilters, setKbFilters] = useState({ query: '', categoryId: '', page: 0 })
  const [kbPage, setKbPage] = useState({
    content: [],
    page: 0,
    size: 8,
    totalPages: 0,
    totalElements: 0,
  })
  const [kbLoading, setKbLoading] = useState(
    () =>
      routeInfo.tab === 'kb' &&
      !routeInfo.routeArticleId &&
      !routeInfo.invalidArticleRoute
  )
  const [kbError, setKbError] = useState('')
  const [selectedArticleId, setSelectedArticleId] = useState(null)
  const [activeArticleTitle, setActiveArticleTitle] = useState('')

  const [selectedTicketId, setSelectedTicketId] = useState(null)

  const [notifSummary, setNotifSummary] = useState(null)
  const [bellRawNotifications, setBellRawNotifications] = useState([])
  const [notifFilters, setNotifFilters] = useState({ read: 'ALL', eventType: '', page: 0 })
  const [notifPage, setNotifPage] = useState({
    content: [],
    page: 0,
    size: 15,
    totalPages: 0,
    totalElements: 0,
  })
  const [notifLoading, setNotifLoading] = useState(() => routeInfo.tab === 'notifications')
  const [notifError, setNotifError] = useState('')
  const [notifRefreshTick, setNotifRefreshTick] = useState(0)
  const [notifActionBusyId, setNotifActionBusyId] = useState(null)
  const [notifMarkingAll, setNotifMarkingAll] = useState(false)
  const [notifClearingAll, setNotifClearingAll] = useState(false)

  const fetchCategories = useCallback(async () => {
    if (!userId) return
    setCategoriesLoading(true)
    setCategoriesError('')
    try {
      const { data } = await api.get('/categories')
      setCategories(Array.isArray(data) ? data : [])
    } catch (err) {
      setCategoriesError(getApiError(err, 'Unable to load support categories'))
    } finally {
      setCategoriesLoading(false)
    }
  }, [userId])

  const loadTicketWorkspace = useCallback(
    async (activeFilters) => {
      const trimmedSearch = activeFilters.search.trim()
      const idMatch = trimmedSearch.match(/^#?(\d+)$/)
      const bounds = resolveDateBounds(activeFilters)

      const params = {
        page: activeFilters.page,
        size: activeFilters.size || 10,
        sortBy: activeFilters.sortBy,
        sortDir: activeFilters.sortDir,
      }
      if (trimmedSearch) params.search = idMatch ? idMatch[1] : trimmedSearch
      if (activeFilters.status) params.status = activeFilters.status
      if (activeFilters.priority) params.priority = activeFilters.priority
      if (activeFilters.categoryId) params.categoryId = Number(activeFilters.categoryId)
      if (bounds.fromDate) params.fromDate = bounds.fromDate
      if (bounds.toDate) params.toDate = bounds.toDate

      const [statsRes, pagedRes, allTicketsRes] = await Promise.all([
        api.get('/dashboard/statistics'),
        api.get('/tickets/my/paged', { params }),
        Promise.resolve(api.get('/tickets/my')).catch(() => ({ data: [] })),
      ])

      let nextPaged = pagedRes.data || { content: [], page: 0, totalPages: 0, totalElements: 0 }
      if (idMatch && activeFilters.page === 0) {
        const lookupId = Number(idMatch[1])
        const alreadyIncluded = (nextPaged.content || []).some(
          (item) => Number(item.ticketId) === lookupId
        )
        if (!alreadyIncluded) {
          const idRes = await Promise.resolve(api.get(`/tickets/${lookupId}`)).catch(() => null)
          if (idRes?.data && matchesCustomerFilters(idRes.data, activeFilters, bounds)) {
            const combined = [idRes.data, ...(nextPaged.content || [])]
            nextPaged = {
              ...nextPaged,
              content: combined.slice(0, activeFilters.size || 10),
              totalElements: (nextPaged.totalElements || 0) + 1,
              totalPages: Math.max(1, nextPaged.totalPages || 0),
            }
          }
        }
      }

      const fullList = Array.isArray(allTicketsRes?.data) ? allTicketsRes.data : []
      return {
        stats: statsRes.data,
        ticketsPage: nextPaged,
        allTickets: fullList,
        isUnfilteredFirstPage:
          !trimmedSearch &&
          !activeFilters.status &&
          !activeFilters.priority &&
          !activeFilters.categoryId &&
          !bounds.fromDate &&
          !bounds.toDate &&
          activeFilters.page === 0,
      }
    },
    []
  )

  const fetchDashboard = useCallback(
    async (activeFilters) => {
      if (!userId) return
      const payload = await loadTicketWorkspace(activeFilters)
      setStats(payload.stats)
      setTicketsPage(payload.ticketsPage)
      setAllCustomerTickets(payload.allTickets)
      if (payload.isUnfilteredFirstPage) {
        setOverviewTickets(payload.ticketsPage?.content || [])
      }
    },
    [userId, loadTicketWorkspace]
  )

  useEffect(() => {
    let cancelled = false
    async function init() {
      if (!userId) return
      try {
        const payload = await loadTicketWorkspace(filters)
        if (!cancelled) {
          setStats(payload.stats)
          setTicketsPage(payload.ticketsPage)
          setAllCustomerTickets(payload.allTickets)
          if (payload.isUnfilteredFirstPage) {
            setOverviewTickets(payload.ticketsPage?.content || [])
          }
          setLoadError('')
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(getApiError(err, 'Unable to load support data'))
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
  }, [userId, filters, loadTicketWorkspace])

  useEffect(() => {
    if (!userId) return undefined
    let cancelled = false

    async function initCategories() {
      try {
        const { data } = await api.get('/categories')
        if (!cancelled) {
          setCategories(Array.isArray(data) ? data : [])
          setCategoriesError('')
        }
      } catch (err) {
        if (!cancelled) {
          setCategoriesError(getApiError(err, 'Unable to load support categories'))
        }
      } finally {
        if (!cancelled) {
          setCategoriesLoading(false)
        }
      }
    }

    initCategories()
    return () => {
      cancelled = true
    }
  }, [userId])

  const dashboardTickets = useMemo(() => {
    if (allCustomerTickets.length > 0) return allCustomerTickets
    if (overviewTickets.length > 0) return overviewTickets
    return ticketsPage.content
  }, [allCustomerTickets, overviewTickets, ticketsPage.content])

  useEffect(() => {
    if (activeTab !== 'overview' || dashboardTickets.length === 0) return undefined
    let cancelled = false
    const topTicketIds = [...dashboardTickets]
      .sort(
        (a, b) =>
          Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0)
      )
      .slice(0, 3)
      .map((t) => t.ticketId)
      .filter(Boolean)

    if (topTicketIds.length === 0) return undefined

    async function loadRecentPublicReplies() {
      const entries = await Promise.all(
        topTicketIds.map(async (id) => {
          try {
            const res = await api.get(`/comments/ticket/${id}`)
            const list = Array.isArray(res?.data) ? res.data : []
            return [id, list.filter((c) => String(c.commentType || 'PUBLIC').toUpperCase() !== 'INTERNAL')]
          } catch {
            return [id, []]
          }
        })
      )
      if (!cancelled) {
        setPublicCommentsByTicket(Object.fromEntries(entries))
      }
    }

    loadRecentPublicReplies()
    return () => {
      cancelled = true
    }
  }, [activeTab, dashboardTickets])

  const refreshBellNotifications = useCallback(async () => {
    if (!userId) return
    const [sumRes, listRes] = await Promise.allSettled([
      api.get('/notifications/summary'),
      api.get('/notifications', { params: { page: 0, size: 5 } }),
    ])
    if (sumRes.status === 'fulfilled') {
      const sumData = sumRes.value?.data
      if (sumData && typeof sumData.unreadCount === 'number') {
        setNotifSummary(sumData)
      }
    }
    if (listRes.status === 'fulfilled') {
      const listData = listRes.value?.data
      if (Array.isArray(listData?.content)) {
        setBellRawNotifications(listData.content)
      }
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return undefined
    let cancelled = false

    async function initBell() {
      const [sumRes, listRes] = await Promise.allSettled([
        api.get('/notifications/summary'),
        api.get('/notifications', { params: { page: 0, size: 5 } }),
      ])
      if (cancelled) return
      if (sumRes.status === 'fulfilled') {
        const sumData = sumRes.value?.data
        if (sumData && typeof sumData.unreadCount === 'number') {
          setNotifSummary(sumData)
        }
      }
      if (listRes.status === 'fulfilled') {
        const listData = listRes.value?.data
        if (Array.isArray(listData?.content)) {
          setBellRawNotifications(listData.content)
        }
      }
    }

    initBell()
    return () => {
      cancelled = true
    }
  }, [userId])

  useEffect(() => {
    if (!userId || activeTab !== 'notifications') return undefined
    let cancelled = false

    async function loadNotificationCenter() {
      try {
        const params = { page: notifFilters.page || 0, size: 15 }
        if (notifFilters.read === 'UNREAD') params.read = false
        else if (notifFilters.read === 'READ') params.read = true
        if (notifFilters.eventType) params.eventType = notifFilters.eventType

        const [listRes, sumRes] = await Promise.all([
          api.get('/notifications', { params }),
          api.get('/notifications/summary'),
        ])
        if (cancelled) return
        const pageData = listRes?.data
        setNotifPage(
          pageData && Array.isArray(pageData.content)
            ? pageData
            : { content: [], page: 0, size: 15, totalPages: 0, totalElements: 0 }
        )
        const sumData = sumRes?.data
        if (sumData && typeof sumData.unreadCount === 'number') {
          setNotifSummary(sumData)
        }
        if (notifFilters.page === 0 && notifFilters.read === 'ALL' && !notifFilters.eventType) {
          setBellRawNotifications(Array.isArray(pageData?.content) ? pageData.content.slice(0, 5) : [])
        }
        setNotifError('')
      } catch (err) {
        if (!cancelled) {
          setNotifError(getApiError(err, 'Unable to load notifications'))
        }
      } finally {
        if (!cancelled) {
          setNotifLoading(false)
        }
      }
    }

    loadNotificationCenter()
    return () => {
      cancelled = true
    }
  }, [userId, activeTab, notifFilters, notifRefreshTick])

  const notifications = useMemo(
    () => bellRawNotifications.map(toBellNotificationItem),
    [bellRawNotifications]
  )

  const readNotificationIds = useMemo(
    () => notifications.filter((item) => item.read).map((item) => item.id),
    [notifications]
  )

  async function handleMarkNotificationRead(notificationId) {
    if (!notificationId || notifActionBusyId === notificationId) return
    setNotifActionBusyId(notificationId)
    try {
      const { data } = await api.patch(`/notifications/${notificationId}/read`)
      setNotifPage((prev) => ({
        ...prev,
        content: (prev.content || []).map((item) =>
          item.notificationId === notificationId ? { ...item, ...data, read: true } : item
        ),
      }))
      setBellRawNotifications((prev) =>
        prev.map((item) =>
          item.notificationId === notificationId ? { ...item, ...data, read: true } : item
        )
      )
      const sumRes = await Promise.resolve(api.get('/notifications/summary')).catch(() => null)
      if (sumRes?.data && typeof sumRes.data.unreadCount === 'number') {
        setNotifSummary(sumRes.data)
      } else {
        setNotifSummary((prev) =>
          prev && prev.unreadCount > 0
            ? { ...prev, unreadCount: prev.unreadCount - 1, readCount: prev.readCount + 1 }
            : prev
        )
      }
    } catch (err) {
      throw new Error(getApiError(err, 'Unable to mark notification as read'))
    } finally {
      setNotifActionBusyId(null)
    }
  }

  async function handleMarkAllRead() {
    if (notifMarkingAll) return
    setNotifMarkingAll(true)
    try {
      const { data } = await api.patch('/notifications/read-all')
      if (data && typeof data.unreadCount === 'number') {
        setNotifSummary(data)
      } else {
        setNotifSummary((prev) =>
          prev ? { ...prev, unreadCount: 0, readCount: prev.totalCount } : prev
        )
      }
      setNotifPage((prev) => ({
        ...prev,
        content: (prev.content || []).map((item) => ({ ...item, read: true })),
      }))
      setBellRawNotifications((prev) => prev.map((item) => ({ ...item, read: true })))
    } catch (err) {
      const message = getApiError(err, 'Unable to mark notifications as read')
      setError(message)
      throw new Error(message)
    } finally {
      setNotifMarkingAll(false)
    }
  }

  async function handleDeleteNotification(notificationId) {
    if (!notificationId || notifActionBusyId === notificationId) return
    setNotifActionBusyId(notificationId)
    try {
      const { data } = await api.delete(`/notifications/${notificationId}`)
      if (data && typeof data.unreadCount === 'number') {
        setNotifSummary(data)
      }
      setNotifPage((prev) => ({
        ...prev,
        content: (prev.content || []).filter((item) => item.notificationId !== notificationId),
        totalElements: Math.max(0, (prev.totalElements || 0) - 1),
      }))
      setBellRawNotifications((prev) =>
        prev.filter((item) => item.notificationId !== notificationId)
      )
      setNotifRefreshTick((t) => t + 1)
    } catch (err) {
      throw new Error(getApiError(err, 'Unable to delete notification'))
    } finally {
      setNotifActionBusyId(null)
    }
  }

  async function handleClearAllNotifications() {
    if (notifClearingAll) return
    setNotifClearingAll(true)
    try {
      const { data } = await api.delete('/notifications')
      setNotifSummary(
        data && typeof data.totalCount === 'number'
          ? data
          : { totalCount: 0, unreadCount: 0, readCount: 0 }
      )
      setNotifPage({ content: [], page: 0, size: 15, totalPages: 0, totalElements: 0 })
      setBellRawNotifications([])
    } catch (err) {
      throw new Error(getApiError(err, 'Unable to clear notifications'))
    } finally {
      setNotifClearingAll(false)
    }
  }

  const updateNotifFilters = useCallback((patch) => {
    setNotifLoading(true)
    setNotifFilters((prev) => ({ ...prev, ...patch, page: 0 }))
  }, [])

  const clearNotifFilters = useCallback(() => {
    setNotifLoading(true)
    setNotifFilters({ read: 'ALL', eventType: '', page: 0 })
  }, [])

  const handleNotifPageChange = useCallback((nextPage) => {
    setNotifLoading(true)
    setNotifFilters((prev) => ({ ...prev, page: nextPage }))
  }, [])

  const handleNotifRefresh = useCallback(() => {
    setNotifLoading(true)
    setNotifRefreshTick((t) => t + 1)
  }, [])

  const activeTicketId = selectedTicketId ?? routeInfo.routeTicketId
  const activeArticleId = selectedArticleId ?? routeInfo.routeArticleId
  const isViewingTicketDetails = Boolean(activeTicketId || routeInfo.invalidTicketRoute)
  const isViewingKbArticle = Boolean(
    !isViewingTicketDetails && (activeArticleId || routeInfo.invalidArticleRoute)
  )

  const fetchKbArticles = useCallback(
    async (activeKbFilters = kbFilters) => {
      if (!userId) return
      setKbLoading(true)
      setKbError('')
      try {
        const params = { page: activeKbFilters.page || 0, size: 8 }
        if (activeKbFilters.query?.trim()) params.query = activeKbFilters.query.trim()
        if (activeKbFilters.categoryId) params.categoryId = Number(activeKbFilters.categoryId)
        const { data } = await api.get('/kb', { params })
        setKbPage(
          data || { content: [], page: 0, size: 8, totalPages: 0, totalElements: 0 }
        )
      } catch (err) {
        setKbError(getApiError(err, 'Unable to load knowledge base articles'))
      } finally {
        setKbLoading(false)
      }
    },
    [userId, kbFilters]
  )

  useEffect(() => {
    if (!userId || activeTab !== 'kb' || isViewingKbArticle) return undefined
    let cancelled = false

    async function loadKb() {
      try {
        const params = { page: kbFilters.page || 0, size: 8 }
        if (kbFilters.query?.trim()) params.query = kbFilters.query.trim()
        if (kbFilters.categoryId) params.categoryId = Number(kbFilters.categoryId)
        const { data } = await api.get('/kb', { params })
        if (!cancelled) {
          setKbPage(
            data || { content: [], page: 0, size: 8, totalPages: 0, totalElements: 0 }
          )
          setKbError('')
        }
      } catch (err) {
        if (!cancelled) {
          setKbError(getApiError(err, 'Unable to load knowledge base articles'))
        }
      } finally {
        if (!cancelled) {
          setKbLoading(false)
        }
      }
    }

    loadKb()
    return () => {
      cancelled = true
    }
  }, [userId, activeTab, isViewingKbArticle, kbFilters])

  function handleTabChange(nextTab) {
    setError('')
    setNotice('')
    setSelectedTicketId(null)
    setSelectedArticleId(null)
    setActiveArticleTitle('')
    if (nextTab === 'kb') {
      setKbLoading(true)
    } else if (nextTab === 'notifications') {
      setNotifLoading(true)
      setNotifRefreshTick((t) => t + 1)
    }
    setLocalTab(nextTab)
    if (routeInfo.isUrlRouted) {
      navigate(TAB_TO_PATH[nextTab] || '/customer')
    }
  }

  function handleOpenTicket(ticketId) {
    setSelectedArticleId(null)
    setActiveArticleTitle('')
    setSelectedTicketId(ticketId)
    if (routeInfo.isUrlRouted) {
      navigate(`/customer/tickets/${ticketId}`)
    }
  }

  function handleOpenArticle(articleId) {
    setError('')
    setNotice('')
    setSelectedTicketId(null)
    setActiveArticleTitle('')
    setSelectedArticleId(articleId)
    setLocalTab('kb')
    if (routeInfo.isUrlRouted) {
      navigate(`/customer/kb/${articleId}`)
    }
  }

  function handleBackToKb() {
    setError('')
    setNotice('')
    setSelectedArticleId(null)
    setActiveArticleTitle('')
    setKbLoading(true)
    setLocalTab('kb')
    if (routeInfo.isUrlRouted && location.pathname.startsWith('/customer/kb/')) {
      navigate('/customer/kb', { replace: true })
    }
  }

  const updateKbFilters = useCallback((patch) => {
    setKbLoading(true)
    setKbFilters((prev) => ({ ...prev, ...patch, page: 0 }))
  }, [])

  const clearKbFilters = useCallback(() => {
    setKbLoading(true)
    setKbFilters({ query: '', categoryId: '', page: 0 })
  }, [])

  const handleKbPageChange = useCallback((nextPage) => {
    setKbLoading(true)
    setKbFilters((prev) => ({ ...prev, page: nextPage }))
  }, [])

  function handleCloseTicketModal() {
    setError('')
    setNotice('')
    setSelectedTicketId(null)
    setLocalTab('tickets')
    if (routeInfo.isUrlRouted && location.pathname.startsWith('/customer/tickets/')) {
      navigate('/customer/tickets', { replace: true })
    }
  }

  function handleTicketCreated(createdTicket) {
    setError('')
    const createdId = createdTicket?.ticketId
    if (createdId) {
      setNotice(`Ticket #${createdId} created successfully.`)
      setSelectedTicketId(createdId)
      if (routeInfo.isUrlRouted) {
        navigate(`/customer/tickets/${createdId}`)
      }
    } else {
      setNotice('Ticket created successfully.')
      setSelectedTicketId(null)
      setLocalTab('tickets')
      if (routeInfo.isUrlRouted) {
        navigate('/customer/tickets')
      }
    }
    fetchDashboard(filters).catch(() => null)
    refreshBellNotifications().catch(() => null)
  }

  async function handleSelectNotification(item) {
    if (item?.notificationId && !item.read) {
      await handleMarkNotificationRead(item.notificationId).catch(() => null)
    }
    const ticketNum = Number(item?.ticketId)
    if (!Number.isInteger(ticketNum) || ticketNum <= 0) {
      setError('This notification does not reference a valid support ticket.')
      return
    }
    handleOpenTicket(ticketNum)
  }

  async function refreshCurrent() {
    setError('')
    setLoadError('')
    try {
      await fetchDashboard(filters)
      await refreshBellNotifications()
    } catch (err) {
      setLoadError(getApiError(err, 'Unable to refresh tickets'))
    }
  }

  function updateFilter(patch) {
    setLoading(true)
    setFilters((prev) => ({ ...prev, ...patch, page: 0 }))
  }

  function clearAllFilters() {
    setLoading(true)
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      size: prev.size,
      sortBy: prev.sortBy,
      sortDir: prev.sortDir,
    }))
  }

  function handlePageChange(nextPage) {
    setLoading(true)
    setFilters((prev) => ({ ...prev, page: nextPage }))
  }

  function handlePageSizeChange(nextSize) {
    setLoading(true)
    setFilters((prev) => ({ ...prev, size: nextSize, page: 0 }))
  }

  return (
    <CustomerPortalShell
      activeTab={
        routeInfo.unknownRoute
          ? null
          : isViewingTicketDetails
            ? 'tickets'
            : isViewingKbArticle
              ? 'kb'
              : activeTab
      }
      breadcrumbItems={
        routeInfo.unknownRoute
          ? ['Customer Portal', 'Page Not Found']
          : isViewingTicketDetails
            ? ['Customer Portal', 'My Tickets', 'Ticket Details']
            : isViewingKbArticle
              ? ['Customer Portal', 'Knowledge Base', activeArticleTitle || 'Article Details']
              : undefined
      }
      onTabChange={handleTabChange}
      tickets={dashboardTickets}
      notifications={notifications}
      readNotificationIds={readNotificationIds}
      unreadCountOverride={notifSummary?.unreadCount ?? null}
      onMarkAllNotificationsRead={() => handleMarkAllRead().catch(() => null)}
      onSelectNotification={handleSelectNotification}
      onViewAllNotifications={() => handleTabChange('notifications')}
      onOpenTicket={handleOpenTicket}
      onOpenArticle={handleOpenArticle}
      onSearchTickets={(query) => {
        updateFilter({ search: query })
        handleTabChange('tickets')
      }}
    >
      {error && <Alert variant="error">{error}</Alert>}
      {notice && <Alert variant="success">{notice}</Alert>}

      {isViewingTicketDetails ? (
        <CustomerTicketDetailsPage
          key={activeTicketId || 'invalid'}
          ticketId={activeTicketId}
          invalidTicketId={routeInfo.invalidTicketRoute}
          onBack={handleCloseTicketModal}
          onUpdated={refreshCurrent}
        />
      ) : isViewingKbArticle ? (
        <CustomerKbArticlePage
          key={activeArticleId || 'invalid-article'}
          articleId={activeArticleId}
          invalidArticleId={routeInfo.invalidArticleRoute}
          onBackToKb={handleBackToKb}
          onOpenArticle={handleOpenArticle}
          onCreateTicket={() => handleTabChange('create')}
          onArticleLoaded={setActiveArticleTitle}
        />
      ) : (
        <>
          {activeTab === 'overview' && (
            <CustomerOverviewPage
              customerName={user?.name}
              stats={stats}
              tickets={dashboardTickets}
              publicCommentsByTicket={publicCommentsByTicket}
              loading={loading}
              loadError={loadError}
              onRetry={refreshCurrent}
              onNavigate={handleTabChange}
              onOpenTicket={handleOpenTicket}
            />
          )}

          {activeTab === 'settings' ? (
        <CustomerSettingsPage
          notificationSummary={notifSummary}
          onOpenProfile={() => handleTabChange('profile')}
          onOpenNotifications={() => handleTabChange('notifications')}
          onCreateTicket={() => handleTabChange('create')}
        />
      ) : activeTab === 'contact' ? (
        <CustomerContactSupportPage
          stats={stats}
          statsLoading={loading}
          statsError={loadError}
          onRetryStats={refreshCurrent}
          categories={categories}
          onOpenArticle={handleOpenArticle}
        />
      ) : activeTab === 'profile' ? (
        <CustomerProfilePage
          onCreateTicket={() => handleTabChange('create')}
          onOpenNotifications={() => handleTabChange('notifications')}
        />
      ) : activeTab === 'ai' ? (
        <CustomerAiAssistantPage
          tickets={dashboardTickets}
          onOpenTicket={handleOpenTicket}
          onOpenArticle={handleOpenArticle}
          onCreateTicket={() => handleTabChange('create')}
          onBrowseKb={() => handleTabChange('kb')}
          onNavigateTickets={() => handleTabChange('tickets')}
        />
      ) : activeTab === 'kb' ? (
        <CustomerKnowledgeBasePage
          articlesPage={kbPage}
          categories={categories}
          categoriesLoading={categoriesLoading}
          categoriesError={categoriesError}
          onRetryCategories={fetchCategories}
          filters={kbFilters}
          loading={kbLoading}
          loadError={kbError}
          onUpdateFilters={updateKbFilters}
          onClearFilters={clearKbFilters}
          onPageChange={handleKbPageChange}
          onRetryArticles={() => fetchKbArticles(kbFilters)}
          onOpenArticle={handleOpenArticle}
          onCreateTicket={() => handleTabChange('create')}
        />
      ) : activeTab === 'notifications' ? (
        <CustomerNotificationsPage
          notificationsPage={notifPage}
          summary={notifSummary}
          filters={notifFilters}
          loading={notifLoading}
          loadError={notifError}
          actionBusyId={notifActionBusyId}
          markingAll={notifMarkingAll}
          clearingAll={notifClearingAll}
          onUpdateFilters={updateNotifFilters}
          onClearFilters={clearNotifFilters}
          onPageChange={handleNotifPageChange}
          onRetry={handleNotifRefresh}
          onRefresh={handleNotifRefresh}
          onMarkRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllRead}
          onDeleteNotification={handleDeleteNotification}
          onClearAll={handleClearAllNotifications}
          onOpenTicket={handleOpenTicket}
        />
      ) : activeTab === 'tickets' ? (
        <CustomerMyTicketsPage
          stats={stats}
          ticketsPage={ticketsPage}
          categories={categories}
          filters={filters}
          loading={loading}
          loadError={loadError}
          onUpdateFilters={updateFilter}
          onClearFilters={clearAllFilters}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
          onRetry={refreshCurrent}
          onCreateTicket={() => handleTabChange('create')}
          onViewTicket={handleOpenTicket}
        />
      ) : activeTab === 'create' ? (
        <CustomerCreateTicketPage
          categories={categories}
          categoriesLoading={categoriesLoading}
          categoriesError={categoriesError}
          onRetryCategories={fetchCategories}
          onCreated={handleTicketCreated}
          onCancel={() => handleTabChange('tickets')}
          onBrowseKb={() => handleTabChange('kb')}
        />
      ) : activeTab === 'not-found' ? (
        <section className="cp-card" aria-label="Page not found">
          <div style={{ padding: '32px 24px' }}>
            <EmptyState
              title="Page not found"
              description="The Customer Portal route you requested does not exist."
              action={
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <Button variant="primary" size="sm" onClick={() => handleTabChange('overview')}>
                    Return to Dashboard
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => handleTabChange('contact')}>
                    Contact Support
                  </Button>
                </div>
              }
            />
          </div>
        </section>
      ) : null}
        </>
      )}
    </CustomerPortalShell>
  )
}
