import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Eye, EyeOff, MoreHorizontal, Pencil, Plus, Rocket, Send, Sparkles, Trash2, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { CommentThread } from '@/components/comments/CommentThread'
import { Attachments } from '@/components/files/Attachments'
import { DeployDialog } from '@/components/deployments/DeployDialog'
import { RunSummaryBar } from '@/components/qa/RunSummaryBar'
import { ChangelogView } from '@/components/releases/Changelog'
import { PublishDialog } from '@/components/releases/ReleaseDialogs'
import { useUi } from '@/components/layout/ui-context'
import { Badge, DeploymentStatusBadge, EnvironmentBadge, ReleaseStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, Tabs } from '@/components/ui/menu'
import { DefinitionList, Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { CHANGELOG_TYPES } from '@/lib/constants'
import type { Activity, ChangelogEntry, ChangelogType, Release, Resource } from '@/lib/types'
import { cn, formatDate, timeAgo } from '@/lib/utils'

export function ReleasePage() {
  const { releaseId } = useParams()
  const id = Number(releaseId)
  const session = useSession()
  const internal = !session.is_external
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('comments')
  const [publishing, setPublishing] = useState(false)
  const [deploying, setDeploying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const { data: release, isLoading, error, refetch } = useQuery({
    queryKey: ['release', id],
    queryFn: () => api.get<Resource<Release>>(`/releases/${id}`).then((r) => r.data),
  })

  const collect = useMutation({
    mutationFn: () => api.post<Resource<Release> & { meta: { added: number } }>(`/releases/${id}/collect`),
    onSuccess: (response) => {
      queryClient.setQueryData(['release', id], response.data)
      toast.success(response.meta.added ? `Added ${response.meta.added} change${response.meta.added === 1 ? '' : 's'}` : 'Nothing new to collect')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => api.delete(`/releases/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['releases'] })
      toast.success('Draft deleted')
      navigate('/releases')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !release) return <ErrorState error={error} onRetry={() => void refetch()} />

  const editable = Boolean(release.abilities.edit)

  return (
    <Page>
      <PageHeader
        breadcrumbs={[
          { label: internal ? 'Releases' : "What's new", to: '/releases' },
          ...(release.project ? [{ label: release.project.name, to: `/projects/${release.project.id}/releases` }] : []),
          { label: `v${release.version}` },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-slate-400">v{release.version}</span>
            {release.title ?? (internal ? <span className="text-slate-400">Untitled release</span> : null)}
          </span>
        }
        meta={
          <span className="flex flex-wrap items-center gap-2">
            {internal && <ReleaseStatusBadge status={release.status} />}
            <span>{release.released_at ? `Released ${formatDate(release.released_at, { month: 'long', day: 'numeric', year: 'numeric' })}` : `Drafted ${timeAgo(release.created_at)} by ${release.creator?.name ?? 'unknown'}`}</span>
          </span>
        }
        actions={
          internal && (
            <>
              {release.abilities.publish && (
                <Button size="sm" variant="primary" onClick={() => setPublishing(true)}>
                  <Send /> Publish
                </Button>
              )}
              {release.abilities.deploy && (
                <Button size="sm" variant={release.abilities.publish ? 'secondary' : 'primary'} onClick={() => setDeploying(true)}>
                  <Rocket /> Record deploy
                </Button>
              )}
              {editable && (
                <Button size="sm" onClick={() => setEditing(true)}>
                  <Pencil /> Edit
                </Button>
              )}
              {release.abilities.delete && (
                <DropdownMenu
                  trigger={
                    <Button size="icon" aria-label="Release actions">
                      <MoreHorizontal />
                    </Button>
                  }
                >
                  <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(true)}>
                    Delete draft
                  </MenuItem>
                </DropdownMenu>
              )}
            </>
          )
        }
      />

      <div className={cn('grid gap-4', internal && 'lg:grid-cols-[1fr_300px]')}>
        <div className="min-w-0 space-y-4">
          <Attachments type="release" id={release.id} />
          {release.notes && (
            <Card>
              <CardBody>
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-300">{release.notes}</p>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Changelog"
              meta={release.entries ? `${release.entries.length}` : undefined}
              actions={
                editable && (
                  <Button size="sm" variant="ghost" loading={collect.isPending} onClick={() => collect.mutate()}>
                    <Sparkles /> Collect finished work
                  </Button>
                )
              }
            />
            <CardBody>{editable ? <ChangelogEditor release={release} /> : <ChangelogView entries={release.entries ?? []} />}</CardBody>
          </Card>

          <Card>
            <CardBody>
              <Tabs
                className="mb-4"
                value={tab}
                onValueChange={setTab}
                tabs={[
                  { value: 'comments', label: `Discussion${release.comments_count ? ` ${release.comments_count}` : ''}` },
                  { value: 'activity', label: 'Activity' },
                ]}
              />
              {tab === 'comments' ? <CommentThread type="releases" id={release.id} projectId={release.project?.id} /> : <ReleaseActivity id={release.id} />}
            </CardBody>
          </Card>
        </div>

        {internal && (
          <aside className="space-y-4">
            {release.status === 'draft' && <GateCard warnings={release.gate ?? []} />}
            <Card>
              <CardHeader title="Test runs" />
              <CardBody className="space-y-2 text-sm">
                {release.test_runs?.length ? (
                  release.test_runs.map((run) => (
                    <Link key={run.id} to={`/qa/runs/${run.id}`} className="block rounded p-1.5 -mx-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate">{run.name}</span>
                        {run.status === 'in_progress' && <Badge tone="info">In progress</Badge>}
                      </span>
                      <span className="mt-1 flex items-center gap-2">
                        <RunSummaryBar summary={run.summary} />
                        {run.summary.failed > 0 && <span className="text-xs text-red-600">{run.summary.failed} failed</span>}
                      </span>
                    </Link>
                  ))
                ) : (
                  <p className="text-slate-400">No test run is linked. Start one from a QA suite and choose this release.</p>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Deployments" />
              <CardBody className="space-y-2 text-sm">
                {release.deployments?.length ? (
                  release.deployments.map((deployment) => (
                    <Link key={deployment.id} to={`/deployments/${deployment.id}`} className="-mx-1.5 flex items-center gap-2 rounded p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      {deployment.environment && <EnvironmentBadge kind={deployment.environment.kind} name={deployment.environment.name} />}
                      <DeploymentStatusBadge status={deployment.status} />
                      <span className="ml-auto text-xs text-slate-500">{timeAgo(deployment.started_at)}</span>
                    </Link>
                  ))
                ) : (
                  <p className="text-slate-400">Not deployed anywhere yet.</p>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardBody>
                <DefinitionList
                  items={[
                    { label: 'Project', value: release.project ? <Link to={`/projects/${release.project.id}`} className="hover:underline">{release.project.name}</Link> : '—' },
                    { label: 'Commit', value: release.commit_sha ? <span className="font-mono text-xs">{release.commit_sha.slice(0, 12)}</span> : '—' },
                    { label: 'Drafted by', value: release.creator?.name ?? '—' },
                    ...(release.released_by ? [{ label: 'Published by', value: release.released_by.name }] : []),
                    ...(release.gate_override_reason ? [{ label: 'Shipped past QA because', value: <span className="text-amber-700 dark:text-amber-400">{release.gate_override_reason}</span> }] : []),
                  ]}
                />
              </CardBody>
            </Card>
          </aside>
        )}
      </div>

      {publishing && <PublishDialog release={release} onClose={() => setPublishing(false)} />}
      {deploying && <DeployDialog projectId={release.project?.id} releaseId={release.id} onClose={() => setDeploying(false)} />}
      {editing && <EditReleaseDialog release={release} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete draft v${release.version}?`}
        description="The draft and its changelog are removed. Tasks and bugs are not affected."
        confirmLabel="Delete draft"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Page>
  )
}

function GateCard({ warnings }: { warnings: string[] }) {
  return (
    <Card>
      <CardHeader title="QA gate" />
      <CardBody className="text-sm">
        {warnings.length === 0 ? (
          <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4" /> Ready to ship
          </p>
        ) : (
          <ul className="space-y-1.5">
            {warnings.map((warning) => (
              <li key={warning} className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                {warning}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function ChangelogEditor({ release }: { release: Release }) {
  const queryClient = useQueryClient()
  const { openTask } = useUi()
  const navigate = useNavigate()
  const [type, setType] = useState<ChangelogType>('added')
  const [body, setBody] = useState('')
  const entries = release.entries ?? []
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['release', release.id] })

  const add = useMutation({
    mutationFn: () => api.post(`/releases/${release.id}/entries`, { type, body: body.trim(), visibility: 'shared' }),
    onSuccess: () => {
      setBody('')
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const update = useMutation({
    mutationFn: ({ entry, changes }: { entry: ChangelogEntry; changes: Partial<Pick<ChangelogEntry, 'type' | 'body' | 'visibility'>> }) => api.patch(`/releases/${release.id}/entries/${entry.id}`, changes),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: (entry: ChangelogEntry) => api.delete(`/releases/${release.id}/entries/${entry.id}`),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <div className="space-y-4">
      {entries.length === 0 && <p className="text-sm text-slate-400">No changes yet. Collect finished work or add entries by hand.</p>}
      {CHANGELOG_TYPES.map((group) => {
        const items = entries.filter((entry) => entry.type === group.value)
        if (items.length === 0) return null
        return (
          <section key={group.value}>
            <Badge tone={group.tone}>{group.label}</Badge>
            <ul className="mt-1.5 divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((entry) => (
                <li key={entry.id} className="group flex items-center gap-2 py-1">
                  <Input
                    key={`${entry.id}-${entry.body}`}
                    defaultValue={entry.body}
                    aria-label="Change description"
                    className={cn('h-7 border-transparent bg-transparent hover:border-slate-200 dark:bg-transparent', entry.visibility === 'internal' && 'text-slate-500')}
                    onBlur={(e) => {
                      const value = e.target.value.trim()
                      if (value && value !== entry.body) update.mutate({ entry, changes: { body: value } })
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                  {entry.task && (
                    <button type="button" onClick={() => openTask(entry.task!.id)} className="mono-id shrink-0 text-xs text-slate-500 hover:underline">
                      {entry.task.key}
                    </button>
                  )}
                  {entry.issue && (
                    <button type="button" onClick={() => navigate(`/issues/${entry.issue!.id}`)} className="mono-id shrink-0 text-xs text-slate-500 hover:underline">
                      {entry.issue.key}
                    </button>
                  )}
                  <Select value={entry.type} onChange={(e) => update.mutate({ entry, changes: { type: e.target.value as ChangelogType } })} className="h-7 w-28 text-xs" aria-label="Change type">
                    {CHANGELOG_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="icon"
                    variant="ghost"
                    title={entry.visibility === 'shared' ? 'Shared with client. Click to make internal.' : 'Internal only. Click to share with client.'}
                    aria-label={entry.visibility === 'shared' ? 'Make internal' : 'Share with client'}
                    onClick={() => update.mutate({ entry, changes: { visibility: entry.visibility === 'shared' ? 'internal' : 'shared' } })}
                  >
                    {entry.visibility === 'shared' ? <Eye /> : <EyeOff className="text-slate-400" />}
                  </Button>
                  <Button size="icon" variant="ghost" aria-label="Remove change" onClick={() => remove.mutate(entry)}>
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      <form
        className="flex gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"
        onSubmit={(e) => {
          e.preventDefault()
          if (body.trim()) add.mutate()
        }}
      >
        <Select value={type} onChange={(e) => setType(e.target.value as ChangelogType)} className="w-32" aria-label="New change type">
          {CHANGELOG_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        <Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Describe the change for the client…" aria-label="New change" />
        <Button type="submit" disabled={!body.trim()} loading={add.isPending}>
          <Plus /> Add
        </Button>
      </form>
      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <Eye className="size-3" /> shared with the client once published · <EyeOff className="size-3" /> internal only
      </p>
    </div>
  )
}

function EditReleaseDialog({ release, onClose }: { release: Release; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [version, setVersion] = useState(release.version)
  const [title, setTitle] = useState(release.title ?? '')
  const [notes, setNotes] = useState(release.notes ?? '')
  const [commit, setCommit] = useState(release.commit_sha ?? '')

  const save = useMutation({
    mutationFn: () => api.patch<Resource<Release>>(`/releases/${release.id}`, { version, title: title || null, notes: notes || null, commit_sha: commit || null }),
    onSuccess: ({ data }) => {
      queryClient.setQueryData(['release', release.id], data)
      void queryClient.invalidateQueries({ queryKey: ['releases'] })
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Edit release"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!version.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Version">{(id) => <Input id={id} value={version} onChange={(e) => setVersion(e.target.value)} className="font-mono" />}</Field>
          <Field label="Commit" optional>
            {(id) => <Input id={id} value={commit} onChange={(e) => setCommit(e.target.value)} className="font-mono" placeholder="a1b2c3d" />}
          </Field>
        </div>
        <Field label="Title" optional>
          {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <Field label="Release notes" optional hint="Shown to the client above the changelog once published.">
          {(id) => <Textarea id={id} rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  )
}

function ReleaseActivity({ id }: { id: number }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['release', id, 'activity'],
    queryFn: () => api.get<Resource<Activity[]>>(`/releases/${id}/activity`).then((r) => r.data),
  })
  if (isLoading) return <PageLoader />
  return (
    <div className="-mx-3">
      <ActivityFeed items={data} showProject={false} />
    </div>
  )
}
