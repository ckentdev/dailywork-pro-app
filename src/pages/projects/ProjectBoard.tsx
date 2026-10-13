import { DndContext, DragOverlay, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useUi } from '@/components/layout/ui-context'
import { taskAssignees } from '@/components/tasks/AssigneePicker'
import { AvatarStack } from '@/components/ui/avatar'
import { PriorityIcon, StatusDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, SearchInput } from '@/components/ui/form'
import { useTaskMutations } from '@/hooks/useTaskMutations'
import { api } from '@/lib/api'
import { KANBAN_COLUMNS, TASK_STATUS_LABEL } from '@/lib/constants'
import type { Resource, Task, TaskStatus } from '@/lib/types'
import { cn, dueLabel } from '@/lib/utils'
import { useProject } from './ProjectLayout'

interface PendingMove {
  task: Task
  status: TaskStatus
  position: number
}

export function ProjectBoard() {
  const { project } = useProject()
  const { openNewTask } = useUi()
  const queryClient = useQueryClient()
  const { changeStatus } = useTaskMutations()
  const [search, setSearch] = useState('')
  const [hideEmpty, setHideEmpty] = useState(false)
  const [dragging, setDragging] = useState<Task | null>(null)
  const [blocking, setBlocking] = useState<PendingMove | null>(null)
  const [reason, setReason] = useState('')
  const key = ['tasks', 'board', project.id]

  const { data: tasks, isLoading, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => api.get<Resource<Task[]>>('/tasks', { project_id: project.id, sort: 'position', include_done: 1, limit: 1000 }).then((r) => r.data),
  })

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor))

  const columns = useMemo(() => {
    const groups = new Map<TaskStatus, Task[]>(KANBAN_COLUMNS.map((s) => [s, []]))
    const term = search.trim().toLowerCase()
    for (const task of tasks ?? []) {
      if (term && !`${task.key} ${task.title}`.toLowerCase().includes(term)) continue
      const column = groups.has(task.status) ? task.status : 'completed'
      groups.get(column)!.push(task)
    }
    for (const list of groups.values()) list.sort((a, b) => a.position - b.position || a.id - b.id)
    return groups
  }, [tasks, search])

  const commit = ({ task, status, position }: PendingMove, blockedReason?: string) => {
    queryClient.setQueryData<Task[]>(key, (current) =>
      current?.map((t) => {
        if (t.id === task.id) return { ...t, status, position }
        if (t.status === status && t.position >= position) return { ...t, position: t.position + 1 }
        return t
      }),
    )
    changeStatus.mutate(
      { id: task.id, status, position, blocked_reason: blockedReason },
      { onError: () => void queryClient.invalidateQueries({ queryKey: key }) },
    )
  }

  const onDragStart = (event: DragStartEvent) => setDragging((event.active.data.current?.task as Task) ?? null)

  const onDragEnd = (event: DragEndEvent) => {
    setDragging(null)
    const task = event.active.data.current?.task as Task | undefined
    const over = event.over?.data.current as { status: TaskStatus; task?: Task } | undefined
    if (!task || !over) return

    const targetList = columns.get(over.status) ?? []
    let position: number
    if (over.task) {
      if (over.task.id === task.id) return
      position = over.task.position
    } else {
      const last = targetList.filter((t) => t.id !== task.id).at(-1)
      position = last ? last.position + 1 : 0
    }
    if (over.status === task.status && position === task.position) return

    const move = { task, status: over.status, position }
    if (over.status === 'blocked' && task.status !== 'blocked') {
      setReason('')
      setBlocking(move)
      return
    }
    commit(move)
  }

  if (isLoading) return <PageLoader />
  if (error || !tasks) return <ErrorState error={error} onRetry={() => void refetch()} />

  const visibleColumns = KANBAN_COLUMNS.filter((status) => !hideEmpty || (columns.get(status)?.length ?? 0) > 0)
  const canCreate = Boolean(project.abilities['tasks.create'])

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Filter cards…" className="w-56" />
        <label className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
          <Checkbox checked={hideEmpty} onCheckedChange={setHideEmpty} />
          Hide empty columns
        </label>
        <span className="text-xs text-slate-500">Drag cards between columns to change status.</span>
        {canCreate && (
          <Button variant="primary" size="sm" className="ml-auto" onClick={() => openNewTask({ project_id: project.id })}>
            <Plus /> New task
          </Button>
        )}
      </div>
      <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-4 md:-mx-6 md:px-6 scrollbar-thin">
          {visibleColumns.map((status) => (
            <Column key={status} status={status} tasks={columns.get(status) ?? []} onAdd={canCreate ? () => openNewTask({ project_id: project.id, status }) : undefined} />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{dragging && <CardBody task={dragging} className="w-64 rotate-1 shadow-lg" />}</DragOverlay>
      </DndContext>

      <Dialog
        open={Boolean(blocking)}
        onOpenChange={(open) => !open && setBlocking(null)}
        title={`Block ${blocking?.task.key}`}
        size="sm"
        footer={
          <>
            <Button onClick={() => setBlocking(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!reason.trim()}
              onClick={() => {
                if (blocking) commit(blocking, reason.trim())
                setBlocking(null)
              }}
            >
              Mark blocked
            </Button>
          </>
        }
      >
        <Field label="What's blocking this task?">{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus placeholder="Waiting for client content" />}</Field>
      </Dialog>
    </>
  )
}

function Column({ status, tasks, onAdd }: { status: TaskStatus; tasks: Task[]; onAdd?: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `column:${status}`, data: { status } })
  return (
    <section ref={setNodeRef} className={cn('flex w-64 shrink-0 flex-col rounded-md border border-transparent bg-slate-100/70 dark:bg-slate-900/60', isOver && 'border-slate-300 dark:border-slate-700')} aria-label={TASK_STATUS_LABEL[status]}>
      <header className="flex h-9 items-center gap-2 px-2.5">
        <StatusDot status={status} />
        <h3 className="text-xs font-semibold">{TASK_STATUS_LABEL[status]}</h3>
        <span className="text-xs text-slate-500 tabular-nums">{tasks.length}</span>
        {onAdd && (
          <button type="button" onClick={onAdd} className="ml-auto rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800" aria-label={`Add task to ${TASK_STATUS_LABEL[status]}`}>
            <Plus className="size-3.5" />
          </button>
        )}
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-1.5 px-1.5 pb-1.5">
        {tasks.map((task) => (
          <DraggableCard key={task.id} task={task} />
        ))}
      </div>
    </section>
  )
}

function DraggableCard({ task }: { task: Task }) {
  const { openTask } = useUi()
  const canDrag = Boolean(task.abilities.edit)
  const drag = useDraggable({ id: `task:${task.id}`, data: { task }, disabled: !canDrag })
  const drop = useDroppable({ id: `drop:${task.id}`, data: { status: KANBAN_COLUMNS.includes(task.status) ? task.status : 'completed', task } })

  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node)
        drop.setNodeRef(node)
      }}
      {...drag.attributes}
      {...drag.listeners}
      onClick={() => openTask(task.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') openTask(task.id)
        drag.listeners?.onKeyDown?.(event)
      }}
      className={cn('relative', drag.isDragging && 'opacity-40', canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer')}
    >
      {drop.isOver && !drag.isDragging && <span className="absolute -top-1 right-0 left-0 h-0.5 rounded bg-accent-600" />}
      <CardBody task={task} />
    </div>
  )
}

function CardBody({ task, className }: { task: Task; className?: string }) {
  return (
    <article className={cn('rounded border border-slate-200 bg-white p-2 text-sm hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700', className)}>
      <p className="line-clamp-3 leading-snug">{task.title}</p>
      {task.status === 'blocked' && task.blocked_reason && <p className="mt-1 line-clamp-2 text-xs text-red-600">{task.blocked_reason}</p>}
      <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
        <span className="mono-id">{task.key}</span>
        <PriorityIcon priority={task.priority} className="size-3" />
        {task.module && <span className="truncate">{task.module.name}</span>}
        {task.due_date && <span className={cn('ml-auto whitespace-nowrap', task.is_overdue && 'font-medium text-red-600')}>{dueLabel(task.due_date)}</span>}
        {taskAssignees(task).length > 0 && (
          <span className={task.due_date ? '' : 'ml-auto'}>
            <AvatarStack actors={taskAssignees(task)} size="xs" max={3} />
          </span>
        )}
      </div>
    </article>
  )
}
