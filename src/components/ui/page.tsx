import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from 'react'
import { PageBreadcrumbs } from '@/components/layout/breadcrumbs'
import { headingText, usePageDocumentTitle } from '@/lib/page-meta'
import { columnOf, sortTableBody, type SortDirection } from '@/lib/table-sort'
import { cn } from '@/lib/utils'
import { Button } from './button'

export function Page({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('w-full px-3 py-4 md:px-6 md:py-6', className)}>{children}</div>
}

export function PageHeader({
  title,
  meta,
  actions,
  breadcrumbs,
  documentTitle,
  compact = false,
  className,
}: {
  title: ReactNode
  /** Tab title when the heading is not plain text. */
  documentTitle?: string
  meta?: ReactNode
  actions?: ReactNode
  breadcrumbs?: { label: string; to?: string }[]
  compact?: boolean
  className?: string
}) {
  usePageDocumentTitle(documentTitle ?? (typeof title === 'string' ? title : headingText(title)))
  return (
    <div className={cn(compact ? 'mb-3' : 'mb-4 md:mb-6', className)}>
      <PageBreadcrumbs crumbs={breadcrumbs} />
      <div className={cn('flex flex-wrap justify-between', compact ? 'items-center gap-2' : 'items-end gap-4')}>
        <div className="min-w-0">
          <h1 className={compact ? 'text-headline-md' : 'text-headline-lg'}>{title}</h1>
          {meta && <div className={cn('text-body-sm text-text-muted', compact ? 'mt-0.5' : 'mt-1')}>{meta}</div>}
        </div>
        {actions && <div className={cn('flex flex-wrap items-center', compact ? 'gap-2' : 'gap-3')}>{actions}</div>}
      </div>
    </div>
  )
}

export function Toolbar({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mb-3 flex flex-wrap items-center gap-3', className)}>{children}</div>
}

type TableSort = { id: string; direction: SortDirection }

const TableSortContext = createContext<{ sort: TableSort | null; toggle: (id: string) => void } | null>(null)

/**
 * Data table. Header cells with a text label sort the rows when clicked; pass `sortable={false}` for tables
 * whose row order is meaningful (editors, comparison grids).
 */
export function Table({ className, sortable = true, ...props }: HTMLAttributes<HTMLTableElement> & { sortable?: boolean }) {
  const ref = useRef<HTMLTableElement>(null)
  const [sort, setSort] = useState<TableSort | null>(null)
  const toggle = useCallback(
    (id: string) => setSort((current) => (current?.id === id ? { id, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { id, direction: 'asc' })),
    [],
  )
  const context = useMemo(() => ({ sort, toggle }), [sort, toggle])

  useLayoutEffect(() => {
    const table = ref.current
    if (!table || !sort) return
    const header = table.tHead?.querySelector<HTMLTableCellElement>(`[data-sort-id="${CSS.escape(sort.id)}"]`)
    if (!header) return
    const column = columnOf(header)
    const observer = new MutationObserver(() => {
      observer.disconnect()
      apply()
    })
    const apply = () => {
      for (const body of Array.from(table.tBodies)) {
        sortTableBody(body, column, sort.direction)
        observer.observe(body, { childList: true })
      }
    }
    apply()
    return () => observer.disconnect()
  })

  const table = <table ref={ref} className={cn('w-full border-collapse text-body-sm', className)} {...props} />
  return <div className="overflow-x-auto rounded-lg">{sortable ? <TableSortContext.Provider value={context}>{table}</TableSortContext.Provider> : table}</div>
}

function plainLabel(children: ReactNode): string | null {
  const parts = Array.isArray(children) ? children : [children]
  if (!parts.every((part) => typeof part === 'string' || typeof part === 'number')) return null
  const label = parts.join('').trim()
  return label && !/^actions?$/i.test(label) ? label : null
}

export function Th({ className, children, sortable, ...props }: ThHTMLAttributes<HTMLTableCellElement> & { sortable?: boolean }) {
  const context = useContext(TableSortContext)
  const id = useId()
  const label = plainLabel(children) ?? props['aria-label'] ?? null
  const enabled = Boolean(context) && (sortable ?? plainLabel(children) !== null) && (props.colSpan ?? 1) <= 1
  const direction = context?.sort?.id === id ? context.sort.direction : null
  const SortIcon = direction === 'asc' ? ArrowUp : direction === 'desc' ? ArrowDown : ArrowUpDown

  return (
    <th
      className={cn('sticky top-0 z-10 border-b border-border bg-surface px-3 py-2 text-left text-label-md whitespace-nowrap text-text-muted', className)}
      aria-sort={enabled ? (direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : 'none') : undefined}
      data-sort-id={enabled ? id : undefined}
      {...props}
    >
      {enabled ? (
        <button
          type="button"
          onClick={() => context!.toggle(id)}
          title={label ? `Sort by ${label}` : 'Sort'}
          className={cn(
            'group/sort -mx-1 inline-flex max-w-full items-center gap-1 rounded-sm px-1 align-middle whitespace-nowrap hover:text-text focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
            direction && 'text-text',
          )}
        >
          {children ?? (label && <span className="sr-only">{label}</span>)}
          <SortIcon
            className={cn('size-3.5 shrink-0', direction ? 'text-primary' : 'opacity-35 group-hover/sort:opacity-80 group-focus-visible/sort:opacity-80')}
            aria-hidden
          />
        </button>
      ) : (
        children
      )}
    </th>
  )
}

export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn('border-b border-border px-3 py-2 align-middle', className)} {...props} />
}

export function Tr({ className, onClick, selected, ...props }: HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }) {
  return (
    <tr
      className={cn('bg-surface transition-colors hover:bg-surface-hover', selected && 'bg-primary-subtle hover:bg-primary-subtle', onClick && 'cursor-pointer', className)}
      aria-selected={selected}
      onClick={onClick}
      {...props}
    />
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-headline-md">{children}</h2>
      {action}
    </div>
  )
}

const PAGE_SIZE = 20

export function useClientPage<T>(items: T[], pageSize = PAGE_SIZE) {
  const [page, setPage] = useState(1)
  const size = Math.max(1, pageSize)
  const last = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(page, last)
  if (current !== page) setPage(current)
  const start = (current - 1) * size
  return {
    rows: items.slice(start, start + size),
    meta: {
      current_page: current,
      last_page: last,
      per_page: size,
      total: items.length,
      from: items.length === 0 ? null : start + 1,
      to: items.length === 0 ? null : Math.min(start + size, items.length),
    },
    setPage,
  }
}

export function Pagination({
  meta,
  onPage,
}: {
  meta: { current_page: number; last_page: number; total: number; from: number | null; to: number | null } | undefined
  onPage: (page: number) => void
}) {
  if (!meta || meta.last_page <= 1) return null
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-body-sm text-text-muted dark:border-slate-800">
      <span className="tabular-nums">
        {meta.from}–{meta.to} of {meta.total}
      </span>
      <div className="flex gap-2">
        <Button size="sm" disabled={meta.current_page <= 1} onClick={() => onPage(meta.current_page - 1)}>
          Previous
        </Button>
        <Button size="sm" disabled={meta.current_page >= meta.last_page} onClick={() => onPage(meta.current_page + 1)}>
          Next
        </Button>
      </div>
    </div>
  )
}

export function DefinitionList({ items, className }: { items: { label: string; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-[minmax(96px,auto)_1fr] gap-x-3 gap-y-2 text-body-sm', className)}>
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-text-muted">{item.label}</dt>
          <dd className="min-w-0 break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
