import { Popover as PopoverPrimitive } from 'radix-ui'
import { ChevronDown, Search, Star } from 'lucide-react'
import { useMemo, useState } from 'react'
import { ActorAvatar, ActorName, AvatarStack } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Checkbox, Input } from '@/components/ui/form'
import type { Actor, Task, TaskSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface AssigneeOption {
  actor: Actor
  hint?: string
  disabled?: boolean
}

export const actorKey = (actor: Pick<Actor, 'type' | 'id'>) => `${actor.type}:${actor.id}`

/** Everyone on the task, primary first. Older payloads only carry the single `assignee`. */
export function taskAssignees(task: Pick<Task | TaskSummary, 'assignee' | 'assignees'>): Actor[] {
  if (task.assignees?.length) return task.assignees
  return task.assignee ? [task.assignee] : []
}

export function AssigneeSummary({ actors, fallback = 'Unassigned', size = 'xs' }: { actors: Actor[]; fallback?: string; size?: 'xs' | 'sm' }) {
  if (actors.length <= 1) return <ActorName actor={actors[0]} fallback={fallback} size={size} />
  const label = actors.length === 2 ? `${actors[0].name}, ${actors[1].name}` : `${actors[0].name} +${actors.length - 1}`
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5" title={actors.map((actor) => actor.name).join(', ')}>
      <AvatarStack actors={actors} size={size} max={3} />
      <span className="truncate">{label}</span>
    </span>
  )
}

export function AssigneePicker({
  value,
  onChange,
  options,
  selected = [],
  id,
  className,
  placeholder = 'Unassigned',
  'aria-label': ariaLabel,
}: {
  /** Assignee keys such as "user:12"; the first one is the primary assignee. */
  value: string[]
  onChange: (next: string[]) => void
  options: AssigneeOption[]
  /** Current assignees, so people who left the project still show by name. */
  selected?: Actor[]
  id?: string
  className?: string
  placeholder?: string
  'aria-label'?: string
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string[]>(value)
  const [search, setSearch] = useState('')

  const all = useMemo(() => {
    const known = new Map(options.map((option) => [actorKey(option.actor), option]))
    for (const actor of selected) if (!known.has(actorKey(actor))) known.set(actorKey(actor), { actor, hint: 'Not on this project' })
    return [...known.values()]
  }, [options, selected])

  const current = open ? draft : value
  const byKey = new Map(all.map((option) => [actorKey(option.actor), option.actor]))
  const chosen = current.map((key) => byKey.get(key)).filter((actor): actor is Actor => Boolean(actor))
  const term = search.trim().toLowerCase()
  const visible = term ? all.filter((option) => option.actor.name.toLowerCase().includes(term)) : all

  const toggle = (key: string, on: boolean) => setDraft((keys) => (on ? [...keys.filter((k) => k !== key), key] : keys.filter((k) => k !== key)))
  const makePrimary = (key: string) => setDraft((keys) => [key, ...keys.filter((k) => k !== key)])

  const changeOpen = (next: boolean) => {
    if (next) {
      setDraft(value)
      setSearch('')
    } else if (draft.join(',') !== value.join(',')) {
      onChange(draft)
    }
    setOpen(next)
  }

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={changeOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          id={id}
          aria-label={ariaLabel ?? (id ? undefined : 'Assignees')}
          className={cn(
            'flex h-control w-full min-w-0 items-center gap-2 rounded-md border border-border bg-surface px-3 text-left text-body-md text-text transition-colors hover:border-text-muted focus:border-primary focus:outline-2 focus:outline-offset-2 focus:outline-primary max-md:h-control-mobile',
            className,
          )}
        >
          <span className="min-w-0 flex-1 truncate">
            <AssigneeSummary actors={chosen} fallback={placeholder} />
          </span>
          <ChevronDown className="size-4 shrink-0 text-text-muted" aria-hidden />
        </button>
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          className="z-50 w-80 max-w-[calc(100vw-2rem)] rounded-md border border-border bg-surface shadow-md data-[state=open]:animate-fade"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
            <span className="text-xs font-medium text-text-muted">
              {draft.length ? `${draft.length} assigned · first is primary` : 'Choose one or more people'}
            </span>
            {draft.length > 0 && (
              <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setDraft([])}>
                Clear
              </button>
            )}
          </div>
          {all.length > 6 && (
            <div className="relative border-b border-border p-2">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-3.5 -translate-y-1/2 text-text-muted" aria-hidden />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search people…" className="h-8 pl-7 text-sm" autoFocus />
            </div>
          )}
          <ul className="max-h-72 overflow-y-auto p-1" aria-label="People">
            {visible.length === 0 && <li className="px-2 py-3 text-center text-sm text-text-muted">No one matches “{search}”.</li>}
            {visible.map((option) => {
              const key = actorKey(option.actor)
              const index = draft.indexOf(key)
              const isSelected = index >= 0
              const id = `assignee-${key.replace(':', '-')}`
              return (
                <li key={key} className={cn('group flex items-center gap-2 rounded-sm px-2 py-1.5', !option.disabled && 'hover:bg-surface-hover')}>
                  <label htmlFor={id} className={cn('flex min-w-0 flex-1 items-center gap-2', option.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer')}>
                    <Checkbox id={id} checked={isSelected} disabled={option.disabled && !isSelected} onCheckedChange={(on) => toggle(key, on)} />
                    <ActorAvatar actor={option.actor} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-text">
                        {option.actor.name}
                        {option.actor.type === 'ai_agent' && <span className="ml-1 rounded-sm bg-slate-100 px-1 text-[10px] font-medium text-slate-500 uppercase dark:bg-slate-800">AI</span>}
                      </span>
                      {option.hint && <span className="block truncate text-xs text-text-muted">{option.hint}</span>}
                    </span>
                  </label>
                  {index === 0 ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-subtle px-2 py-0.5 text-[11px] font-medium text-primary">
                      <Star className="size-3" aria-hidden />
                      Primary
                    </span>
                  ) : (
                    isSelected && (
                      <button
                        type="button"
                        className="shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-medium text-text-muted opacity-0 group-hover:opacity-100 hover:text-primary focus-visible:opacity-100"
                        onClick={() => makePrimary(key)}
                      >
                        Make primary
                      </button>
                    )
                  )}
                </li>
              )
            })}
          </ul>
          <div className="flex justify-end border-t border-border px-3 py-2">
            <Button size="sm" variant="primary" onClick={() => changeOpen(false)}>
              Done
            </Button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
