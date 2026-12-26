export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const classes = [
    'ui-btn',
    `ui-btn--${variant}`,
    `ui-btn--${size}`,
    fullWidth ? 'ui-btn--full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="ui-spinner" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function IconButton({
  size = 'md',
  variant = 'default',
  label,
  className = '',
  children,
  ...props
}) {
  const classes = [
    'ui-icon-btn',
    size === 'sm' ? 'ui-icon-btn--sm' : '',
    variant === 'ghost' ? 'ui-icon-btn--ghost' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type="button"
      className={classes}
      aria-label={label}
      title={label}
      {...props}
    >
      {children}
    </button>
  )
}
