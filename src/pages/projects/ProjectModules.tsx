import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useUi } from '@/components/layout/ui-context'
import { Badge, StatusDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, Saving } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { useTaskMutations } from '@/hooks/useTaskMutations'
import { api, errorMessage } from '@/lib/api'
import type { Feature, ProjectModule, RepositoryRecord, Resource, Task, Tone } from '@/lib/types'
import { useProject } from './ProjectLayout'

/** Width of a closed select so the chosen label, and the longest option, stay fully visible. */
function selectWidth(selected: string, options: string[]) {
  const longest = [selected, ...options].reduce((max, label) => Math.max(max, label.length), 0)
  return `calc(${longest + 1}ch + 3rem)`
}

const FEATURE_STATUSES: { value: string; label: string; tone: Tone }[] = [
  { value: 'planned', label: 'Planned', tone: 'neutral' },
  { value: 'in_progress', label: 'In progress', tone: 'info' },
  { value: 'done', label: 'Done', tone: 'success' },
]

type Editing =
  | { kind: 'module'; module: ProjectModule | null }
  | { kind: 'feature'; feature: Feature | null; moduleId: number | null }
  | null

type Deleting = { kind: 'module'; item: ProjectModule } | { kind: 'feature'; item: Feature } | null

export function ProjectModules() {
  const { project, detail } = useProject()
  const queryClient = useQueryClient()
  const { openNewTask, openTask } = useUi()
  const { update } = useTaskMutations()
  const canEdit = Boolean(project.abilities['projects.edit'])
  const canEditTasks = Boolean(project.abilities['tasks.edit'])
  const canCreateTasks = Boolean(project.abilities['tasks.create'])
  const tasks = useQuery({
    queryKey: ['tasks', 'project-modules', project.id],
    queryFn: () => api.get<Resource<Task[]>>('/tasks', { project_id: project.id, include_done: 1, sort: 'priority' }).then((response) => response.data),
  })
  const linked = tasks.data ?? []
  const tasksFor = (moduleId: number) => linked.filter((task) => task.module?.id === moduleId)
  const unassigned = linked.filter((task) => !task.module)
  const [saving, setSaving] = useState<Record<number, { moduleId: string; featureId: string }>>({})
  const saveTicket = useRef<Record<number, number>>({})
  const beginSave = (taskId: number, placement: { moduleId: string; featureId: string }) => {
    const ticket = (saveTicket.current[taskId] ?? 0) + 1
    saveTicket.current[taskId] = ticket
    setSaving((current) => ({ ...current, [taskId]: placement }))
    return ticket
  }
  const finishSave = (taskId: number, ticket: number) => {
    if (saveTicket.current[taskId] !== ticket) return
    setSaving((current) => {
      if (!(taskId in current)) return current
      const next = { ...current }
      delete next[taskId]
      return next
    })
  }
  const assignModule = (task: Task, moduleId: string) => {
    const ticket = beginSave(task.id, { moduleId, featureId: '' })
    update.mutate(
      { id: task.id, patch: { module_id: moduleId ? Number(moduleId) : null, feature_id: null } },
      {
        onError: () => finishSave(task.id, ticket),
        onSuccess: async () => {
          await queryClient.invalidateQueries({ queryKey: ['tasks', 'project-modules', project.id] })
          finishSave(task.id, ticket)
        },
      },
    )
  }
  const assignFeature = (task: Task, featureId: string, moduleId: number | null) => {
    const ticket = beginSave(task.id, { moduleId: moduleId ? String(moduleId) : '', featureId })
    update.mutate(
      { id: task.id, patch: { feature_id: featureId ? Number(featureId) : null, module_id: moduleId } },
      {
        onError: () => finishSave(task.id, ticket),
        onSuccess: async () => {
          await queryClient.invalidateQueries({ queryKey: ['tasks', 'project-modules', project.id] })
          finishSave(task.id, ticket)
        },
      },
    )
  }
  const repositories = useQuery({
    queryKey: ['repositories', project.id],
    queryFn: () => api.get<Resource<RepositoryRecord[]>>('/repositories', { project_id: project.id }).then((r) => r.data),
    enabled: Boolean(project.abilities['repositories.view']),
  })
  const github = repositories.data?.find((repository) => repository.provider === 'github')
  const [editing, setEditing] = useState<Editing>(null)
  const [deleting, setDeleting] = useState<Deleting>(null)
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['project', project.id] })

  const updateFeature = useMutation({
    mutationFn: ({ feature, patch }: { feature: Feature; patch: Record<string, unknown> }) => api.patch(`/projects/${project.id}/features/${feature.id}`, patch),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (target: NonNullable<Deleting>) => api.delete(`/projects/${project.id}/${target.kind === 'module' ? 'modules' : 'features'}/${target.item.id}`),
    onSuccess: () => {
      refresh()
      setDeleting(null)
      toast.success('Deleted')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const tasksForFeature = (moduleId: number, featureId: number) => linked.filter((task) => task.module?.id === moduleId && task.feature?.id === featureId)
  const looseInModule = (moduleId: number) => linked.filter((task) => task.module?.id === moduleId && !task.feature)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-text-muted">Modules group the work. Each feature inside a module holds its own tasks.</p>
        {canEdit && (
          <Button size="sm" onClick={() => setEditing({ kind: 'module', module: null })}>
            <Plus /> New module
          </Button>
        )}
      </div>

      {detail.modules.length === 0 && detail.unassigned_features.length === 0 && unassigned.length === 0 ? (
        <Card>
          <EmptyState icon={Boxes} title="No modules yet" hint="Examples: Authentication, Payments, Admin panel." />
        </Card>
      ) : (
        <div className="space-y-4">
          {detail.modules.map((module) => {
            const moduleTasks = tasksFor(module.id)
            const loose = looseInModule(module.id)
            const openTasks = moduleTasks.filter((task) => task.status !== 'completed' && task.status !== 'deployed').length
            return (
              <section key={module.id} className="overflow-x-auto rounded-lg border border-border bg-surface">
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h2 className="text-headline-md">{module.name}</h2>
                      <Link to={`/projects/${project.id}/tasks?module_id=${module.id}`} className="text-xs text-text-muted hover:text-text">
                        {openTasks} open · {module.features.length} {module.features.length === 1 ? 'feature' : 'features'}
                      </Link>
                    </div>
                    {module.description && <p className="mt-1 text-sm text-text-muted">{module.description}</p>}
                    {module.repo_path && <ModulePath module={module} repository={github} />}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {canEdit && (
                      <Button size="sm" onClick={() => setEditing({ kind: 'feature', feature: null, moduleId: module.id })}>
                        <Plus /> Feature
                      </Button>
                    )}
                    {canCreateTasks && (
                      <Button size="sm" variant="primary" onClick={() => openNewTask({ project_id: project.id, module_id: module.id })}>
                        <Plus /> Task
                      </Button>
                    )}
                    {canEdit && (
                      <DropdownMenu
                        trigger={
                          <Button size="icon" aria-label="Module actions">
                            <MoreHorizontal />
                          </Button>
                        }
                      >
                        <MenuItem icon={<Pencil />} onSelect={() => setEditing({ kind: 'module', module })}>
                          Rename
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting({ kind: 'module', item: module })}>
                          Delete module
                        </MenuItem>
                      </DropdownMenu>
                    )}
                  </div>
                </header>

                {module.features.length === 0 && loose.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-text-muted">Add a feature, then put this module's tasks under it.</p>
                ) : (
                  <div>
                    {module.features.map((feature) => (
                      <FeatureGroup
                        key={feature.id}
                        feature={feature}
                        tasks={tasksForFeature(module.id, feature.id)}
                        features={module.features}
                        canEdit={canEdit}
                        canEditTasks={canEditTasks}
                        canCreateTasks={canCreateTasks}
                        onStatus={(status) => updateFeature.mutate({ feature, patch: { status } })}
                        onEdit={() => setEditing({ kind: 'feature', feature, moduleId: module.id })}
                        onDelete={() => setDeleting({ kind: 'feature', item: feature })}
                        onAddTask={() => openNewTask({ project_id: project.id, module_id: module.id, feature_id: feature.id })}
                        onOpen={openTask}
                        saving={saving}
                        onMove={(task, featureId) => assignFeature(task, featureId, module.id)}
                      />
                    ))}
                    {loose.length > 0 && (
                      <FeatureGroup
                        title="Not in a feature"
                        tasks={loose}
                        features={module.features}
                        canEditTasks={canEditTasks}
                        onOpen={openTask}
                        saving={saving}
                        onMove={(task, featureId) => assignFeature(task, featureId, module.id)}
                      />
                    )}
                  </div>
                )}
              </section>
            )
          })}

          {unassigned.length > 0 && (
            <section className="overflow-x-auto rounded-lg border border-border bg-surface">
              <header className="border-b border-border px-4 py-3">
                <h2 className="text-headline-md">Not in a module</h2>
                <p className="mt-0.5 text-sm text-text-muted">Choose a module to file {unassigned.length === 1 ? 'this task' : 'these tasks'}.</p>
              </header>
              <ul>
                {unassigned.map((task) => {
                  const pending = saving[task.id]
                  const moduleValue = pending?.moduleId ?? ''
                  const moduleName = detail.modules.find((module) => String(module.id) === moduleValue)?.name ?? 'Choose a module'
                  return (
                    <li key={task.id} className="flex items-center gap-2 border-b border-border px-4 py-2 last:border-b-0" aria-busy={Boolean(pending)}>
                      <TaskLine task={task} onOpen={openTask} />
                      {canEditTasks && (
                        <div className="flex shrink-0 items-center gap-2">
                          <Select
                            value={moduleValue}
                            disabled={Boolean(pending)}
                            onChange={(event) => assignModule(task, event.target.value)}
                            className="h-7 w-auto text-xs"
                            style={{ width: selectWidth(moduleName, detail.modules.map((module) => module.name)) }}
                            aria-label={`Module for ${task.title}`}
                          >
                            <option value="">Choose a module</option>
                            {detail.modules.map((module) => (
                              <option key={module.id} value={module.id}>
                                {module.name}
                              </option>
                            ))}
                          </Select>
                          {pending && <Saving />}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          {detail.unassigned_features.length > 0 && (
            <section className="overflow-hidden rounded-lg border border-border bg-surface">
              <header className="border-b border-border px-4 py-3">
                <h2 className="text-headline-md">Features not in a module</h2>
              </header>
              {detail.unassigned_features.map((feature) => (
                <FeatureGroup
                  key={feature.id}
                  feature={feature}
                  tasks={[]}
                  features={[]}
                  canEdit={canEdit}
                  canEditTasks={false}
                  onStatus={(status) => updateFeature.mutate({ feature, patch: { status } })}
                  onEdit={() => setEditing({ kind: 'feature', feature, moduleId: null })}
                  onDelete={() => setDeleting({ kind: 'feature', item: feature })}
                  onOpen={openTask}
                  saving={saving}
                  onMove={() => undefined}
                />
              ))}
            </section>
          )}
        </div>
      )}

      {editing && <EditDialog key={editing.kind + JSON.stringify(editing)} editing={editing} projectId={project.id} modules={detail.modules} onClose={() => setEditing(null)} onSaved={refresh} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.item.name}?`}
        description={deleting?.kind === 'module' ? 'Features in this module become unassigned. Tasks keep their history.' : 'Tasks linked to this feature are kept.'}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </div>
  )
}

function FeatureGroup({
  feature,
  title,
  tasks,
  features,
  canEdit = false,
  canEditTasks,
  canCreateTasks = false,
  onStatus,
  onEdit,
  onDelete,
  onAddTask,
  onOpen,
  saving,
  onMove,
}: {
  feature?: Feature
  title?: string
  tasks: Task[]
  features: Feature[]
  canEdit?: boolean
  canEditTasks: boolean
  canCreateTasks?: boolean
  onStatus?: (status: string) => void
  onEdit?: () => void
  onDelete?: () => void
  onAddTask?: () => void
  onOpen: (taskId: number) => void
  saving: Record<number, { moduleId: string; featureId: string }>
  onMove: (task: Task, featureId: string) => void
}) {
  const status = FEATURE_STATUSES.find((item) => item.value === feature?.status)
  return (
    <div className="border-b border-border last:border-b-0">
      <div className="flex flex-wrap items-center gap-2 bg-canvas px-4 py-2">
        <h3 className="min-w-0 flex-1 truncate text-label-md">{feature?.name ?? title}</h3>
        {feature && canEdit && onStatus ? (
          <Select value={feature.status} onChange={(event) => onStatus(event.target.value)} className="h-7 w-32 text-xs" aria-label={`Status of ${feature.name}`}>
            {FEATURE_STATUSES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </Select>
        ) : (
          status && <Badge tone={status.tone}>{status.label}</Badge>
        )}
        <span className="text-xs text-text-muted tabular-nums">{tasks.length}</span>
        {canCreateTasks && onAddTask && (
          <Button size="xs" onClick={onAddTask}>
            <Plus /> Task
          </Button>
        )}
        {canEdit && feature && (
          <DropdownMenu
            trigger={
              <Button size="icon" aria-label="Feature actions">
                <MoreHorizontal />
              </Button>
            }
          >
            <MenuItem icon={<Pencil />} onSelect={() => onEdit?.()}>
              Edit
            </MenuItem>
            <MenuItem icon={<Trash2 />} danger onSelect={() => onDelete?.()}>
              Delete
            </MenuItem>
          </DropdownMenu>
        )}
      </div>
      {feature?.description && <p className="border-b border-border px-4 py-2 text-xs text-text-muted">{feature.description}</p>}
      {tasks.length === 0 ? (
        <p className="px-4 py-3 text-sm text-text-muted">{feature ? 'No tasks in this feature.' : 'Nothing waiting to be filed.'}</p>
      ) : (
        <ul>
          {tasks.map((task) => {
            const pending = saving[task.id]
            const featureValue = pending ? pending.featureId : task.feature ? String(task.feature.id) : ''
            const featureName = features.find((item) => String(item.id) === featureValue)?.name ?? 'No feature'
            return (
              <li key={task.id} className={cn('flex items-center gap-2 border-b border-border px-4 py-2 last:border-b-0', feature && 'pl-8')} aria-busy={Boolean(pending)}>
                <TaskLine task={task} onOpen={onOpen} />
                {canEditTasks && features.length > 0 && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Select
                      value={featureValue}
                      disabled={Boolean(pending)}
                      onChange={(event) => onMove(task, event.target.value)}
                      className="h-7 w-auto text-xs"
                      style={{ width: selectWidth(featureName, features.map((item) => item.name)) }}
                      title={featureName}
                      aria-label={`Feature for ${task.title}`}
                    >
                      <option value="">No feature</option>
                      {features.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </Select>
                    {pending && <Saving />}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function TaskLine({ task, onOpen }: { task: Task; onOpen: (taskId: number) => void }) {
  return (
    <>
      <StatusDot status={task.status} />
      <button type="button" onClick={() => onOpen(task.id)} className="min-w-0 flex-1 truncate text-left text-sm hover:underline">
        <span className="mono-id mr-1.5 text-xs text-text-muted">{task.key}</span>
        {task.title}
      </button>
    </>
  )
}

function EditDialog({ editing, projectId, modules, onClose, onSaved }: { editing: NonNullable<Editing>; projectId: number; modules: ProjectModule[]; onClose: () => void; onSaved: () => void }) {
  const existing = editing.kind === 'module' ? editing.module : editing.feature
  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [repoPath, setRepoPath] = useState(editing.kind === 'module' ? (editing.module?.repo_path ?? '') : '')
  const [repoKind, setRepoKind] = useState(editing.kind === 'module' ? (editing.module?.repo_kind ?? 'folder') : 'folder')
  const [moduleId, setModuleId] = useState(editing.kind === 'feature' ? String(editing.moduleId ?? '') : '')

  const save = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = { name: name.trim(), description: description.trim() || null }
      if (editing.kind === 'module') {
        body.repo_path = repoPath.trim() || null
        body.repo_kind = repoPath.trim() ? repoKind : null
      }
      if (editing.kind === 'feature') body.module_id = moduleId ? Number(moduleId) : null
      const collection = editing.kind === 'module' ? 'modules' : 'features'
      return existing ? api.patch(`/projects/${projectId}/${collection}/${existing.id}`, body) : api.post(`/projects/${projectId}/${collection}`, body)
    },
    onSuccess: () => {
      onSaved()
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const noun = editing.kind === 'module' ? 'module' : 'feature'

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={existing ? `Edit ${noun}` : `New ${noun}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}</Field>
        {editing.kind === 'feature' && (
          <Field label="Module">
            {(id) => (
              <Select id={id} value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
                <option value="">No module</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Description" optional>
          {(id) => <Textarea id={id} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />}
        </Field>
        {editing.kind === 'module' && (
          <>
            <Field label="Repository path" optional hint="Folder or file in the linked GitHub repository, such as app/src/pages.">
              {(id) => <Input id={id} value={repoPath} onChange={(event) => setRepoPath(event.target.value)} className="font-mono" placeholder="app/src/pages" />}
            </Field>
            <Field label="Path type" optional>
              {(id) => (
                <Select id={id} value={repoKind ?? 'folder'} onChange={(event) => setRepoKind(event.target.value === 'file' ? 'file' : 'folder')}>
                  <option value="folder">Folder</option>
                  <option value="file">File</option>
                </Select>
              )}
            </Field>
          </>
        )}
      </div>
    </Dialog>
  )
}

function ModulePath({ module, repository }: { module: ProjectModule; repository?: RepositoryRecord }) {
  const path = module.repo_path ?? ''
  const href = repository?.html_url
    ? `${repository.html_url}/${module.repo_kind === 'file' ? 'blob' : 'tree'}/${encodeURIComponent(repository.default_branch)}/${path.split('/').map(encodeURIComponent).join('/')}`
    : null
  const label = <span className="font-mono">{path}</span>
  return (
    <p className="mt-1 text-xs text-text-muted">
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="underline">
          {label}
        </a>
      ) : (
        label
      )}
    </p>
  )
}
