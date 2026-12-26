const STORAGE_KEY = 'supportUser'

export function parseJwtPayload(token) {
  if (!token || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

export function isTokenValid(token) {
  const payload = parseJwtPayload(token)
  if (!payload || typeof payload.exp !== 'number') return false
  return payload.exp * 1000 > Date.now()
}

export function getStoredAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed?.token || !isTokenValid(parsed.token)) {
      clearStoredAuth()
      return null
    }
    return parsed
  } catch {
    clearStoredAuth()
    return null
  }
}

export function saveStoredAuth(data, remember = true) {
  clearStoredAuth()
  const storage = remember ? localStorage : sessionStorage
  storage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function updateStoredAuthUser(patch) {
  const inLocal = localStorage.getItem(STORAGE_KEY)
  const storage = inLocal ? localStorage : sessionStorage
  const raw = inLocal || sessionStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (!parsed?.token || !isTokenValid(parsed.token)) return null
    const updated = { ...parsed, ...patch }
    storage.setItem(STORAGE_KEY, JSON.stringify(updated))
    return updated
  } catch {
    return null
  }
}

export function clearStoredAuth() {
  localStorage.removeItem(STORAGE_KEY)
  sessionStorage.removeItem(STORAGE_KEY)
}

export function normalizeRole(role) {
  return String(role || 'CUSTOMER').trim().toUpperCase().replace(/^ROLE_/, '')
}

export function getDefaultRouteForRole(role) {
  switch (normalizeRole(role)) {
    case 'ADMIN':
      return '/admin'
    case 'AGENT':
      return '/agent'
    default:
      return '/customer'
  }
}
