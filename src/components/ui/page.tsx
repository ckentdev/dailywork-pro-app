import { useState, type HTMLAttributes, type ReactNode, type TdHTMLAttributes, type ThHTMLAttributes } from 'react'
import { PageBreadcrumbs } from '@/components/layout/breadcrumbs'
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
  compact = false,
  className,
}: {
  title: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  breadcrumbs?: { label: string; to?: string }[]
  compact?: boolean
  className?: string
}) {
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

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="overflow-x-auto rounded-lg">
      <table className={cn('w-full border-collapse text-body-sm', className)} {...props} />
    </div>
  )
}

export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn('sticky top-0 z-10 border-b border-border bg-surface px-3 py-2 text-left text-label-md whitespace-nowrap text-text-muted', className)}
      {...props}
    />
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
