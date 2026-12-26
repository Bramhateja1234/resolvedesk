import { useId, useState } from 'react'
import { IconEye, IconEyeOff, IconSearch } from './Icons'

export function FormField({
  label,
  labelIcon,
  htmlFor,
  required = false,
  error = '',
  helper = '',
  className = '',
  children,
}) {
  return (
    <div className={`ui-field ${className}`}>
      {label && (
        <label className="ui-field-label" htmlFor={htmlFor}>
          {labelIcon && (
            <span className="ui-label-icon" aria-hidden="true">
              {labelIcon}
            </span>
          )}
          <span>{label}</span>
          {required && (
            <span className="ui-required-mark" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p className="ui-field-error" role="alert">
          {error}
        </p>
      ) : helper ? (
        <p className="ui-field-helper">{helper}</p>
      ) : null}
    </div>
  )
}

export function Input({
  id,
  size = 'md',
  icon,
  invalid = false,
  className = '',
  ...props
}) {
  const classes = [
    'ui-control',
    size === 'sm' ? 'ui-control--sm' : '',
    icon ? 'ui-control--has-leading' : '',
    invalid ? 'ui-control--invalid' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="ui-input-box">
      {icon && <span className="ui-input-leading">{icon}</span>}
      <input id={id} className={classes} aria-invalid={invalid || undefined} {...props} />
    </div>
  )
}

export function PasswordInput({
  id,
  size = 'md',
  icon,
  invalid = false,
  className = '',
  ...props
}) {
  const autoId = useId()
  const inputId = id || autoId
  const [visible, setVisible] = useState(false)

  const classes = [
    'ui-control',
    size === 'sm' ? 'ui-control--sm' : '',
    icon ? 'ui-control--has-leading' : '',
    'ui-control--has-trailing',
    invalid ? 'ui-control--invalid' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="ui-input-box">
      {icon && <span className="ui-input-leading">{icon}</span>}
      <input
        id={inputId}
        type={visible ? 'text' : 'password'}
        className={classes}
        aria-invalid={invalid || undefined}
        {...props}
      />
      <span className="ui-input-trailing">
        <button
          type="button"
          className="ui-password-toggle"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide secret input' : 'Reveal secret input'}
          aria-pressed={visible}
          title={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <IconEyeOff size={16} /> : <IconEye size={16} />}
        </button>
      </span>
    </div>
  )
}

export function Select({ id, size = 'md', invalid = false, className = '', children, ...props }) {
  const classes = [
    'ui-control',
    size === 'sm' ? 'ui-control--sm' : '',
    invalid ? 'ui-control--invalid' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <select id={id} className={classes} aria-invalid={invalid || undefined} {...props}>
      {children}
    </select>
  )
}

export function Textarea({ id, invalid = false, className = '', ...props }) {
  const classes = ['ui-textarea', invalid ? 'ui-control--invalid' : '', className]
    .filter(Boolean)
    .join(' ')

  return <textarea id={id} className={classes} aria-invalid={invalid || undefined} {...props} />
}

export function Checkbox({ label, className = '', ...props }) {
  return (
    <label className={`ui-check-row ${className}`}>
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  )
}

export function Radio({ label, className = '', ...props }) {
  return (
    <label className={`ui-radio-row ${className}`}>
      <input type="radio" {...props} />
      <span>{label}</span>
    </label>
  )
}

export function SearchInput({ className = '', placeholder = 'Search...', ...props }) {
  return (
    <Input
      type="search"
      size="sm"
      icon={<IconSearch size={15} />}
      placeholder={placeholder}
      className={className}
      {...props}
    />
  )
}
