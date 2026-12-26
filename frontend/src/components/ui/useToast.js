import { useContext } from 'react'
import { ToastContext } from './ToastContext'

export function useToast() {
  const ctx = useContext(ToastContext)
  return (
    ctx || {
      showToast: () => {},
    }
  )
}
