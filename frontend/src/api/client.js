import axios from 'axios'
import { clearStoredAuth, getStoredAuth } from '../utils/auth'

const PUBLIC_AUTH_PATHS = [
  '/users/login',
  '/users/register',
  '/users/forgot-password',
  '/users/reset-password',
]

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api',
})

api.interceptors.request.use((config) => {
  const auth = getStoredAuth()
  if (auth?.token) {
    config.headers = config.headers || {}
    config.headers.Authorization = `Bearer ${auth.token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const requestUrl = error?.config?.url || ''
    const isPublicAuthRequest = PUBLIC_AUTH_PATHS.some((path) => requestUrl.includes(path))

    if (status === 401 && !isPublicAuthRequest) {
      clearStoredAuth()
      window.dispatchEvent(new CustomEvent('auth:unauthorized'))
    }
    return Promise.reject(error)
  }
)

export function getApiError(error, fallback) {
  const data = error?.response?.data
  if (data?.fieldErrors && typeof data.fieldErrors === 'object') {
    const firstFieldMessage = Object.values(data.fieldErrors)[0]
    if (firstFieldMessage) return firstFieldMessage
  }
  return data?.message || fallback
}
