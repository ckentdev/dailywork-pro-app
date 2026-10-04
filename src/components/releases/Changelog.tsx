import { Badge } from '@/components/ui/badge'
import { CHANGELOG_TYPES } from '@/lib/constants'
import type { ChangelogEntry } from '@/lib/types'

/** Read-only changelog grouped by type, in the order Added, Improved, Fixed, Removed, Security. */
export function ChangelogView({ entries }: { entries: ChangelogEntry[] }) {
  if (entries.length === 0) return <p className="text-sm text-slate-400">No changes listed.</p>
  return (
    <div className="space-y-3">
      {CHANGELOG_TYPES.map((type) => {
        const items = entries.filter((entry) => entry.type === type.value)
        if (items.length === 0) return null
        return (
          <section key={type.value}>
            <Badge tone={type.tone}>{type.label}</Badge>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
              {items.map((entry) => (
                <li key={entry.id}>{entry.body}</li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
