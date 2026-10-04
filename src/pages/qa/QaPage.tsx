import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FlaskConical, Plus, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { AskAgent } from '@/components/ai/AskAgent'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { Page } from '@/components/ui/page'
import { useProjectOptions } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import { ENVIRONMENTS, PROJECT_PHASES, SUITE_TYPES } from '@/lib/constants'
import type { RepoCheck, Resource, TestRun, TestSuite } from '@/lib/types'
import { cn, timeAgo } from '@/lib/utils'
import { useProject } from '@/pages/projects/ProjectLayout'

const suiteTypeLabel = (type: string) => SUITE_TYPES.find((t) => t.value === type)?.label ?? type
const envLabel = (env: string) => ENVIRONMENTS.find((e) => e.value === env)?.label ?? env

function QaOverview({ projectId, canCreate, meta }: { projectId?: number; canCreate: boolean; meta?: string }) {
  const [creating, setCreating] = useState(false)
  const suites = useQuery({
    queryKey: ['qa', 'suites', projectId ?? 'all'],
    queryFn: () => api.get<Resource<TestSuite[]>>('/qa/suites', { project_id: projectId }).then((r) => r.data),
  })
  const runs = useQuery({
    queryKey: ['qa', 'runs', projectId ?? 'all'],
    queryFn: () => api.get<Resource<TestRun[]>>('/qa/runs', { project_id: projectId, limit: 20 }).then((r) => r.data),
  })

  const suiteCount = suites.data?.length ?? 0
  const caseCount = suites.data?.reduce((total, suite) => total + (suite.cases_count ?? 0), 0) ?? 0
  const runTotals = runs.data?.reduce((total, run) => ({ passed: total.passed + run.summary.passed, all: total.all + run.summary.total }), { passed: 0, all: 0 })
  const passRate = runTotals && runTotals.all > 0 ? `${Math.round((runTotals.passed / runTotals.all) * 100)}%` : '–'
  const stats = [
    { label: 'Test suites', value: suites.data ? suiteCount : '–' },
    { label: 'Test cases', value: suites.data ? caseCount : '–' },
    { label: 'Runs', value: runs.data ? runs.data.length : '–' },
    { label: 'Pass rate', value: runs.data ? passRate : '–' },
  ]

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-headline-lg">QA & Testing</h1>
          <p className="mt-1 text-text-muted">{meta ?? 'Repeatable test suites and the results of every run.'}</p>
        </div>
        {canCreate && (
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus /> New suite
          </Button>
        )}
      </div>

      <section className="grid grid-cols-2 overflow-hidden rounded-lg border border-border bg-surface md:grid-cols-4" aria-label="Testing summary">
        {stats.map((stat, index) => (
          <div key={stat.label} className={cn('px-4 py-3', index % 2 === 1 && 'border-l border-border', index >= 2 && 'border-t border-border md:border-t-0', index >= 2 && 'md:border-l')}>
            <span className="text-body-sm text-text-muted">{stat.label}</span>
            <b className="block text-[22px] leading-snug font-semibold tabular-nums">{stat.value}</b>
          </div>
        ))}
      </section>

      <RepositoryTests projectId={projectId} />

      <div className="grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <h2 className="text-headline-md">Test suites</h2>
            <span className="rounded-sm bg-surface-hover px-1.5 text-xs text-text-muted">{suites.data ? suiteCount : '–'}</span>
            <span className="flex-1" />
            {canCreate && (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus /> New suite
              </Button>
            )}
          </div>
          {suites.error ? (
            <ErrorState error={suites.error} onRetry={() => void suites.refetch()} />
          ) : !suites.data ? (
            <SkeletonRows rows={4} />
          ) : suites.data.length === 0 ? (
            <div className="flex flex-col gap-5 px-6 py-8">
              <div>
                <h3 className="text-lg font-semibold">Build your first test suite</h3>
                <p className="mt-1 max-w-[56ch] text-text-muted">Group repeatable test cases into suites, then run them before each release to catch regressions early.</p>
              </div>
              <ol className="grid gap-3 md:grid-cols-3">
                {[
                  ['Create a suite', 'Name it after a feature or flow.'],
                  ['Add test cases', 'Write the steps and the expected result.'],
                  ['Run and record', 'Mark each case as passed or failed.'],
                ].map(([title, hint], index) => (
                  <li key={title} className="flex flex-col gap-1 rounded-lg border border-dashed border-border p-3">
                    <b className="flex items-center gap-2 font-semibold">
                      <span className="grid size-[22px] place-items-center rounded-full bg-primary-subtle text-xs text-primary">{index + 1}</span>
                      {title}
                    </b>
                    <span className="text-body-sm text-text-muted">{hint}</span>
                  </li>
                ))}
              </ol>
              {canCreate && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="primary" onClick={() => setCreating(true)}>
                    <Plus /> Create first suite
                  </Button>
                  {projectId && <AskAgent kind="qa_generation" subjectType="project" subjectId={projectId} label="Draft with Aria" />}
                </div>
              )}
            </div>
          ) : (
            <div aria-live="polite">
              {suites.data.map((suite) => {
                const cases = suite.cases_count ?? 0
                return (
                  <div key={suite.id} className="flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0 hover:bg-surface-hover">
                    <FlaskConical className="size-[18px] shrink-0 text-primary" aria-hidden />
                    <Link to={`/qa/suites/${suite.id}`} className="min-w-0 flex-1">
                      <b className="block truncate leading-snug font-semibold">{suite.name}</b>
                      <span className="block truncate text-body-sm text-text-muted">
                        {cases === 0 ? 'No cases yet' : `${cases} ${cases === 1 ? 'case' : 'cases'}`}
                        {!projectId && suite.project ? ` · ${suite.project.name}` : ''}
                        {` · ${suiteTypeLabel(suite.type)}`}
                      </span>
                    </Link>
                    {suite.abilities.edit && (
                      <Button size="sm" asChild>
                        <Link to={`/qa/suites/${suite.id}?case=new`}>
                          <Plus /> Add case
                        </Link>
                      </Button>
                    )}
                    <Button size="sm" asChild={cases > 0 && Boolean(suite.abilities.execute)} disabled={cases === 0 || !suite.abilities.execute} title={cases === 0 ? 'Add a case to run this suite' : undefined}>
                      {cases > 0 && suite.abilities.execute ? <Link to={`/qa/suites/${suite.id}?run=1`}>Run</Link> : <span>Run</span>}
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-headline-md">Recent runs</h2>
            </div>
            {runs.error ? (
              <ErrorState error={runs.error} onRetry={() => void runs.refetch()} />
            ) : !runs.data ? (
              <SkeletonRows rows={3} />
            ) : runs.data.length === 0 ? (
              <p className="px-4 py-4 text-body-sm text-text-muted">No test runs yet. Open a suite and start a run.</p>
            ) : (
              <div aria-live="polite">
                {runs.data.map((run) => {
                  const passed = run.status === 'completed' && run.summary.failed === 0 && run.summary.pending === 0
                  return (
                    <Link key={run.id} to={`/qa/runs/${run.id}`} className="flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0 hover:bg-surface-hover">
                      <span className="min-w-0 flex-1">
                        <b className="block truncate leading-snug font-semibold">{run.name}</b>
                        <span className="block truncate text-body-sm text-text-muted">
                          {run.summary.passed}/{run.summary.total} passed · {envLabel(run.environment)}
                          {run.started_at ? ` · ${timeAgo(run.started_at)}` : ''}
                        </span>
                      </span>
                      {passed ? <Badge tone="success">Passed</Badge> : run.summary.failed > 0 ? <Badge tone="danger">{run.summary.failed} failed</Badge> : <Badge tone="info">{run.status === 'in_progress' ? 'In progress' : 'Open'}</Badge>}
                    </Link>
                  )
                })}
              </div>
            )}
          </Card>

          {projectId && (
            <section className="flex flex-col gap-3 rounded-lg border border-border bg-linear-to-br from-primary-subtle to-surface p-4">
              <h3 className="flex items-center gap-2 text-headline-md">
                <Sparkles className="size-[18px] text-primary" aria-hidden /> Draft cases with Aria
              </h3>
              <p className="text-body-sm text-text-muted">Aria reads your requirements and proposes test cases for each one. You review before anything is saved.</p>
              <div>
                <AskAgent kind="qa_generation" subjectType="project" subjectId={projectId} label="Ask Aria" />
              </div>
            </section>
          )}
        </div>
      </div>

      {creating && <SuiteDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </div>
  )
}

function RepositoryTests({ projectId }: { projectId?: number }) {
  const checks = useQuery({
    queryKey: ['github', 'checks', projectId ?? 'all'],
    queryFn: () => api.get<{ data: RepoCheck[]; linked: boolean }>('/github/checks', { project_id: projectId }).then((r) => r),
    retry: false,
  })
  if (checks.error || !checks.data?.linked) return null
  const rows = checks.data.data

  return (
    <Card>
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-headline-md">Repository tests</h2>
        <p className="mt-1 text-body-sm text-text-muted">These results come from the linked GitHub repository. The suites below are still run by the team.</p>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-4 text-body-sm text-text-muted">No workflow runs yet. Refresh the repository to pull the latest tests.</p>
      ) : (
        <div>
          {rows.map((check) => (
            <div key={check.id} className="flex items-center gap-3 border-t border-border px-4 py-2.5 first:border-t-0">
              <span className="min-w-0 flex-1">
                <b className="block truncate leading-snug font-semibold">{check.url ? <a href={check.url} target="_blank" rel="noreferrer">{check.name}</a> : check.name}</b>
                <span className="block truncate text-body-sm text-text-muted">
                  {check.repository?.full_name}
                  {check.head_branch ? ` · ${check.head_branch}` : ''}
                  {!projectId && check.project ? ` · ${check.project.name}` : ''}
                </span>
              </span>
              <Badge tone={check.conclusion === 'success' ? 'success' : check.conclusion === 'failure' ? 'danger' : 'info'}>{check.conclusion ?? check.status}</Badge>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}

/** Create a suite, or edit one when `suite` is given. */
export function SuiteDialog({ projectId, suite, onClose }: { projectId?: number; suite?: TestSuite; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: projects = [] } = useProjectOptions(!suite && !projectId)
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const [name, setName] = useState(suite?.name ?? '')
  const [type, setType] = useState(suite?.type ?? 'regression')
  const [description, setDescription] = useState(suite?.description ?? '')
  const creatable = projects.filter((p) => p.abilities['qa.create'])

  const save = useMutation({
    mutationFn: () => {
      const payload = { name, type, description: description || null }
      return suite ? api.patch<Resource<TestSuite>>(`/qa/suites/${suite.id}`, payload) : api.post<Resource<TestSuite>>('/qa/suites', { ...payload, project_id: Number(project) })
    },
    onSuccess: ({ data }) => {
      void queryClient.invalidateQueries({ queryKey: ['qa'] })
      onClose()
      if (!suite) navigate(`/qa/suites/${data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={suite ? 'Edit suite' : 'New test suite'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim() || (!suite && !project)} loading={save.isPending} onClick={() => save.mutate()}>
            {suite ? 'Save' : 'Create suite'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {!suite && !projectId && (
          <Field label="Project">
            {(id) => (
              <Select id={id} value={project} onChange={(e) => setProject(e.target.value)}>
                <option value="">Choose a project…</option>
                {creatable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Checkout regression" autoFocus />}</Field>
        <Field label="Type">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
              {SUITE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Description" optional>
          {(id) => <Textarea id={id} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  )
}

export function QaPage() {
  const { can } = useAuth()
  return (
    <Page>
      <QaOverview canCreate={can('qa.create')} />
    </Page>
  )
}

export function ProjectQa() {
  const { project, detail } = useProject()
  const phase = PROJECT_PHASES.find((item) => item.value === project.phase)?.label
  const role = detail.my_access.project_role
  const access = detail.my_access.access_level
  let meta = phase ? `${phase} phase` : 'Repeatable test suites and the results of every run.'
  if (role) meta += ` · You're a ${role}`
  if (access && access !== 'full') meta += ` (${access.replaceAll('_', ' ')} access)`
  return <QaOverview projectId={project.id} canCreate={Boolean(project.abilities['qa.create'])} meta={meta} />
}
