import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Clock3, ExternalLink, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { AskAgent } from '@/components/ai/AskAgent'
import { ProgressBar } from '@/components/projects/ProjectTable'
import { ProjectFormDialog } from '@/components/projects/ProjectFormDialog'
import { TaskRows } from '@/components/tasks/TaskList'
import { ActorName, AvatarStack } from '@/components/ui/avatar'
import { Badge, HealthDot, healthToneOf, PriorityBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader, Stat } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { SkeletonRows } from '@/components/ui/feedback'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { DefinitionList } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { Activity, Project, Resource, Task } from '@/lib/types'
import { formatDate, formatMinutes } from '@/lib/utils'
import { PlanDialog } from '@/pages/maintenance/MaintenancePage'
import { useProject } from './ProjectLayout'

export function ProjectOverview() {
  const { project, detail } = useProject()
  const session = useSession()
  const internal = !session.is_external
  const stats = project.stats

  const { data: activity, isLoading: loadingActivity } = useQuery({
    queryKey: ['project', project.id, 'activity', 'recent'],
    queryFn: () => api.get<Resource<Activity[]>>(`/projects/${project.id}/activity`).then((r) => r.data.slice(0, 12)),
  })

  const { data: attention = [] } = useQuery({
    queryKey: ['tasks', 'project-attention', project.id],
    queryFn: () => api.get<Resource<Task[]>>('/tasks', { project_id: project.id, status: 'blocked,for_review,client_review', sort: 'priority', limit: 10 }).then((r) => r.data),
  })

  const links = [
    { label: 'Repository', url: project.repository_url },
    { label: 'Staging', url: project.staging_url },
    { label: 'Production', url: project.production_url },
  ].filter((l) => l.url)

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {internal && (
        <div className="lg:col-span-3">
          <AskAgent kind="project_summary" subjectType="project" subjectId={project.id} label="Ask Sage" />
        </div>
      )}
      <div className="space-y-4 lg:col-span-2">
        {stats && (
          <Card className="p-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Stat label="Open tasks" value={stats.tasks_open} />
              <Stat label="Overdue" value={<span className={stats.overdue ? 'text-red-600' : ''}>{stats.overdue}</span>} />
              <Stat label="Blocked" value={<span className={stats.blocked ? 'text-red-600' : ''}>{stats.blocked}</span>} />
              <Stat label="In review" value={stats.in_review} />
              <Stat label="Client review" value={stats.client_review} />
            </div>
            <div className="mt-3">
              <p className="mb-1 text-xs text-slate-500">
                {stats.tasks_done} of {stats.tasks_total} tasks done
              </p>
              <ProgressBar done={stats.tasks_done} total={stats.tasks_total} />
            </div>
          </Card>
        )}

        {project.health && project.health.length > 0 && (
          <Card>
            <CardHeader title="Health" />
            <ul className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 dark:divide-slate-800/70">
              {project.health.map((h) => (
                <li key={h.key} className="flex items-start gap-2.5 px-3 py-2.5">
                  <HealthDot state={h.state} className="mt-1.5" />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center justify-between gap-2">
                      <span className="font-medium">{h.label}</span>
                      <Badge tone={healthToneOf(h.state)}>{h.value}</Badge>
                    </p>
                    {h.detail && <p className="text-xs text-slate-500">{h.detail}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card>
          <CardHeader
            title="Needs action"
            meta="blocked and waiting for review"
            actions={
              <Link to={`/projects/${project.id}/tasks`} className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                All tasks
              </Link>
            }
          />
          <TaskRows tasks={attention} showProject={false} empty="Nothing blocked or waiting for review." />
        </Card>

        <Card>
          <CardHeader
            title="Recent activity"
            actions={
              <Link to={`/projects/${project.id}/activity`} className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                View all
              </Link>
            }
          />
          {loadingActivity ? <SkeletonRows rows={4} /> : <ActivityFeed items={activity ?? []} showProject={false} />}
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader title="About" actions={<ProjectActions project={project} />} />
          <CardBody className="space-y-3">
            {project.description ? <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">{project.description}</p> : <p className="text-sm text-slate-400">No description.</p>}
            <DefinitionList
              items={[
                ...(internal ? [{ label: 'Client', value: project.client ? <Link to={`/clients/${project.client.id}`} className="hover:underline">{project.client.name}</Link> : '—' }] : []),
                { label: 'Manager', value: <ActorName actor={project.owner} fallback="—" /> },
                { label: 'Priority', value: <PriorityBadge priority={project.priority} /> },
                { label: 'Start', value: formatDate(project.start_date, { month: 'short', day: 'numeric', year: 'numeric' }) },
                { label: 'Due', value: formatDate(project.due_date, { month: 'short', day: 'numeric', year: 'numeric' }) },
                ...(internal && stats ? [{ label: 'Estimate / actual', value: `${formatMinutes(stats.estimate_minutes)} / ${formatMinutes(stats.actual_minutes)}` }] : []),
                ...(project.budget != null ? [{ label: 'Budget', value: `${Number(project.budget).toLocaleString()} ${project.currency ?? ''}` }] : []),
                ...(detail.teams.length ? [{ label: 'Teams', value: detail.teams.map((t) => t.name).join(', ') }] : []),
              ]}
            />
            {project.tech_stack.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {project.tech_stack.map((tech) => (
                  <Badge key={tech}>{tech}</Badge>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        {links.length > 0 && (
          <Card>
            <CardHeader title="Links" />
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {links.map((link) => (
                <li key={link.label}>
                  <a href={link.url!} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-900/60">
                    <span className="w-20 text-xs text-slate-500">{link.label}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{link.url!.replace(/^https?:\/\//, '')}</span>
                    <ExternalLink className="size-3 text-slate-400" />
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card>
          <CardHeader
            title="Team"
            actions={
              <Link to={`/projects/${project.id}/members`} className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                Manage
              </Link>
            }
          />
          <CardBody>{project.members_preview?.length ? <AvatarStack actors={project.members_preview} max={10} size="sm" /> : <p className="text-sm text-slate-400">No members.</p>}</CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Modules"
            meta={detail.modules.length}
            actions={
              <Link to={`/projects/${project.id}/modules`} className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
                Open
              </Link>
            }
          />
          {detail.modules.length === 0 ? (
            <p className="px-3 py-4 text-sm text-slate-400">No modules defined.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {detail.modules.map((m) => {
                const done = m.features.filter((f) => f.status === 'done').length
                return (
                  <li key={m.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="truncate">{m.name}</span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {done}/{m.features.length} features
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

function ProjectActions({ project }: { project: Project }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [offerPlan, setOfferPlan] = useState(false)
  const [confirm, setConfirm] = useState<'archive' | 'delete' | null>(null)
  const can = (ability: string) => Boolean(project.abilities[ability])

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['project', project.id] })
    void queryClient.invalidateQueries({ queryKey: ['projects'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const update = useMutation({
    mutationFn: (patch: Record<string, unknown>) => api.patch<Resource<Project>>(`/projects/${project.id}`, patch),
    onSuccess: () => {
      refresh()
      setConfirm(null)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => api.delete(`/projects/${project.id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects'] })
      toast.success('Project deleted')
      navigate('/projects')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (!can('projects.edit') && !can('projects.archive') && !can('projects.delete')) return null

  return (
    <>
      {can('projects.edit') && (
        <Button size="sm" onClick={() => setEditing(true)}>
          <Pencil /> Edit
        </Button>
      )}
      <DropdownMenu
        trigger={
          <Button size="icon" aria-label="Project actions">
            <MoreHorizontal />
          </Button>
        }
      >
        {can('projects.edit') && (
          <MenuItem icon={<Clock3 />} onSelect={() => update.mutate({ awaiting_client: !project.awaiting_client_since })}>
            {project.awaiting_client_since ? 'Client responded' : 'Mark waiting on client'}
          </MenuItem>
        )}
        {can('projects.archive') && project.status !== 'archived' && (
          <MenuItem icon={<Archive />} onSelect={() => setConfirm('archive')}>
            Archive project
          </MenuItem>
        )}
        {can('projects.archive') && project.status === 'archived' && (
          <MenuItem icon={<Archive />} onSelect={() => update.mutate({ status: 'active' })}>
            Restore project
          </MenuItem>
        )}
        {can('projects.delete') && (
          <>
            <MenuSeparator />
            <MenuItem icon={<Trash2 />} danger onSelect={() => setConfirm('delete')}>
              Delete project
            </MenuItem>
          </>
        )}
      </DropdownMenu>
      <ProjectFormDialog open={editing} onOpenChange={setEditing} project={project} onOfferMaintenance={() => setOfferPlan(true)} />
      {offerPlan && <PlanDialog projectId={project.id} onClose={() => setOfferPlan(false)} />}
      <ConfirmDialog
        open={confirm === 'archive'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Archive ${project.name}?`}
        description="Archived projects are hidden from lists and dashboards. All tasks, time and history are kept."
        confirmLabel="Archive"
        tone="primary"
        loading={update.isPending}
        onConfirm={() => update.mutate({ status: 'archived' })}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Delete ${project.name}?`}
        description="Deleting removes the project from every list. Prefer archiving if you might need its history."
        confirmLabel="Delete project"
        confirmText={project.code}
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </>
  )
}
