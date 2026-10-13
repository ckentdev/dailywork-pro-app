import { CheckSquare, ChevronDown, ChevronRight, GitBranch, MessageSquare } from 'lucide-react'
import { Fragment, type ReactNode, useState } from 'react'
import { useUi } from '@/components/layout/ui-context'
import { AvatarStack } from '@/components/ui/avatar'
import { PriorityIcon, StatusBadge, StatusDot } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/feedback'
import { Table, Td, Th, Tr } from '@/components/ui/page'
import { Tooltip } from '@/components/ui/menu'
import type { Task } from '@/lib/types'
import { cn, dueLabel, formatMinutes } from '@/lib/utils'
import { AssigneeSummary, taskAssignees } from './AssigneePicker'
import { TaskStatusMenu } from './TaskStatusMenu'

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 }

function DueText({ task }: { task: Task }) {
  if (!task.due_date) return <span className="text-slate-400">—</span>
  return <span className={cn('whitespace-nowrap tabular-nums', task.is_overdue ? 'font-medium text-red-600' : 'text-slate-600 dark:text-slate-400')}>{dueLabel(task.due_date)}</span>
}

function Counters({ task }: { task: Task }) {
  const items: { icon: ReactNode; label: string; text: string }[] = []
  if (task.subtasks_count) items.push({ icon: <GitBranch />, label: 'Subtasks', text: `${task.subtasks_done_count ?? 0}/${task.subtasks_count}` })
  if (task.checklist_count) items.push({ icon: <CheckSquare />, label: 'Checklist', text: `${task.checklist_done_count ?? 0}/${task.checklist_count}` })
  if (task.comments_count) items.push({ icon: <MessageSquare />, label: 'Comments', text: String(task.comments_count) })
  if (items.length === 0) return null
  return (
    <span className="flex shrink-0 items-center gap-2 text-xs text-slate-400 [&_svg]:size-3">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-0.5" title={item.label}>
          {item.icon}
          {item.text}
        </span>
      ))}
    </span>
  )
}

/** Dense one-line task row for dashboard and summary lists. */
export function TaskRow({ task, showProject = true, trailing }: { task: Task; showProject?: boolean; trailing?: ReactNode }) {
  const { openTask } = useUi()
  return (
    <li>
      <button type="button" onClick={() => openTask(task.id)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-surface-hover">
        <StatusDot status={task.status} />
        <span className="mono-id w-24 shrink-0 truncate text-xs text-text-muted">{task.key}</span>
        <span className="min-w-0 flex-1 truncate">{task.title}</span>
        {task.module && <span className="hidden max-w-36 truncate text-xs text-text-muted sm:inline">{task.feature ? `${task.module.name} · ${task.feature.name}` : task.module.name}</span>}
        {showProject && task.project && <span className="hidden max-w-36 truncate text-xs text-text-muted md:inline">{task.project.name}</span>}
        <PriorityIcon priority={task.priority} />
        <span className="w-20 text-right text-xs">
          <DueText task={task} />
        </span>
        {taskAssignees(task).length ? <AvatarStack actors={taskAssignees(task)} size="xs" max={3} /> : <span className="size-5" />}
        {trailing}
      </button>
    </li>
  )
}

export function TaskRows({ tasks, showProject, empty = 'Nothing here' }: { tasks: Task[]; showProject?: boolean; empty?: string }) {
  if (tasks.length === 0) return <p className="px-3 py-6 text-center text-sm text-text-muted">{empty}</p>
  return (
    <ul className="divide-y divide-border">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} showProject={showProject} />
      ))}
    </ul>
  )
}

function placementLabel(task: Task) {
  const moduleName = task.module?.name ?? 'No module'
  const featureName = task.feature?.name ?? 'No feature'
  return `${moduleName} · ${featureName}`
}

function TaskTableRow({ task, showProject, nested, child, expanded, onToggle }: { task: Task; showProject: boolean; nested: boolean; child?: boolean; expanded?: boolean; onToggle?: () => void }) {
  const { openTask } = useUi()
  const subtasks = task.subtasks ?? []
  const placement = placementLabel(task)

  return (
    <Tr onClick={() => openTask(task.id)} className={child ? 'bg-canvas' : undefined} data-sort-child={child || undefined}>
      <Td className="mono-id text-xs whitespace-nowrap text-slate-500">
        <span className={cn('inline-flex items-center gap-1', child && 'pl-6')}>
          {nested && !child && (
            subtasks.length > 0 ? (
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={expanded ? 'Hide subtasks' : 'Show subtasks'}
                className="inline-flex size-5 shrink-0 items-center justify-center rounded text-text-muted hover:bg-surface-hover hover:text-text"
                onClick={(event) => {
                  event.stopPropagation()
                  onToggle?.()
                }}
              >
                {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
              </button>
            ) : (
              <span className="inline-block size-5 shrink-0" />
            )
          )}
          {task.key}
        </span>
      </Td>
      <Td className="max-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="min-w-0 truncate">{task.title}</span>
            {task.parent && !child && <span className="shrink-0 text-xs text-text-muted">↳ {task.parent.key}</span>}
            <Counters task={task} />
          </div>
          <p className="mt-0.5 text-xs text-text-muted">{placement}</p>
        </div>
      </Td>
      {showProject && <Td className="hidden max-w-44 truncate text-slate-600 lg:table-cell dark:text-slate-400">{task.project?.name ?? '—'}</Td>}
      <Td onClick={(event) => event.stopPropagation()}>
        {task.abilities?.edit ? <TaskStatusMenu task={task} /> : <StatusBadge status={task.status} />}
      </Td>
      <Td className="hidden md:table-cell" data-sort-value={PRIORITY_RANK[task.priority] ?? 9}>
        <Tooltip content={`${task.priority} priority`}>
          <span className="inline-flex">
            <PriorityIcon priority={task.priority} />
          </span>
        </Tooltip>
      </Td>
      <Td className="hidden max-w-40 md:table-cell">
        <AssigneeSummary actors={taskAssignees(task)} />
      </Td>
      <Td className="text-xs" data-sort-value={task.due_date ?? ''}>
        <DueText task={task} />
      </Td>
      <Td className="hidden text-right text-xs whitespace-nowrap text-slate-500 tabular-nums xl:table-cell">
        {formatMinutes(task.estimate_minutes)} / {formatMinutes(task.actual_minutes)}
      </Td>
    </Tr>
  )
}

/** Full task table used by the Tasks page and project task lists. */
export function TaskTable({ tasks, showProject = true, emptyTitle = 'No tasks', emptyHint, emptyAction }: { tasks: Task[]; showProject?: boolean; emptyTitle?: string; emptyHint?: ReactNode; emptyAction?: ReactNode }) {
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const nested = tasks.some((task) => (task.subtasks?.length ?? 0) > 0)

  if (tasks.length === 0) return <EmptyState title={emptyTitle} hint={emptyHint} action={emptyAction} />

  return (
    <Table>
      <thead>
        <tr>
          <Th className="w-28">Key</Th>
          <Th>Title</Th>
          {showProject && <Th className="hidden lg:table-cell">Project</Th>}
          <Th className="w-36">Status</Th>
          <Th className="hidden w-8 md:table-cell" aria-label="Priority" sortable />
          <Th className="hidden w-40 md:table-cell">Assignee</Th>
          <Th className="w-24">Due</Th>
          <Th className="hidden w-28 text-right xl:table-cell">Est / Actual</Th>
        </tr>
      </thead>
      <tbody>
        {tasks.map((task) => {
          const open = Boolean(expanded[task.id])
          const subtasks = task.subtasks ?? []
          return (
            <Fragment key={task.id}>
              <TaskTableRow
                task={task}
                showProject={showProject}
                nested={nested}
                expanded={open}
                onToggle={() => setExpanded((current) => ({ ...current, [task.id]: !current[task.id] }))}
              />
              {open && subtasks.map((subtask) => (
                <TaskTableRow key={subtask.id} task={subtask} showProject={showProject} nested={nested} child />
              ))}
            </Fragment>
          )
        })}
      </tbody>
    </Table>
  )
}
