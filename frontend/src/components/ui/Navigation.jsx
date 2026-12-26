import { Button } from './Button'
import { IconChevronLeft, IconChevronRight } from './Icons'

export function Breadcrumb({ items = [] }) {
  return (
    <nav className="ui-breadcrumb" aria-label="Breadcrumb">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1
        return (
          <span key={item} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {idx > 0 && (
              <span className="ui-breadcrumb-sep" aria-hidden="true">
                ›
              </span>
            )}
            <span className={isLast ? 'ui-breadcrumb-current' : undefined}>{item}</span>
          </span>
        )
      })}
    </nav>
  )
}

export function FilterBar({ children }) {
  return <div className="ui-filter-bar">{children}</div>
}

export function Table({ children }) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table">{children}</table>
    </div>
  )
}

export function PaginationControls({ page, totalPages, totalElements, onPageChange }) {
  if (totalElements === 0) return null

  return (
    <div className="ui-pagination">
      <span className="ui-pagination-info">
        Page <strong>{page + 1}</strong> of <strong>{Math.max(1, totalPages)}</strong> · {totalElements} total
      </span>
      <div className="ui-pagination-actions">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
        >
          <IconChevronLeft size={14} />
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <IconChevronRight size={14} />
        </Button>
      </div>
    </div>
  )
}
