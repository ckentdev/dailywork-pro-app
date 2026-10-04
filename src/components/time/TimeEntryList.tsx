import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, Pencil, Play, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useUi } from '@/components/layout/ui-context'
import { ActorAvatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { useTimer } from '@/hooks/useTimer'
import { api, errorMessage } from '@/lib/api'
import type { TimeEntry } from '@/lib/types'
import { formatDuration, formatTime } from '@/lib/utils'
import { LogTimeDialog, type EditableEntry } from './LogTimeDialog'

/** Time entries grouped by day, with edit/delete/continue actions. */
export function TimeEntryList({ entries, showUser = false, canEdit }: { entries: TimeEntry[]; showUser?: boolean; canEdit: (entry: TimeEntry) => boolean }) {
  const queryClient = useQueryClient()
  const { openTask } = useUi()
  const timer = useTimer()
  const [editing, setEditing] = useState<EditableEntry | null>(null)
  const [deleting, setDeleting] = useState<TimeEntry | null>(null)

  const remove = useMutation({
    mutationFn: (entry: TimeEntry) => api.delete(`/time-entries/${entry.id}`),
    onSuccess: () => {
      for (const key of [['time-entries'], ['timer'], ['time-report'], ['dashboard'], ['my-day'], ['task']]) void queryClient.invalidateQueries({ queryKey: key })
      toast.success('Time entry deleted')
      setDeleting(null)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const groups = new Map<string, TimeEntry[]>()
  for (const entry of entries) {
    const d = new Date(entry.started_at)
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    groups.set(day, [...(groups.get(day) ?? []), entry])
  }

  return (
    <>
      {[...groups.entries()].map(([day, items]) => (
        <section key={day}>
          <header className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900">
            <span>{new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
            <span className="tabular-nums">{formatDuration(items.reduce((sum, e) => sum + e.duration_seconds, 0))}</span>
          </header>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {items.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 px-3 py-2">
                {showUser && entry.user && <ActorAvatar actor={entry.user} size="xs" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {entry.task ? (
                      <button type="button" onClick={() => openTask(entry.task!.id)} className="hover:underline">
                        <span className="mono-id mr-1.5 text-xs text-slate-500">{entry.task.key}</span>
                        {entry.task.title}
                      </button>
                    ) : (
                      (entry.description ?? <span className="text-slate-400">No description</span>)
                    )}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {entry.project ? `${entry.project.code} · ${entry.project.name}` : 'Internal'}
                    {entry.task && entry.description && ` · ${entry.description}`}
                  </p>
                </div>
                {!entry.is_billable && <Badge>Non-billable</Badge>}
                {entry.source !== 'manual' && entry.source !== 'timer' && <Badge>{entry.source}</Badge>}
                <span className="hidden w-28 text-right text-xs text-slate-500 tabular-nums sm:inline">
                  {formatTime(entry.started_at)} – {entry.ended_at ? formatTime(entry.ended_at) : 'now'}
                </span>
                <span className="w-16 text-right font-medium tabular-nums">{entry.is_running ? <span className="text-emerald-600">Running</span> : formatDuration(entry.duration_seconds)}</span>
                <DropdownMenu
                  trigger={
                    <Button size="icon" aria-label="Entry actions">
                      <MoreHorizontal />
                    </Button>
                  }
                >
                  {!timer.running && (entry.task || entry.project) && (
                    <MenuItem icon={<Play />} onSelect={() => void timer.start({ task_id: entry.task?.id, project_id: entry.project?.id, description: entry.description ?? undefined })}>
                      Continue
                    </MenuItem>
                  )}
                  {canEdit(entry) && !entry.is_running && (
                    <>
                      <MenuItem
                        icon={<Pencil />}
                        onSelect={() =>
                          setEditing({
                            id: entry.id,
                            task_id: entry.task?.id ?? null,
                            project_id: entry.project?.id ?? null,
                            started_at: entry.started_at,
                            ended_at: entry.ended_at!,
                            description: entry.description,
                            is_billable: entry.is_billable,
                          })
                        }
                      >
                        Edit
                      </MenuItem>
                      <MenuSeparator />
                      <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(entry)}>
                        Delete
                      </MenuItem>
                    </>
                  )}
                </DropdownMenu>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <LogTimeDialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)} entry={editing} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete time entry?"
        description={deleting ? `${formatDuration(deleting.duration_seconds)} on ${deleting.task?.key ?? deleting.project?.name ?? 'internal work'} will be removed.` : ''}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </>
  )
}
