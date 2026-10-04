import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, FlaskConical, ListPlus, MoreHorizontal, Pencil, RotateCcw, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { AskAgent } from '@/components/ai/AskAgent'
import { CommentThread } from '@/components/comments/CommentThread'
import { Attachments } from '@/components/files/Attachments'
import { IssueFormDialog } from '@/components/issues/IssueFormDialog'
import { useUi } from '@/components/layout/ui-context'
import { ActorName } from '@/components/ui/avatar'
import { IssueStatusBadge, PriorityBadge, SeverityBadge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { DropdownMenu, MenuItem, MenuSeparator, Tabs } from '@/components/ui/menu'
import { DefinitionList, Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { ENVIRONMENTS, ISSUE_STATUSES } from '@/lib/constants'
import type { Activity, Issue, IssueStatus, Resource, Task } from '@/lib/types'
import { cn, formatDate, formatDateTime } from '@/lib/utils'

const FLOW: IssueStatus[] = ['open', 'investigating', 'in_progress', 'fixed', 'qa_testing', 'verified', 'closed']

const NEXT: Record<IssueStatus, IssueStatus[]> = {
  open: ['investigating', 'in_progress'],
  reopened: ['investigating', 'in_progress'],
  investigating: ['in_progress'],
  in_progress: ['fixed'],
  fixed: ['qa_testing', 'verified'],
  qa_testing: ['verified', 'reopened'],
  verified: ['closed', 'reopened'],
  closed: ['reopened'],
}

const ACTION_LABEL: Partial<Record<IssueStatus, string>> = {
  investigating: 'Start investigating',
  in_progress: 'Start fixing',
  fixed: 'Mark fixed',
  qa_testing: 'Send to QA',
  verified: 'Verify fix',
  closed: 'Close',
  reopened: 'Reopen',
}

function allowed(from: IssueStatus, to: IssueStatus): boolean {
  if (from === to) return false
  if (to === 'reopened') return ['fixed', 'qa_testing', 'verified', 'closed'].includes(from)
  if (to === 'verified') return ['fixed', 'qa_testing'].includes(from)
  return true
}

export function IssuePage() {
  const { issueId } = useParams()
  const id = Number(issueId)
  const session = useSession()
  const internal = !session.is_external
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { openTask } = useUi()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [tab, setTab] = useState('comments')

  const { data: issue, isLoading, error, refetch } = useQuery({
    queryKey: ['issue', id],
    queryFn: () => api.get<Resource<Issue>>(`/issues/${id}`).then((r) => r.data),
  })

  const refreshLists = () => {
    for (const key of [['issues'], ['issue', id, 'activity'], ['dashboard'], ['requirement']]) {
      void queryClient.invalidateQueries({ queryKey: key })
    }
  }

  const setStatus = useMutation({
    mutationFn: (status: IssueStatus) => api.patch<Resource<Issue>>(`/issues/${id}/status`, { status }),
    onSuccess: ({ data }) => {
      queryClient.setQueryData(['issue', id], data)
      refreshLists()
      toast.success(`${data.key} is now ${data.status_label.toLowerCase()}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const createTask = useMutation({
    mutationFn: () => api.post<Resource<Task>>(`/issues/${id}/create-task`),
    onSuccess: ({ data: task }) => {
      void queryClient.invalidateQueries({ queryKey: ['issue', id] })
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      refreshLists()
      toast.success(`${task.key} created for the fix`, { action: { label: 'Open', onClick: () => openTask(task.id) } })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => api.delete(`/issues/${id}`),
    onSuccess: () => {
      refreshLists()
      toast.success('Bug deleted')
      navigate('/issues')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !issue) return <ErrorState error={error} onRetry={() => void refetch()} />

  const canEdit = Boolean(issue.abilities.edit)
  const nextSteps = canEdit ? NEXT[issue.status].filter((s) => allowed(issue.status, s)) : []

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Issues', to: '/issues' }, ...(issue.project ? [{ label: issue.project.name, to: `/projects/${issue.project.id}/issues` }] : []), { label: issue.key }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="mono-id text-slate-400">{issue.key}</span>
            {issue.title}
          </span>
        }
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={issue.severity} />
            <IssueStatusBadge status={issue.status} />
            <span>
              Reported by {issue.reporter?.name ?? 'unknown'} · {formatDateTime(issue.created_at)}
            </span>
            {issue.reopen_count > 0 && <span className="text-red-600">Reopened {issue.reopen_count}×</span>}
          </span>
        }
        actions={
          <>
            {internal && <AskAgent kind="bug_analysis" subjectType="issue" subjectId={issue.id} label="Ask Atlas" />}
            {nextSteps.map((status, index) => (
              <Button
                key={status}
                size="sm"
                variant={index === 0 && status !== 'reopened' ? 'primary' : 'secondary'}
                loading={setStatus.isPending && setStatus.variables === status}
                onClick={() => setStatus.mutate(status)}
              >
                {status === 'reopened' && <RotateCcw />}
                {ACTION_LABEL[status]}
              </Button>
            ))}
            {!canEdit && issue.abilities.reopen && (
              <Button size="sm" onClick={() => setStatus.mutate('reopened')} loading={setStatus.isPending}>
                <RotateCcw /> Still broken? Reopen
              </Button>
            )}
            {canEdit && (
              <DropdownMenu
                trigger={
                  <Button size="sm" variant="ghost">
                    Status <ChevronDown />
                  </Button>
                }
              >
                {ISSUE_STATUSES.map((s) => (
                  <MenuItem key={s.value} disabled={!allowed(issue.status, s.value)} onSelect={() => setStatus.mutate(s.value)}>
                    {s.label}
                  </MenuItem>
                ))}
              </DropdownMenu>
            )}
            {canEdit && (
              <Button size="sm" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
            )}
            {(issue.abilities.create_task || issue.abilities.delete) && (
              <DropdownMenu
                trigger={
                  <Button size="icon" aria-label="Bug actions">
                    <MoreHorizontal />
                  </Button>
                }
              >
                {issue.abilities.create_task && !issue.task && (
                  <MenuItem icon={<ListPlus />} onSelect={() => createTask.mutate()}>
                    Create fix task
                  </MenuItem>
                )}
                {issue.abilities.delete && (
                  <>
                    <MenuSeparator />
                    <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(true)}>
                      Delete bug
                    </MenuItem>
                  </>
                )}
              </DropdownMenu>
            )}
          </>
        }
      />

      <StatusFlow status={issue.status} />
      <Attachments type="issue" id={issue.id} />

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardBody className="space-y-4">
              <ReportSection title="Steps to reproduce" body={issue.steps_to_reproduce} />
              <div className="grid gap-4 sm:grid-cols-2">
                <ReportSection title="Expected" body={issue.expected_result} />
                <ReportSection title="Actual" body={issue.actual_result} tone="danger" />
              </div>
              {issue.description && <ReportSection title="Notes" body={issue.description} />}
              {!issue.steps_to_reproduce && !issue.expected_result && !issue.actual_result && !issue.description && <p className="text-sm text-slate-400">No reproduction details were provided.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardBody>
              <Tabs
                className="mb-4"
                value={tab}
                onValueChange={setTab}
                tabs={[
                  { value: 'comments', label: `Discussion${issue.comments_count ? ` ${issue.comments_count}` : ''}` },
                  { value: 'activity', label: 'Activity' },
                ]}
              />
              {tab === 'comments' ? <CommentThread type="issues" id={issue.id} projectId={issue.project?.id} /> : <IssueActivity id={issue.id} />}
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardBody>
              <DefinitionList
                items={[
                  { label: 'Project', value: issue.project ? <Link to={`/projects/${issue.project.id}`} className="hover:underline">{issue.project.name}</Link> : '—' },
                  { label: 'Environment', value: ENVIRONMENTS.find((e) => e.value === issue.environment)?.label ?? issue.environment },
                  { label: 'Priority', value: <PriorityBadge priority={issue.priority} /> },
                  ...(internal ? [{ label: 'Assignee', value: <ActorName actor={issue.assignee} /> }] : []),
                  { label: 'Module', value: issue.module?.name ?? '—' },
                  ...(issue.url ? [{ label: 'URL', value: <a href={issue.url} target="_blank" rel="noreferrer noopener" className="break-all text-accent-600 hover:underline">{issue.url}</a> }] : []),
                  ...(issue.browser ? [{ label: 'Browser', value: issue.browser }] : []),
                  ...(issue.device ? [{ label: 'Device', value: issue.device }] : []),
                  ...(issue.os ? [{ label: 'OS', value: issue.os }] : []),
                  ...(internal ? [{ label: 'Visibility', value: issue.visibility === 'shared' ? 'Shared with client' : 'Internal only' }] : []),
                  ...(issue.resolved_at ? [{ label: 'Fixed', value: formatDate(issue.resolved_at) }] : []),
                  ...(issue.closed_at ? [{ label: 'Closed', value: formatDate(issue.closed_at) }] : []),
                ]}
              />
            </CardBody>
          </Card>
          <Card>
            <CardBody className="space-y-3 text-sm">
              <h2 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Links</h2>
              <LinkRow label="Requirement">
                {issue.requirement ? (
                  <Link to={`/requirements/${issue.requirement.id}`} className="hover:underline">
                    <span className="mono-id text-xs text-slate-500">{issue.requirement.key}</span> {issue.requirement.title}
                  </Link>
                ) : null}
              </LinkRow>
              <LinkRow label="Fix task">
                {issue.task ? (
                  <button type="button" onClick={() => openTask(issue.task!.id)} className="flex w-full items-center gap-2 text-left hover:underline">
                    <span className="mono-id text-xs text-slate-500">{issue.task.key}</span>
                    <span className="min-w-0 flex-1 truncate">{issue.task.title}</span>
                    <StatusBadge status={issue.task.status} />
                  </button>
                ) : issue.abilities.create_task ? (
                  <Button size="xs" loading={createTask.isPending} onClick={() => createTask.mutate()}>
                    <ListPlus /> Create fix task
                  </Button>
                ) : null}
              </LinkRow>
              {issue.source_test && (
                <LinkRow label="Found by">
                  <Link to={`/qa/runs/${issue.source_test.run_id}`} className="flex items-start gap-1.5 hover:underline">
                    <FlaskConical className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                    <span>
                      {issue.source_test.case_title}
                      <span className="block text-xs text-slate-500">{issue.source_test.run_name}</span>
                    </span>
                  </Link>
                </LinkRow>
              )}
            </CardBody>
          </Card>
        </aside>
      </div>

      <IssueFormDialog open={editing} onOpenChange={setEditing} issue={issue} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${issue.key}?`}
        description="The bug is removed from lists. Its fix task, if any, is kept."
        confirmLabel="Delete bug"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Page>
  )
}

function StatusFlow({ status }: { status: IssueStatus }) {
  const current = status === 'reopened' ? 0 : FLOW.indexOf(status)
  return (
    <ol className="mb-4 flex overflow-x-auto rounded-md border border-slate-200 bg-white text-xs dark:border-slate-800 dark:bg-slate-900" aria-label="Bug workflow">
      {FLOW.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? 'step' : undefined}
          className={cn(
            'flex-1 border-r border-slate-100 px-3 py-2 text-center whitespace-nowrap last:border-r-0 dark:border-slate-800',
            index < current && 'text-slate-500',
            index === current && 'bg-slate-900 font-medium text-white dark:bg-slate-100 dark:text-slate-900',
            index > current && 'text-slate-400',
          )}
        >
          {index === 0 && status === 'reopened' ? 'Reopened' : ISSUE_STATUSES.find((s) => s.value === step)?.label}
        </li>
      ))}
    </ol>
  )
}

function ReportSection({ title, body, tone }: { title: string; body: string | null; tone?: 'danger' }) {
  if (!body) return null
  return (
    <section>
      <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</h3>
      <p className={cn('text-sm leading-relaxed whitespace-pre-wrap', tone === 'danger' ? 'text-red-700 dark:text-red-400' : 'text-slate-700 dark:text-slate-300')}>{body}</p>
    </section>
  )
}

function LinkRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-0.5 text-xs text-slate-500">{label}</p>
      {children ?? <p className="text-slate-400">—</p>}
    </div>
  )
}

function IssueActivity({ id }: { id: number }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['issue', id, 'activity'],
    queryFn: () => api.get<Resource<Activity[]>>(`/issues/${id}/activity`).then((r) => r.data),
  })
  if (isLoading) return <PageLoader />
  return (
    <div className="-mx-3">
      <ActivityFeed items={data} showProject={false} />
    </div>
  )
}
