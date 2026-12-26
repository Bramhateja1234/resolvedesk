import { useId, useState } from 'react'
import { IconAlert, IconCheck, IconEye, IconEyeOff } from '../ui/Icons'

export function AuthInputField({
  id,
  label,
  labelIcon,
  leadingIcon,
  required = false,
  helper = '',
  ...props
}) {
  const autoId = useId()
  const inputId = id || autoId

  return (
    <div className="auth-field">
      <label className="auth-field-label" htmlFor={inputId}>
        {labelIcon}
        <span>{label}</span>
        {required && (
          <span className="auth-field-required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <div className="auth-input-wrap">
        {leadingIcon && <span className="auth-input-leading">{leadingIcon}</span>}
        <input id={inputId} className="auth-input" required={required} {...props} />
      </div>
      {helper && <p className="auth-field-helper">{helper}</p>}
    </div>
  )
}

export function AuthPasswordField({
  id,
  label = 'Password',
  labelIcon,
  leadingIcon,
  required = false,
  helper = '',
  ...props
}) {
  const autoId = useId()
  const inputId = id || autoId
  const [visible, setVisible] = useState(false)

  return (
    <div className="auth-field">
      <label className="auth-field-label" htmlFor={inputId}>
        {labelIcon}
        <span>{label}</span>
        {required && (
          <span className="auth-field-required" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <div className="auth-input-wrap">
        {leadingIcon && <span className="auth-input-leading">{leadingIcon}</span>}
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          className="auth-input auth-input--password"
          required={required}
          {...props}
        />
        <button
          type="button"
          className="auth-visibility-btn"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide secret input' : 'Reveal secret input'}
          aria-pressed={visible}
          title={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <IconEyeOff size={18} /> : <IconEye size={18} />}
        </button>
      </div>
      {helper && <p className="auth-field-helper">{helper}</p>}
    </div>
  )
}

export function AuthAlert({ variant = 'error', children }) {
  const role = variant === 'error' ? 'alert' : 'status'
  return (
    <div className={`auth-alert auth-alert--${variant}`} role={role}>
      {variant === 'success' ? (
        <IconCheck size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      ) : (
        <IconAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      )}
      <span>{children}</span>
    </div>
  )
}
