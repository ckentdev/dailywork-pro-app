import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertOctagon, Check, ChevronLeft, ChevronRight, MoreHorizontal, Pause, Play, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useUi } from '@/components/layout/ui-context'
import { PriorityIcon, StatusBadge, StatusDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { DayPlanItem, MyDay, Task, TaskStatus } from '@/lib/types'
import { cn, dueLabel, formatDate, formatDuration, formatMinutes, shiftDate, todayIso } from '@/lib/utils'

const hm = (value: string | null) => (value ? value.slice(0, 5) : null)
const panelHeader = 'min-h-0 px-3 py-2'

export function MyDayPage() {
  const [params, setParams] = useSearchParams()
  const date = params.get('date') ?? todayIso()
  const isToday = date === todayIso()
  const queryClient = useQueryClient()
  const key = ['my-day', date]

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => api.get<MyDay>('/my-day', { date }),
  })

  const apply = (next: MyDay) => {
    queryClient.setQueryData(key, next)
    for (const k of [['dashboard'], ['timer'], ['tasks'], ['task']]) void queryClient.invalidateQueries({ queryKey: k })
  }

  const action = useMutation({
    mutationFn: ({ item, name, body }: { item: DayPlanItem; name: 'start' | 'pause' | 'complete' | 'block'; body?: Record<string, unknown> }) =>
      api.post<MyDay>(`/my-day/items/${item.id}/${name}`, body),
    onSuccess: apply,
    onError: (e) => toast.error(errorMessage(e)),
  })

  const removeItem = useMutation({
    mutationFn: (item: DayPlanItem) => api.delete(`/my-day/items/${item.id}`),
    onSuccess: () => void refetch(),
    onError: (e) => toast.error(errorMessage(e)),
  })

  const addItem = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post<MyDay>('/my-day/items', { ...body, date }),
    onSuccess: apply,
    onError: (e) => toast.error(errorMessage(e)),
  })

  const setDate = (next: string) => setParams(next === todayIso() ? {} : { date: next })

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        title="My Daily Progress"
        meta={new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        actions={
          <div className="flex items-center gap-1">
            <Button size="icon" onClick={() => setDate(shiftDate(date, -1))} aria-label="Previous day">
              <ChevronLeft />
            </Button>
            <Button size="sm" onClick={() => setDate(todayIso())} disabled={isToday}>
              Today
            </Button>
            <Button size="icon" onClick={() => setDate(shiftDate(date, 1))} aria-label="Next day">
              <ChevronRight />
            </Button>
          </div>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <PageLoader />
      ) : (
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="flex flex-col gap-3 lg:col-span-2">
            <ProgressSummary summary={data.summary} />
            <Card className="flex grow flex-col">
              <CardHeader className={panelHeader} title="Plan" meta={data.items.length || undefined} />
              <div className="grow">
                {data.items.length === 0 ? (
                  <p className="px-3 py-8 text-center text-sm text-text-muted">
                    Nothing planned{isToday ? ' for today' : ''}. Add a task from the suggestions, or write an item below.
                  </p>
                ) : (
                  <ol className="divide-y divide-border">
                    {data.items.map((item) => (
                      <PlanItem
                        key={item.id}
                        item={item}
                        busy={action.isPending && action.variables?.item.id === item.id}
                        onAction={(name, body) => action.mutate({ item, name, body })}
                        onRemove={() => removeItem.mutate(item)}
                      />
                    ))}
                  </ol>
                )}
              </div>
              <AddItemForm onAdd={(body) => addItem.mutateAsync(body)} pending={addItem.isPending} />
            </Card>
          </div>

          <div className="flex flex-col gap-3 self-start">
            <Suggestions tasks={data.suggestions} plannedTaskIds={data.items.map((i) => i.task?.id).filter(Boolean) as number[]} onAdd={(task) => addItem.mutate({ task_id: task.id })} />
            <NotesCard key={date} date={date} notes={data.notes} onSaved={apply} />
          </div>
        </div>
      )}
    </Page>
  )
}

function ProgressSummary({ summary }: { summary: MyDay['summary'] }) {
  const total = summary.planned_items
  const done = summary.done_items
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  const metrics = [
    { label: 'Done', value: total > 0 ? `${done}/${total}` : '0' },
    { label: 'Planned', value: formatMinutes(summary.planned_minutes) },
    { label: 'Logged', value: formatDuration(summary.logged_seconds) },
    { label: 'Completed', value: String(summary.tasks_completed) },
  ]

  return (
    <Card>
      <CardHeader
        className={panelHeader}
        title="Progress"
        meta={summary.blocked_items ? `${summary.blocked_items} blocked` : undefined}
      />
      <div className="px-3 py-3">
        <div className="mb-1 flex items-center justify-between text-xs text-text-muted">
          <span>{total > 0 ? `${percent}% of the plan` : 'Nothing planned yet'}</span>
          <span className="tabular-nums">{total > 0 ? `${done} of ${total}` : '—'}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-border" role="img" aria-label={`${done} of ${total} planned items done`}>
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {metrics.map((metric) => (
            <div key={metric.label} className="min-w-0">
              <p className="text-xs text-text-muted">{metric.label}</p>
              <p className="text-base font-semibold tabular-nums">{metric.value}</p>
            </div>
          ))}
        </div>
      </div>
    </Card>
  )
}

function PlanItem({
  item,
  busy,
  onAction,
  onRemove,
}: {
  item: DayPlanItem
  busy: boolean
  onAction: (name: 'start' | 'pause' | 'complete' | 'block', body?: Record<string, unknown>) => void
  onRemove: () => void
}) {
  const { openTask } = useUi()
  const [blocking, setBlocking] = useState(false)
  const [reason, setReason] = useState('')
  const done = item.status === 'done'
  const title = item.task?.title ?? item.title ?? 'Untitled'
  const time = hm(item.start_time) ? `${hm(item.start_time)}${hm(item.end_time) ? `–${hm(item.end_time)}` : ''}` : null

  const completeWith = (status?: TaskStatus) => onAction('complete', status ? { task_status: status } : undefined)

  return (
    <li className={cn('flex items-center gap-3 px-3 py-2', item.status === 'in_progress' && 'bg-primary-subtle')}>
      <button
        type="button"
        onClick={() => !done && completeWith()}
        disabled={done || busy}
        aria-label={done ? 'Done' : 'Mark done'}
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-full border',
          done ? 'border-primary bg-primary text-on-primary' : 'border-border hover:border-text-muted',
        )}
      >
        {done && <Check className="size-3" strokeWidth={3} />}
      </button>
      <span className="hidden w-24 shrink-0 text-xs text-text-muted tabular-nums sm:inline">{time ?? 'Open'}</span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          {item.task ? (
            <button type="button" onClick={() => openTask(item.task!.id)} className={cn('min-w-0 truncate text-left hover:underline', done && 'text-text-muted line-through')}>
              <span className="mono-id mr-1.5 text-xs text-text-muted">{item.task.key}</span>
              {title}
            </button>
          ) : (
            <span className={cn('min-w-0 truncate', done && 'text-text-muted line-through')}>{title}</span>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-text-muted">
          <span className="tabular-nums sm:hidden">{time ?? 'Open'}</span>
          {item.task && <StatusBadge status={item.task.status} />}
          {item.task?.project && <span className="truncate">{item.task.project.name}</span>}
          {item.status === 'paused' && <span className="text-warning">Paused</span>}
          {item.status === 'in_progress' && <span className="text-primary">Working now</span>}
          {item.blocker && <span className="text-danger">Blocked: {item.blocker}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {!done &&
          (item.status === 'in_progress' ? (
            <Button size="xs" onClick={() => onAction('pause')} loading={busy}>
              <Pause /> Pause
            </Button>
          ) : (
            <Button size="xs" onClick={() => onAction('start')} loading={busy}>
              <Play /> Start
            </Button>
          ))}
        <DropdownMenu
          trigger={
            <Button size="icon" aria-label="Item actions">
              <MoreHorizontal />
            </Button>
          }
        >
          {!done && <MenuItem icon={<Check />} onSelect={() => completeWith()}>Mark done</MenuItem>}
          {!done && item.task && (
            <>
              <MenuItem onSelect={() => completeWith('for_review')}>Done · send for review</MenuItem>
              <MenuItem onSelect={() => completeWith('completed')}>Done · complete task</MenuItem>
              <MenuItem icon={<AlertOctagon />} onSelect={() => setBlocking(true)}>
                Report blocker
              </MenuItem>
            </>
          )}
          <MenuSeparator />
          <MenuItem icon={<Trash2 />} danger onSelect={onRemove}>
            Remove from day
          </MenuItem>
        </DropdownMenu>
      </div>
      <Dialog
        open={blocking}
        onOpenChange={setBlocking}
        title="What's blocking you?"
        size="sm"
        footer={
          <>
            <Button onClick={() => setBlocking(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!reason.trim()}
              onClick={() => {
                onAction('block', { reason: reason.trim() })
                setBlocking(false)
                setReason('')
              }}
            >
              Mark blocked
            </Button>
          </>
        }
      >
        <Field label="Reason" hint="The task moves to Blocked and the reason is visible to the team.">
          {(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus placeholder="Waiting for API credentials from client" />}
        </Field>
      </Dialog>
    </li>
  )
}

function AddItemForm({ onAdd, pending }: { onAdd: (body: Record<string, unknown>) => Promise<unknown>; pending: boolean }) {
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')

  return (
    <form
      className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (!title.trim()) return
        void onAdd({ title: title.trim(), start_time: start || null, end_time: end || null }).then(() => {
          setTitle('')
          setStart('')
          setEnd('')
        })
      }}
    >
      <Plus className="size-3.5 text-text-muted" />
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add an item, e.g. Client call" className="min-w-40 flex-1 border-transparent shadow-none dark:border-transparent" aria-label="New plan item" />
      <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="w-28" aria-label="Start time" />
      <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="w-28" aria-label="End time" />
      <Button type="submit" size="sm" disabled={!title.trim()} loading={pending}>
        Add
      </Button>
    </form>
  )
}

function Suggestions({ tasks, plannedTaskIds, onAdd }: { tasks: Task[]; plannedTaskIds: number[]; onAdd: (task: Task) => void }) {
  const visible = tasks.filter((t) => !plannedTaskIds.includes(t.id))
  return (
    <Card>
      <CardHeader className={panelHeader} title="Suggested" meta="Due, overdue, or in progress" />
      {visible.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-text-muted">No suggestions.</p>
      ) : (
        <ul className="divide-y divide-border">
          {visible.map((task) => (
            <li key={task.id} className="flex items-center gap-2 px-3 py-2">
              <StatusDot status={task.status} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{task.title}</p>
                <p className="flex items-center gap-1.5 text-xs text-text-muted">
                  <span className="mono-id">{task.key}</span>
                  <PriorityIcon priority={task.priority} className="size-3" />
                  {task.due_date && <span className={task.is_overdue ? 'text-danger' : ''}>{dueLabel(task.due_date)}</span>}
                </p>
              </div>
              <Button size="xs" onClick={() => onAdd(task)} aria-label={`Plan ${task.key}`}>
                <Plus /> Plan
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function NotesCard({ date, notes, onSaved }: { date: string; notes: string | null; onSaved: (day: MyDay) => void }) {
  const [value, setValue] = useState(notes ?? '')
  const save = useMutation({
    mutationFn: () => api.put<MyDay>('/my-day/notes', { date, notes: value || null }),
    onSuccess: (day) => {
      onSaved(day)
      toast.success('Notes saved')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const dirty = value !== (notes ?? '')

  return (
    <Card>
      <CardHeader className={panelHeader} title="Notes" meta={formatDate(date)} />
      <div className="space-y-2 p-3">
        <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={6} placeholder="Standup notes, reminders, what you finished…" aria-label="Day notes" />
        <div className="flex justify-end">
          <Button size="sm" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
            Save notes
          </Button>
        </div>
      </div>
    </Card>
  )
}
