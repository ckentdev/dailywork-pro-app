import type { TestRunSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

const segments: { key: keyof TestRunSummary; className: string; label: string }[] = [
  { key: 'passed', className: 'bg-emerald-500', label: 'passed' },
  { key: 'failed', className: 'bg-red-500', label: 'failed' },
  { key: 'blocked', className: 'bg-amber-400', label: 'blocked' },
  { key: 'skipped', className: 'bg-slate-300 dark:bg-slate-600', label: 'skipped' },
]

/** Stacked pass/fail bar for a test run. Pending results show as the empty track. */
export function RunSummaryBar({ summary, className, showLabel = true }: { summary: TestRunSummary; className?: string; showLabel?: boolean }) {
  const title = segments
    .filter((s) => summary[s.key])
    .map((s) => `${summary[s.key]} ${s.label}`)
    .concat(summary.pending ? [`${summary.pending} not run`] : [])
    .join(', ')

  return (
    <span className={cn('flex items-center gap-2', className)} title={title}>
      <span className="flex h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        {summary.total > 0 &&
          segments.map((s) => {
            const value = Number(summary[s.key]) || 0
            return value ? <span key={s.key} className={s.className} style={{ width: `${(value / summary.total) * 100}%` }} /> : null
          })}
      </span>
      {showLabel && <span className="text-xs text-slate-600 tabular-nums dark:text-slate-400">{summary.pass_rate === null ? '—' : `${summary.pass_rate}%`}</span>}
    </span>
  )
}
