import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertOctagon, Bug, CheckSquare, Clock, Link2, MoreHorizontal, Pencil, Play, Plus, Square, Trash2, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { useUi } from '@/components/layout/ui-context'
import { ActorName } from '@/components/ui/avatar'
import { Badge, StatusDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader, Saving } from '@/components/ui/feedback'
import { Checkbox, Input, Select, TagInput, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, Tabs } from '@/components/ui/menu'
import { useProjectMembers } from '@/hooks/useData'
import { useTaskMutations } from '@/hooks/useTaskMutations'
import { useTimer } from '@/hooks/useTimer'
import { api, errorMessage } from '@/lib/api'
import { PRIORITIES } from '@/lib/constants'
import type { Activity, Resource, Task, TaskSummary, TimeEntry } from '@/lib/types'
import { cn, formatDate, formatDateTime, formatDuration, formatMinutes } from '@/lib/utils'
import { CommentThread } from '@/components/comments/CommentThread'
import { Attachments } from '@/components/files/Attachments'
import { RelatedDiagrams } from '@/components/diagrams/RelatedDiagrams'
import { IssueFormDialog } from '@/components/issues/IssueFormDialog'
import { AssigneePicker, AssigneeSummary, actorKey, taskAssignees } from './AssigneePicker'
import { RequirementLinks } from './RequirementLinks'
import { TaskStatusMenu } from './TaskStatusMenu'

export function useTask(taskId: number | null) {
  return useQuery({
    queryKey: ['task', taskId],
    queryFn: () => api.get<Resource<Task>>(`/tasks/${taskId}`),
    enabled: Boolean(taskId),
    select: (response) => response.data,
  })
}

export function TaskDetail({ taskId, onDeleted }: { taskId: number; onDeleted?: () => void }) {
  const { data: task, isLoading, error, refetch } = useTask(taskId)

  if (isLoading) return <PageLoader />
  if (error || !task) return <ErrorState error={error} onRetry={() => void refetch()} />

  return <TaskDetailBody task={task} onDeleted={onDeleted} />
}

function TaskDetailBody({ task, onDeleted }: { task: Task; onDeleted?: () => void }) {
  const session = useSession()
  const { update, remove } = useTaskMutations()
  const { openNewTask, openTask, openLogTime } = useUi()
  const timer = useTimer()
  const [editingTitle, setEditingTitle] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [editingDescription, setEditingDescription] = useState(false)
  const [description, setDescription] = useState(task.description ?? '')
  const [panel, setPanel] = useState('details')
  const [tab, setTab] = useState('comments')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [reportingBug, setReportingBug] = useState(false)
  const { can } = useAuth()
  const canReportBug = can('issues.create') && Boolean(task.project)
  const canEdit = Boolean(task.abilities.edit)
  const canAssign = Boolean(task.abilities.assign)
  const internal = !session.is_external
  const projectId = task.project?.id ?? null
  const { data: modules = [] } = useQuery({
    queryKey: ['project-modules', projectId],
    queryFn: () => api.get<Resource<{ id: number; name: string; features?: { id: number; name: string }[] }[]>>(`/projects/${projectId}/modules`).then((response) => response.data),
    enabled: Boolean(projectId),
  })
  const placementTicket = useRef(0)
  const [placement, setPlacement] = useState<{ field: 'module' | 'feature'; moduleId: string; featureId: string } | null>(null)
  const selectedModuleId = placement?.moduleId ?? (task.module ? String(task.module.id) : '')
  const selectedFeatureId = placement?.featureId ?? (task.feature ? String(task.feature.id) : '')
  const moduleFeatures = modules.find((module) => String(module.id) === selectedModuleId)?.features ?? []
  const save = (patch: Record<string, unknown>) => update.mutate({ id: task.id, patch })
  const savePlacement = (field: 'module' | 'feature', moduleId: string, featureId: string) => {
    const ticket = ++placementTicket.current
    setPlacement({ field, moduleId, featureId })
    update.mutate(
      { id: task.id, patch: { module_id: moduleId ? Number(moduleId) : null, feature_id: featureId ? Number(featureId) : null } },
      { onSettled: () => { if (placementTicket.current === ticket) setPlacement(null) } },
    )
  }
  const isTimingThis = timer.running?.task?.id === task.id

  return (
    <div className="flex min-h-full flex-col">
      <div className="space-y-3 px-5 pt-4 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <Link to={`/tasks/${task.id}`} className="mono-id hover:underline">
            {task.key}
          </Link>
          {task.project && (
            <>
              <span>·</span>
              <Link to={`/projects/${task.project.id}`} className="hover:underline">
                {task.project.name}
              </Link>
              {task.project.client && <span>for {task.project.client.name}</span>}
            </>
          )}
          {task.parent && (
            <>
              <span>·</span>
              <span>
                Subtask of{' '}
                <button type="button" className="hover:underline" onClick={() => openTask(task.parent!.id)}>
                  {task.parent.key}
                </button>
              </span>
            </>
          )}
          {task.visibility === 'shared' && internal && <Badge tone="info">Shared with client</Badge>}
        </div>

        {editingTitle ? (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (title.trim() && title !== task.title) save({ title: title.trim() })
              setEditingTitle(false)
            }}
          >
            <Input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={(e) => e.currentTarget.form?.requestSubmit()} autoFocus className="h-9 text-base font-semibold" />
          </form>
        ) : (
          <h2
            className={cn('text-base font-semibold leading-snug', canEdit && 'cursor-text rounded hover:bg-slate-50 dark:hover:bg-slate-900')}
            onClick={() => {
              if (!canEdit) return
              setTitle(task.title)
              setEditingTitle(true)
            }}
          >
            {task.title}
          </h2>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <TaskStatusMenu task={task} disabled={!canEdit} />
          {internal && (
            <>
              {isTimingThis ? (
                <Button size="sm" onClick={() => void timer.pause()} loading={timer.isPending}>
                  <Square /> Stop timer
                </Button>
              ) : (
                <Button size="sm" onClick={() => void timer.start({ task_id: task.id })} loading={timer.isPending}>
                  <Play /> Start timer
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => openLogTime({ task_id: task.id, project_id: task.project?.id })}>
                <Clock /> Log time
              </Button>
            </>
          )}
          <div className="ml-auto">
            {(task.abilities.delete || task.abilities.create || canReportBug) && (
              <DropdownMenu trigger={<Button size="icon" aria-label="More actions"><MoreHorizontal /></Button>}>
                {task.abilities.create && !task.parent && (
                  <MenuItem icon={<Plus />} onSelect={() => openNewTask({ project_id: task.project?.id, parent_id: task.id })}>
                    Add subtask
                  </MenuItem>
                )}
                {canReportBug && (
                  <MenuItem icon={<Bug />} onSelect={() => setReportingBug(true)}>
                    Report a bug on this task
                  </MenuItem>
                )}
                {task.abilities.delete && (
                  <MenuItem icon={<Trash2 />} danger onSelect={() => setConfirmDelete(true)}>
                    Delete task
                  </MenuItem>
                )}
              </DropdownMenu>
            )}
          </div>
        </div>

        {task.status === 'blocked' && task.blocked_reason && (
          <div className="flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            <AlertOctagon className="mt-0.5 size-4 shrink-0" />
            <span>
              <strong className="font-medium">Blocked:</strong> {task.blocked_reason}
            </span>
          </div>
        )}
      </div>

      <TaskViewTabs
        value={panel}
        onChange={setPanel}
        requirementCount={task.requirement_links?.length ?? 0}
      />

      {panel === 'requirements' ? (
        <div className="px-5 py-4">
          <RequirementLinks task={task} heading={false} />
        </div>
      ) : (
      <>
      <div className="grid gap-x-6 gap-y-2.5 border-y border-slate-200 bg-slate-50/60 px-5 py-3 text-sm sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/40">
        <Property label="Assignees">
          {canAssign ? (
            <TaskAssigneePicker task={task} onChange={(assignees) => save({ assignees })} />
          ) : (
            <span className="flex min-w-0 items-center gap-2">
              <AssigneeSummary actors={taskAssignees(task)} />
              {canEdit && internal && <SelfAssignButton task={task} userId={session.user.id} onChange={(assignees) => save({ assignees })} />}
            </span>
          )}
        </Property>
        <Property label="Priority">
          {canEdit ? (
            <Select value={task.priority} onChange={(e) => save({ priority: e.target.value })} className="h-7">
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          ) : (
            PRIORITIES.find((p) => p.value === task.priority)?.label
          )}
        </Property>
        <Property label="Due date">
          {canEdit ? (
            <Input type="date" value={task.due_date ?? ''} onChange={(e) => save({ due_date: e.target.value || null })} className={cn('h-7', task.is_overdue && 'text-red-600')} />
          ) : (
            <span className={cn(task.is_overdue && 'text-red-600')}>{formatDate(task.due_date)}</span>
          )}
        </Property>
        <Property label="Start date">
          {canEdit ? <Input type="date" value={task.start_date ?? ''} onChange={(e) => save({ start_date: e.target.value || null })} className="h-7" /> : formatDate(task.start_date)}
        </Property>
        {internal && (
          <Property label="Estimate">
            {canEdit ? (
              <EstimateInput minutes={task.estimate_minutes} onSave={(estimate_minutes) => save({ estimate_minutes })} />
            ) : (
              formatMinutes(task.estimate_minutes)
            )}
          </Property>
        )}
        {internal && (
          <Property label="Logged">
            <span className={cn('tabular-nums', task.estimate_minutes && (task.actual_minutes ?? 0) > task.estimate_minutes && 'text-red-600')}>
              {formatMinutes(task.actual_minutes)}
              {task.estimate_minutes ? ` of ${formatMinutes(task.estimate_minutes)}` : ''}
            </span>
          </Property>
        )}
        {(modules.length > 0 || task.module || task.feature) && (
          <Property label="Module">
            {canEdit ? (
              <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Select
                    value={selectedModuleId}
                    disabled={placement !== null}
                    aria-busy={placement?.field === 'module'}
                    onChange={(e) => {
                      const moduleId = e.target.value
                      const features = modules.find((module) => String(module.id) === moduleId)?.features ?? []
                      const featureStillFits = task.feature && features.some((feature) => feature.id === task.feature?.id)
                      savePlacement('module', moduleId, featureStillFits && task.feature ? String(task.feature.id) : '')
                    }}
                    className="h-7"
                    aria-label="Module"
                  >
                    <option value="">No module</option>
                    {modules.map((module) => (
                      <option key={module.id} value={module.id}>
                        {module.name}
                      </option>
                    ))}
                  </Select>
                </div>
                {placement?.field === 'module' && <Saving />}
              </div>
            ) : (
              (task.module?.name ?? '—')
            )}
          </Property>
        )}
        {(modules.length > 0 || task.module || task.feature) && (
          <Property label="Feature">
            {canEdit ? (
              <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Select
                    value={selectedFeatureId}
                    onChange={(e) => savePlacement('feature', selectedModuleId, e.target.value)}
                    className="h-7"
                    aria-label="Feature"
                    aria-busy={placement?.field === 'feature'}
                    disabled={placement !== null || !selectedModuleId || moduleFeatures.length === 0}
                  >
                    <option value="">{selectedModuleId ? (moduleFeatures.length ? 'No feature' : 'No features in this module') : 'Choose a module first'}</option>
                    {moduleFeatures.map((feature) => (
                      <option key={feature.id} value={feature.id}>
                        {feature.name}
                      </option>
                    ))}
                  </Select>
                </div>
                {placement?.field === 'feature' && <Saving />}
              </div>
            ) : (
              (task.feature?.name ?? '—')
            )}
          </Property>
        )}
        {internal && canEdit && (
          <Property label="Visibility">
            <Select value={task.visibility} onChange={(e) => save({ visibility: e.target.value })} className="h-7">
              <option value="internal">Internal only</option>
              <option value="shared">Shared with client</option>
            </Select>
          </Property>
        )}
        {internal && (
          <Property label="Tags" className="sm:col-span-2">
            {canEdit ? (
              <TagInput value={(task.tags ?? []).map((t) => t.name)} onChange={(tags) => save({ tags })} placeholder="Add tags" />
            ) : (
              <span className="flex flex-wrap gap-1">{(task.tags ?? []).map((t) => <Badge key={t.id}>{t.name}</Badge>)}</span>
            )}
          </Property>
        )}
        <Property label="Reporter">
          <ActorName actor={task.reporter} fallback="—" />
        </Property>
        <Property label="Created">{formatDateTime(task.created_at)}</Property>
      </div>

      <div className="space-y-5 px-5 py-4">
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Description</h3>
            {canEdit && !editingDescription && (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setDescription(task.description ?? '')
                  setEditingDescription(true)
                }}
              >
                <Pencil /> Edit
              </Button>
            )}
          </div>
          {editingDescription ? (
            <div className="space-y-2">
              <Textarea rows={8} value={description} onChange={(e) => setDescription(e.target.value)} autoFocus />
              <div className="flex justify-end gap-2">
                <Button size="sm" onClick={() => setEditingDescription(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  loading={update.isPending}
                  onClick={() => update.mutate({ id: task.id, patch: { description: description || null } }, { onSuccess: () => setEditingDescription(false) })}
                >
                  Save
                </Button>
              </div>
            </div>
          ) : task.description ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-300">{task.description}</p>
          ) : (
            <p className="text-sm text-slate-400">No description.</p>
          )}
        </section>

        {(task.subtasks?.length || (task.abilities.create && !task.parent)) && (
          <section>
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Subtasks {task.subtasks?.length ? <span className="font-normal">({task.subtasks.filter((s) => ['completed', 'deployed'].includes(s.status)).length}/{task.subtasks.length})</span> : null}
              </h3>
              {task.abilities.create && !task.parent && (
                <Button size="xs" variant="ghost" onClick={() => openNewTask({ project_id: task.project?.id, parent_id: task.id })}>
                  <Plus /> Add
                </Button>
              )}
            </div>
            <TaskSummaryList items={task.subtasks ?? []} onOpen={openTask} empty="No subtasks." />
          </section>
        )}

        <RelatedDiagrams type="task" id={task.id} />
        <Checklist task={task} canEdit={canEdit} />
        <Attachments type="task" id={task.id} />
        {internal && <Dependencies task={task} canEdit={canEdit} onOpen={openTask} />}

        <section>
          <Tabs
            value={tab}
            onValueChange={setTab}
            tabs={[
              { value: 'comments', label: `Comments${task.comments_count ? ` (${task.comments_count})` : ''}` },
              { value: 'activity', label: 'Activity' },
              ...(internal ? [{ value: 'time', label: 'Time' }] : []),
            ]}
          />
          <div className="pt-3">
            {tab === 'comments' && <CommentThread type="tasks" id={task.id} projectId={task.project?.id} />}
            {tab === 'activity' && <TaskActivity taskId={task.id} />}
            {tab === 'time' && <TaskTime taskId={task.id} />}
          </div>
        </section>
      </div>
      </>
      )}

      {canReportBug && <IssueFormDialog open={reportingBug} onOpenChange={setReportingBug} defaults={{ projectId: task.project?.id, taskId: task.id }} />}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${task.key}?`}
        description="The task, its subtasks and checklist are removed from boards and lists. Logged time is kept for reporting."
        confirmLabel="Delete task"
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(task.id, {
            onSuccess: () => {
              setConfirmDelete(false)
              onDeleted?.()
            },
          })
        }
      />
    </div>
  )
}

function TaskViewTabs({ value, onChange, requirementCount }: { value: string; onChange: (value: string) => void; requirementCount: number }) {
  const tabs = [
    { value: 'details', label: 'Details', count: 0 },
    { value: 'requirements', label: 'Requirements', count: requirementCount },
  ]

  return (
    <div className="flex items-center gap-3 border-y border-border bg-canvas px-5 py-2.5">
      <span className="h-px min-w-6 flex-1 bg-border" aria-hidden />
      <div role="tablist" aria-label="Task sections" className="inline-flex shrink-0 rounded-lg border border-border bg-surface p-1">
        {tabs.map((item) => {
          const active = value === item.value
          return (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.value)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors',
                active ? 'bg-primary text-on-primary' : 'text-text-muted hover:bg-surface-hover hover:text-text',
              )}
            >
              {item.label}
              {item.count > 0 && (
                <span className={cn('rounded-full px-1.5 text-xs tabular-nums', active ? 'bg-white/20' : 'bg-primary-subtle text-primary')}>{item.count}</span>
              )}
            </button>
          )
        })}
      </div>
      <span className="h-px min-w-6 flex-1 bg-border" aria-hidden />
    </div>
  )
}

function Property({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid grid-cols-[96px_1fr] items-center gap-2', className)}>
      <span className="text-xs text-slate-500">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function TaskAssigneePicker({ task, onChange }: { task: Task; onChange: (assignees: string[]) => void }) {
  const { data: members = [] } = useProjectMembers(task.project?.id)
  const current = taskAssignees(task)
  const options = members
    .filter((m) => m.member)
    .map((m) => ({
      actor: m.member!,
      hint: m.member!.type === 'ai_agent' ? 'AI agent' : m.workload ? `${m.workload.week_hours}h / ${m.workload.capacity_hours}h this week` : undefined,
    }))
  return <AssigneePicker value={current.map(actorKey)} selected={current} options={options} onChange={onChange} className="h-7 px-2" />
}

function SelfAssignButton({ task, userId, onChange }: { task: Task; userId: number; onChange: (assignees: string[]) => void }) {
  const keys = taskAssignees(task).map(actorKey)
  const me = `user:${userId}`
  const joined = keys.includes(me)
  return (
    <button type="button" className="shrink-0 text-xs font-medium text-primary hover:underline" onClick={() => onChange(joined ? keys.filter((key) => key !== me) : [...keys, me])}>
      {joined ? 'Remove me' : 'Assign me'}
    </button>
  )
}

function EstimateInput({ minutes, onSave }: { minutes: number | null; onSave: (minutes: number | null) => void }) {
  const [value, setValue] = useState(minutes ? String(Math.round((minutes / 60) * 100) / 100) : '')
  return (
    <div className="flex items-center gap-1.5">
      <Input
        value={value}
        inputMode="decimal"
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          const hours = Number(value)
          const next = value === '' || Number.isNaN(hours) ? null : Math.round(hours * 60)
          if (next !== minutes) onSave(next)
        }}
        className="h-7 w-20"
        placeholder="—"
      />
      <span className="text-xs text-slate-500">hours</span>
    </div>
  )
}

export function TaskSummaryList({ items, onOpen, empty, onRemove }: { items: Array<TaskSummary | Task>; onOpen: (id: number) => void; empty: string; onRemove?: (id: number) => void }) {
  if (items.length === 0) return <p className="text-sm text-slate-400">{empty}</p>
  return (
    <ul className="divide-y divide-slate-100 rounded border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
      {items.map((item) => (
        <li key={item.id} className="group flex items-center gap-2 px-2.5 py-1.5 text-sm">
          <StatusDot status={item.status} />
          <button type="button" className="mono-id shrink-0 hover:underline" onClick={() => onOpen(item.id)}>
            {item.key}
          </button>
          <button type="button" className={cn('min-w-0 flex-1 truncate text-left hover:underline', ['completed', 'deployed'].includes(item.status) && 'text-slate-400 line-through')} onClick={() => onOpen(item.id)}>
            {item.title}
          </button>
          {taskAssignees(item).length > 0 && <AssigneeSummary actors={taskAssignees(item)} />}
          {onRemove && (
            <button type="button" className="text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-600" onClick={() => onRemove(item.id)} aria-label={`Remove ${item.key}`}>
              <X className="size-3.5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

function Checklist({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const queryClient = useQueryClient()
  const [body, setBody] = useState('')
  const items = task.checklist ?? []
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['task', task.id] })
    void queryClient.invalidateQueries({ queryKey: ['tasks'] })
  }
  const add = useMutation({ mutationFn: () => api.post(`/tasks/${task.id}/checklist`, { body }), onSuccess: () => { setBody(''); refresh() }, onError: (e) => toast.error(errorMessage(e)) })
  const toggle = useMutation({ mutationFn: ({ id, is_done }: { id: number; is_done: boolean }) => api.patch(`/tasks/${task.id}/checklist/${id}`, { is_done }), onSuccess: refresh })
  const removeItem = useMutation({ mutationFn: (id: number) => api.delete(`/tasks/${task.id}/checklist/${id}`), onSuccess: refresh })

  if (!items.length && !canEdit) return null
  const done = items.filter((i) => i.is_done).length

  return (
    <section>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
        <CheckSquare className="size-3.5" /> Checklist {items.length > 0 && <span className="font-normal">({done}/{items.length})</span>}
      </h3>
      {items.length > 0 && (
        <ul className="mb-2 space-y-1">
          {items.map((item) => (
            <li key={item.id} className="group flex items-center gap-2 text-sm">
              <Checkbox checked={item.is_done} disabled={!canEdit} onCheckedChange={(is_done) => toggle.mutate({ id: item.id, is_done })} aria-label={item.body} />
              <span className={cn('flex-1', item.is_done && 'text-slate-400 line-through')}>{item.body}</span>
              {canEdit && (
                <button type="button" className="text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-600" onClick={() => removeItem.mutate(item.id)} aria-label="Remove item">
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (body.trim()) add.mutate()
          }}
        >
          <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a checklist item and press Enter" className="h-7" />
        </form>
      )}
    </section>
  )
}

function Dependencies({ task, canEdit, onOpen }: { task: Task; canEdit: boolean; onOpen: (id: number) => void }) {
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const { data: candidates = [] } = useQuery({
    queryKey: ['tasks', 'dependency-candidates', task.project?.id],
    queryFn: () => api.get<Resource<Task[]>>('/tasks', { project_id: task.project?.id, include_subtasks: 1, sort: 'recent', limit: 300 }).then((r) => r.data),
    enabled: adding && Boolean(task.project),
  })
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['task'] })
  const add = useMutation({
    mutationFn: (dependsOnId: number) => api.post(`/tasks/${task.id}/dependencies`, { depends_on_id: dependsOnId }),
    onSuccess: () => {
      setAdding(false)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const removeDependency = useMutation({ mutationFn: (id: number) => api.delete(`/tasks/${task.id}/dependencies/${id}`), onSuccess: refresh })

  const dependencies = task.dependencies ?? []
  const dependents = task.dependents ?? []
  if (!dependencies.length && !dependents.length && !canEdit) return null
  const excluded = new Set([task.id, ...dependencies.map((d) => d.id)])

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <Link2 className="size-3.5" /> Depends on
        </h3>
        {canEdit && !adding && (
          <Button size="xs" variant="ghost" onClick={() => setAdding(true)}>
            <Plus /> Add
          </Button>
        )}
      </div>
      {adding && (
        <div className="flex gap-2">
          <Select defaultValue="" onChange={(e) => e.target.value && add.mutate(Number(e.target.value))} className="h-7">
            <option value="">Choose a task in this project…</option>
            {candidates.filter((c) => !excluded.has(c.id)).map((c) => (
              <option key={c.id} value={c.id}>
                {c.key} {c.title}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={() => setAdding(false)}>
            Cancel
          </Button>
        </div>
      )}
      <TaskSummaryList items={dependencies} onOpen={onOpen} empty="No dependencies." onRemove={canEdit ? (id) => removeDependency.mutate(id) : undefined} />
      {dependents.length > 0 && (
        <>
          <h3 className="pt-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Blocking</h3>
          <TaskSummaryList items={dependents} onOpen={onOpen} empty="" />
        </>
      )}
    </section>
  )
}

function TaskActivity({ taskId }: { taskId: number }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['task', taskId, 'activity'],
    queryFn: () => api.get<Resource<Activity[]>>(`/tasks/${taskId}/activity`).then((r) => r.data),
  })
  if (isLoading) return <PageLoader />
  return (
    <div className="-mx-3">
      <ActivityFeed items={data} showProject={false} />
    </div>
  )
}

function TaskTime({ taskId }: { taskId: number }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['task', taskId, 'time'],
    queryFn: () => api.get<Resource<TimeEntry[]>>(`/tasks/${taskId}/time-entries`).then((r) => r.data),
  })
  if (isLoading) return <PageLoader />
  if (!data.length) return <p className="text-sm text-slate-400">No time logged yet.</p>
  const total = data.reduce((sum, entry) => sum + entry.duration_seconds, 0)
  return (
    <div>
      <p className="mb-2 text-sm text-slate-500">
        {formatDuration(total)} logged across {data.length} {data.length === 1 ? 'entry' : 'entries'}
      </p>
      <ul className="divide-y divide-slate-100 rounded border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
        {data.map((entry) => (
          <li key={entry.id} className="flex items-center gap-3 px-2.5 py-1.5">
            {entry.user && <ActorName actor={entry.user} />}
            <span className="min-w-0 flex-1 truncate text-slate-500">{entry.description}</span>
            <span className="text-xs text-slate-500">{formatDateTime(entry.started_at)}</span>
            <span className={cn('w-16 text-right font-mono text-xs tabular-nums', entry.is_running && 'text-emerald-600')}>{entry.is_running ? 'running' : formatDuration(entry.duration_seconds)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
