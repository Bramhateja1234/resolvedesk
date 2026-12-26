import { useCallback, useState } from 'react'
import { IconButton } from './Button'
import { IconAlert, IconCheck, IconClose } from './Icons'
import { ToastContext } from './ToastContext'

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (message, variant = 'success') => {
      if (!message) return
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev.slice(-3), { id, message, variant }])
      setTimeout(() => dismiss(id), 4200)
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toasts.length > 0 && (
        <div className="ui-toast-region" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className={`ui-toast ui-toast--${toast.variant}`} role="status">
              {toast.variant === 'success' ? <IconCheck size={16} /> : <IconAlert size={16} />}
              <span style={{ flex: 1 }}>{toast.message}</span>
              <IconButton
                size="sm"
                variant="ghost"
                label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
                style={{ color: '#cbd5e1' }}
              >
                <IconClose size={14} />
              </IconButton>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}
