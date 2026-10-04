import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Boxes, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { api, errorMessage } from '@/lib/api'
import type { Feature, ProjectModule, RepositoryRecord, Resource, Tone } from '@/lib/types'
import { useProject } from './ProjectLayout'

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
  const canEdit = Boolean(project.abilities['projects.edit'])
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

  const featureList = (features: Feature[], moduleId: number | null) => (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
      {features.map((feature) => (
        <li key={feature.id} className="flex items-start gap-3 px-3 py-2">
          <div className="min-w-0 flex-1">
            <p>{feature.name}</p>
            {feature.description && <p className="line-clamp-2 text-xs text-slate-500">{feature.description}</p>}
          </div>
          {canEdit ? (
            <Select value={feature.status} onChange={(e) => updateFeature.mutate({ feature, patch: { status: e.target.value } })} className="h-7 w-32 text-xs" aria-label={`Status of ${feature.name}`}>
              {FEATURE_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          ) : (
            <Badge tone={FEATURE_STATUSES.find((s) => s.value === feature.status)?.tone}>{FEATURE_STATUSES.find((s) => s.value === feature.status)?.label ?? feature.status}</Badge>
          )}
          {canEdit && (
            <DropdownMenu
              trigger={
                <Button size="icon" aria-label="Feature actions">
                  <MoreHorizontal />
                </Button>
              }
            >
              <MenuItem icon={<Pencil />} onSelect={() => setEditing({ kind: 'feature', feature, moduleId })}>
                Edit
              </MenuItem>
              <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting({ kind: 'feature', item: feature })}>
                Delete
              </MenuItem>
            </DropdownMenu>
          )}
        </li>
      ))}
      {features.length === 0 && <li className="px-3 py-3 text-sm text-slate-400">No features yet.</li>}
    </ul>
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500">Break the project into modules and features. Tasks can be linked to both.</p>
        {canEdit && (
          <Button size="sm" onClick={() => setEditing({ kind: 'module', module: null })}>
            <Plus /> New module
          </Button>
        )}
      </div>

      {detail.modules.length === 0 && detail.unassigned_features.length === 0 ? (
        <Card>
          <EmptyState icon={Boxes} title="No modules yet" hint="Examples: Authentication, Payments, Admin panel." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {detail.modules.map((module) => {
            const done = module.features.filter((f) => f.status === 'done').length
            return (
              <Card key={module.id}>
                <CardHeader
                  title={module.name}
                  meta={`${done}/${module.features.length} done`}
                  actions={
                    <>
                      <Link to={`/projects/${project.id}/tasks?module_id=${module.id}`} className="px-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                        Tasks
                      </Link>
                      {canEdit && (
                        <DropdownMenu
                          trigger={
                            <Button size="icon" aria-label="Module actions">
                              <MoreHorizontal />
                            </Button>
                          }
                        >
                          <MenuItem icon={<Plus />} onSelect={() => setEditing({ kind: 'feature', feature: null, moduleId: module.id })}>
                            Add feature
                          </MenuItem>
                          <MenuItem icon={<Pencil />} onSelect={() => setEditing({ kind: 'module', module })}>
                            Rename
                          </MenuItem>
                          <MenuSeparator />
                          <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting({ kind: 'module', item: module })}>
                            Delete module
                          </MenuItem>
                        </DropdownMenu>
                      )}
                    </>
                  }
                />
                {module.description && <p className="border-b border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800">{module.description}</p>}
                {module.repo_path && <ModulePath module={module} repository={github} />}
                {featureList(module.features, module.id)}
              </Card>
            )
          })}
          {detail.unassigned_features.length > 0 && (
            <Card>
              <CardHeader title="Other features" meta="not in a module" />
              {featureList(detail.unassigned_features, null)}
            </Card>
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
    <p className="border-b border-slate-100 px-3 py-2 text-xs text-slate-500 dark:border-slate-800">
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
