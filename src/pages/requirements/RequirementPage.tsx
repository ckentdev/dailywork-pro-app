import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bug, CheckCircle2, MoreHorizontal, Pencil, RotateCcw, Send, Sparkles, Trash2, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { AskAgent } from '@/components/ai/AskAgent'
import { RelatedDiagrams } from '@/components/diagrams/RelatedDiagrams'
import { CommentThread } from '@/components/comments/CommentThread'
import { Attachments } from '@/components/files/Attachments'
import { IssueFormDialog } from '@/components/issues/IssueFormDialog'
import { useUi } from '@/components/layout/ui-context'
import { RequirementFormDialog } from '@/components/requirements/RequirementFormDialog'
import { ActorName } from '@/components/ui/avatar'
import { Badge, PriorityBadge, RequirementStatusBadge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { ErrorState, InlineAlert, PageLoader } from '@/components/ui/feedback'
import { Checkbox, Input, Select, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuSeparator, Tabs } from '@/components/ui/menu'
import { DefinitionList, Page, PageHeader } from '@/components/ui/page'
import { useProjectMembers } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import { requirementPath } from '@/lib/requirement-path'
import type { Activity, Contact, Requirement, Resource } from '@/lib/types'
import { formatDate, timeAgo } from '@/lib/utils'

const DELIVERY_STATUSES = ['approved', 'in_development', 'testing', 'completed']

export function RequirementPage() {
  const { requirementId, projectId } = useParams()
  const id = Number(requirementId)
  const session = useSession()
  const { openTask } = useUi()
  const internal = !session.is_external
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [tab, setTab] = useState('comments')

  const { data: requirement, isLoading, error, refetch } = useQuery({
    queryKey: ['requirement', id],
    queryFn: () => api.get<Resource<Requirement>>(`/requirements/${id}`).then((r) => r.data),
  })

  const apply = (updated: Requirement) => {
    queryClient.setQueryData(['requirement', id], updated)
    void queryClient.invalidateQueries({ queryKey: ['requirements'] })
    void queryClient.invalidateQueries({ queryKey: ['requirement', id, 'activity'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: Record<string, unknown> }) => api.post<Resource<Requirement>>(`/requirements/${id}/${path}`, body ?? {}),
    onSuccess: ({ data }, { path }) => {
      apply(data)
      toast.success({ propose: 'Sent for approval', approve: 'Requirement approved', reject: 'Changes requested', reopen: 'Requirement reopened as a draft' }[path] ?? 'Updated')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const toggleCriterion = useMutation({
    mutationFn: ({ criterion, met }: { criterion: string; met: boolean }) => api.patch<Resource<Requirement>>(`/requirements/${id}/criteria/${criterion}`, { met }),
    onSuccess: ({ data }) => apply(data),
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => api.delete(`/requirements/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['requirements'] })
      toast.success('Requirement deleted')
      navigate(requirement?.project ? `/projects/${requirement.project.id}/requirements` : '/requirements')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !requirement) return <ErrorState error={error} onRetry={() => void refetch()} />

  const r = requirement
  if (r.project && projectId !== String(r.project.id)) {
    return <Navigate to={requirementPath(r.id, r.project.id)} replace />
  }
  const canEdit = Boolean(r.abilities.edit)
  const canToggle = canEdit && internal && DELIVERY_STATUSES.includes(r.status)
  const unmet = r.acceptance_criteria.filter((c) => !c.met)

  return (
    <Page>
      <PageHeader
        breadcrumbs={[
          { label: 'Requirements', to: r.project ? `/projects/${r.project.id}/requirements` : '/requirements' },
          ...(r.project ? [{ label: r.project.name, to: `/projects/${r.project.id}` }] : []),
          { label: r.key },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="mono-id text-slate-400">{r.key}</span>
            {r.title}
            <RequirementStatusBadge status={r.status} />
          </span>
        }
        actions={
          <>
            {canEdit && r.status === 'draft' && (
              <Button variant="primary" size="sm" loading={action.isPending && action.variables?.path === 'propose'} onClick={() => action.mutate({ path: 'propose' })}>
                <Send /> Send for approval
              </Button>
            )}
            {internal && <AskAgent kind="requirement_to_tasks" subjectType="requirement" subjectId={r.id} label="Ask Cora" />}
            {internal && <AskAgent kind="requirement_to_diagram" subjectType="requirement" subjectId={r.id} label="User flow" />}
            {r.abilities.create_tasks && DELIVERY_STATUSES.includes(r.status) && (
              <Button size="sm" variant={r.tasks?.length ? 'secondary' : 'primary'} onClick={() => setGenerating(true)}>
                <Sparkles /> Generate tasks
              </Button>
            )}
            {canEdit && (
              <Button size="sm" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
            )}
            <DropdownMenu
              trigger={
                <Button size="icon" aria-label="Requirement actions">
                  <MoreHorizontal />
                </Button>
              }
            >
              <MenuItem icon={<Bug />} onSelect={() => setReporting(true)}>
                Report a bug against this
              </MenuItem>
              {canEdit && internal && r.status !== 'draft' && (
                <MenuItem icon={<RotateCcw />} onSelect={() => action.mutate({ path: 'reopen' })}>
                  Reopen as draft
                </MenuItem>
              )}
              {r.abilities.delete && (
                <>
                  <MenuSeparator />
                  <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(true)}>
                    Delete requirement
                  </MenuItem>
                </>
              )}
            </DropdownMenu>
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-4">
          <ApprovalPanel requirement={r} onAction={(path, body) => action.mutate({ path, body })} pending={action.isPending} />

          <RelatedDiagrams type="requirement" id={r.id} />
          <Attachments type="requirement" id={r.id} />

          {r.description && (
            <Card>
              <CardBody>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-300">{r.description}</p>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Acceptance criteria" meta={r.acceptance_criteria.length ? `${r.criteria_met} of ${r.acceptance_criteria.length} met` : undefined} />
            {r.acceptance_criteria.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-400">No acceptance criteria yet. Add them before sending for approval.</p>
            ) : (
              <ol className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {r.acceptance_criteria.map((criterion, index) => {
                  const linked = (r.linked_tasks ?? []).filter((link) => link.criterion_id === criterion.id)
                  return (
                    <li key={criterion.id} className="px-4 py-2.5">
                      <div className="flex items-start gap-3">
                        <Checkbox
                          className="mt-0.5"
                          checked={criterion.met}
                          disabled={!canToggle || toggleCriterion.isPending}
                          onCheckedChange={(met) => toggleCriterion.mutate({ criterion: criterion.id, met })}
                          aria-label={`Mark criterion ${index + 1} as met`}
                        />
                        <span className={criterion.met ? 'text-sm text-slate-500 line-through' : 'text-sm text-slate-800 dark:text-slate-200'}>{criterion.text}</span>
                      </div>
                      {linked.length > 0 && (
                        <ul className="mt-1.5 ml-7 space-y-1">
                          {linked.map((link) => (
                            <li key={link.id}>
                              <button type="button" onClick={() => openTask(link.task.id)} className="text-left text-xs text-primary hover:underline">
                                {link.task.key} {link.task.title}
                                {link.task.parent ? ` · subtask of ${link.task.parent.key}` : ''}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
          </Card>

          <Card>
            <CardHeader title="Linked tasks" meta={r.linked_tasks?.length ? String(r.linked_tasks.length) : undefined} />
            <ManualLinks requirement={r} />
          </Card>

          <Card>
            <CardHeader
              title="Delivery tasks"
              meta={r.tasks_count ? `${r.tasks_done_count ?? 0} of ${r.tasks_count} done` : undefined}
              actions={r.open_issues_count ? <Badge tone="danger">{r.open_issues_count} open bug{r.open_issues_count === 1 ? '' : 's'}</Badge> : undefined}
            />
            <LinkedTasks requirement={r} />
          </Card>

          <Card>
            <CardBody>
              <Tabs
                className="mb-4"
                value={tab}
                onValueChange={setTab}
                tabs={[
                  { value: 'comments', label: 'Discussion' },
                  { value: 'activity', label: 'Activity' },
                ]}
              />
              {tab === 'comments' ? <CommentThread type="requirements" id={r.id} projectId={r.project?.id} /> : <RequirementActivity id={r.id} />}
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardBody>
              <DefinitionList
                items={[
                  { label: 'Project', value: r.project ? <Link to={`/projects/${r.project.id}`} className="hover:underline">{r.project.name}</Link> : '—' },
                  { label: 'Module', value: r.module?.name ?? '—' },
                  { label: 'Priority', value: <PriorityBadge priority={r.priority} /> },
                  ...(internal ? [{ label: 'Visibility', value: r.visibility === 'shared' ? 'Shared with client' : 'Internal only' }] : []),
                  { label: 'Created by', value: <ActorName actor={r.creator} fallback="—" /> },
                  { label: 'Created', value: formatDate(r.created_at) },
                  ...(r.approved_at
                    ? [{ label: 'Approved', value: `${formatDate(r.approved_at)} by ${r.approved_by_contact?.name ?? r.approved_by?.name ?? 'unknown'}` }]
                    : []),
                ]}
              />
            </CardBody>
          </Card>
          {unmet.length > 0 && DELIVERY_STATUSES.includes(r.status) && r.status !== 'completed' && (
            <p className="px-1 text-xs text-slate-500">The requirement completes automatically once every delivery task is done and no bugs are open.</p>
          )}
        </aside>
      </div>

      <RequirementFormDialog open={editing} onOpenChange={setEditing} requirement={r} />
      <IssueFormDialog open={reporting} onOpenChange={setReporting} defaults={{ projectId: r.project?.id, requirementId: r.id }} />
      {generating && <GenerateTasksDialog requirement={r} onClose={() => setGenerating(false)} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${r.key}?`}
        description="Linked tasks and bugs are kept but lose their link to this requirement."
        confirmLabel="Delete requirement"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Page>
  )
}

function ApprovalPanel({ requirement: r, onAction, pending }: { requirement: Requirement; onAction: (path: string, body?: Record<string, unknown>) => void; pending: boolean }) {
  const session = useSession()
  const internal = !session.is_external
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [contactId, setContactId] = useState('')
  const clientId = r.project?.client_id
  const { data: contacts = [] } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => api.get<Resource<Contact[]>>('/contacts').then((res) => res.data),
    enabled: internal && Boolean(r.abilities.approve) && Boolean(clientId) && ['draft', 'proposed'].includes(r.status),
  })
  const clientContacts = contacts.filter((c) => c.client_id === clientId)

  if (r.status === 'draft' && r.rejection_reason) {
    return (
      <InlineAlert tone="danger">
        <span className="font-medium">Changes requested:</span> {r.rejection_reason}
      </InlineAlert>
    )
  }

  const canApprove = Boolean(r.abilities.approve) && (r.status === 'proposed' || (internal && r.status === 'draft'))
  if (r.status !== 'proposed' && !canApprove) return null
  if (r.status === 'draft' && !r.acceptance_criteria.length) return null

  return (
    <div className="rounded-md border border-amber-200 bg-amber-50/60 px-4 py-3 dark:border-amber-900/50 dark:bg-amber-950/20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">{r.status === 'proposed' ? 'Waiting for approval' : 'Record approval'}</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {r.status === 'proposed'
              ? `Sent ${r.proposed_at ? timeAgo(r.proposed_at) : ''}. Review the acceptance criteria below, then approve or request changes.`
              : 'Approved outside the system? Record who approved it so delivery can start.'}
          </p>
        </div>
        {canApprove && !rejecting && (
          <div className="flex flex-wrap items-center gap-2">
            {internal && clientContacts.length > 0 && (
              <Select className="w-48" value={contactId} onChange={(e) => setContactId(e.target.value)} aria-label="Approved by contact">
                <option value="">Approved by me</option>
                {clientContacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    On behalf of {c.name}
                  </option>
                ))}
              </Select>
            )}
            {r.status === 'proposed' && (
              <Button size="sm" onClick={() => setRejecting(true)}>
                <XCircle /> Request changes
              </Button>
            )}
            <Button size="sm" variant="primary" loading={pending} onClick={() => onAction('approve', { contact_id: contactId ? Number(contactId) : null })}>
              <CheckCircle2 /> Approve
            </Button>
          </div>
        )}
      </div>
      {rejecting && (
        <div className="mt-3 space-y-2">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="What needs to change before this can be approved?" autoFocus />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setRejecting(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="danger" disabled={!reason.trim()} loading={pending} onClick={() => onAction('reject', { reason })}>
              Request changes
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function ManualLinks({ requirement: r }: { requirement: Requirement }) {
  const { openTask } = useUi()
  const queryClient = useQueryClient()
  const links = r.linked_tasks ?? []
  const remove = useMutation({
    mutationFn: (link: (typeof links)[number]) => api.delete(`/tasks/${link.task.id}/requirement-links/${link.id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['requirement', r.id] })
      void queryClient.invalidateQueries({ queryKey: ['requirements'] })
      void queryClient.invalidateQueries({ queryKey: ['task'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  if (links.length === 0) {
    return <p className="px-4 py-6 text-center text-sm text-slate-400">No tasks are linked. Open a task or subtask to associate it with this requirement.</p>
  }

  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
      {links.map((link) => (
        <li key={link.id} className="flex items-center gap-3 px-4 py-2">
          <button type="button" onClick={() => openTask(link.task.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left hover:underline">
            <span className="mono-id w-28 shrink-0 text-xs text-slate-500">{link.task.key}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{link.task.title}</span>
              <span className="block truncate text-xs text-slate-500">
                {link.criterion ? link.criterion.text : 'Entire requirement'}
                {link.task.parent ? ` · subtask of ${link.task.parent.key}` : ''}
              </span>
            </span>
          </button>
          <StatusBadge status={link.task.status} />
          {r.abilities.link_tasks && (
            <Button size="xs" variant="ghost" aria-label={`Remove link from ${link.task.key}`} onClick={() => remove.mutate(link)}>
              Remove
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

function LinkedTasks({ requirement: r }: { requirement: Requirement }) {
  const { openTask } = useUi()
  if (!r.tasks?.length) {
    return (
      <p className="px-4 py-6 text-center text-sm text-slate-400">
        {DELIVERY_STATUSES.includes(r.status) ? 'No tasks yet. Generate them from the acceptance criteria.' : 'Tasks can be created once the requirement is approved.'}
      </p>
    )
  }
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
      {r.tasks.map((task) => (
        <li key={task.id}>
          <button type="button" onClick={() => openTask(task.id)} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60">
            <span className="mono-id w-24 shrink-0 text-xs text-slate-500">{task.key}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{task.title}</span>
            <span className="hidden w-36 sm:block">
              <ActorName actor={task.assignee} />
            </span>
            <StatusBadge status={task.status} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function RequirementActivity({ id }: { id: number }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['requirement', id, 'activity'],
    queryFn: () => api.get<Resource<Activity[]>>(`/requirements/${id}/activity`).then((r) => r.data),
  })
  if (isLoading) return <PageLoader />
  return (
    <div className="-mx-3">
      <ActivityFeed items={data} showProject={false} />
    </div>
  )
}

interface DraftTask {
  key: string
  include: boolean
  title: string
  assignee: string
  estimate: string
}

function GenerateTasksDialog({ requirement: r, onClose }: { requirement: Requirement; onClose: () => void }) {
  const session = useSession()
  const queryClient = useQueryClient()
  const existing = new Set((r.tasks ?? []).map((t) => t.title.trim().toLowerCase()))
  const [rows, setRows] = useState<DraftTask[]>(() => {
    const fromCriteria = r.acceptance_criteria
      .filter((c) => !c.met && !existing.has(c.text.trim().toLowerCase()))
      .map((c) => ({ key: c.id, include: true, title: c.text.slice(0, 255), assignee: '', estimate: '' }))
    return fromCriteria.length ? fromCriteria : [{ key: 'new-0', include: true, title: '', assignee: '', estimate: '' }]
  })
  const { data: members = [] } = useProjectMembers(r.project?.id)

  const update = (key: string, patch: Partial<DraftTask>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const selected = rows.filter((row) => row.include && row.title.trim())

  const create = useMutation({
    mutationFn: () =>
      api.post<Resource<unknown[]>>(`/requirements/${r.id}/generate-tasks`, {
        tasks: selected.map((row) => ({
          title: row.title.trim(),
          description: `Delivers ${r.key}: ${r.title}`,
          assignee: row.assignee || null,
          estimate_minutes: row.estimate ? Math.round(Number(row.estimate) * 60) : null,
          priority: r.priority,
        })),
      }),
    onSuccess: ({ data }) => {
      for (const key of [['requirement', r.id], ['requirements'], ['tasks'], ['project', r.project?.id], ['dashboard'], ['my-day']]) {
        void queryClient.invalidateQueries({ queryKey: key })
      }
      toast.success(`${data.length} task${data.length === 1 ? '' : 's'} created`)
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Generate delivery tasks"
      description={`Each task is linked to ${r.key}. Unmet acceptance criteria are suggested as starting points.`}
      size="lg"
      footer={
        <>
          <Button size="sm" className="mr-auto" variant="ghost" onClick={() => setRows((current) => [...current, { key: `new-${current.length}`, include: true, title: '', assignee: '', estimate: '' }])}>
            Add another task
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!selected.length} loading={create.isPending} onClick={() => create.mutate()}>
            Create {selected.length || ''} task{selected.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <div className="space-y-2">
        <div className="hidden grid-cols-[20px_1fr_160px_80px] gap-2 text-xs font-medium text-slate-500 sm:grid">
          <span />
          <span>Task</span>
          <span>Assignee</span>
          <span>Hours</span>
        </div>
        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-[20px_1fr] items-center gap-2 sm:grid-cols-[20px_1fr_160px_80px]">
            <Checkbox checked={row.include} onCheckedChange={(include) => update(row.key, { include })} aria-label="Include task" />
            <Input value={row.title} onChange={(e) => update(row.key, { title: e.target.value })} placeholder="Task title" />
            <Select value={row.assignee} onChange={(e) => update(row.key, { assignee: e.target.value })} aria-label="Assignee" className="col-start-2 sm:col-start-auto">
              <option value="">Unassigned</option>
              <option value={`user:${session.user.id}`}>Me</option>
              {members
                .filter((m) => m.member && !(m.member.type === 'user' && m.member.id === session.user.id))
                .map((m) => (
                  <option key={m.id} value={`${m.member!.type}:${m.member!.id}`}>
                    {m.member!.name}
                  </option>
                ))}
            </Select>
            <Input value={row.estimate} onChange={(e) => update(row.key, { estimate: e.target.value })} inputMode="decimal" placeholder="—" aria-label="Estimate hours" className="col-start-2 sm:col-start-auto" />
          </div>
        ))}
      </div>
    </Dialog>
  )
}
