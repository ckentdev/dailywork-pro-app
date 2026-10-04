import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, MoreHorizontal, Pencil, Play, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Attachments } from '@/components/files/Attachments'
import { RunSummaryBar } from '@/components/qa/RunSummaryBar'
import { Badge, PriorityIcon } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { ENVIRONMENTS, PRIORITIES, SUITE_TYPES } from '@/lib/constants'
import type { Environment, Priority, Release, Requirement, Resource, TestCase, TestRun, TestStep, TestSuite } from '@/lib/types'
import { formatDate, timeAgo } from '@/lib/utils'
import { SuiteDialog } from './QaPage'

export function TestSuitePage() {
  const { suiteId } = useParams()
  const id = Number(suiteId)
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [editingSuite, setEditingSuite] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [starting, setStarting] = useState(false)
  const [caseDialog, setCaseDialog] = useState<TestCase | 'new' | null>(null)
  const [deletingCase, setDeletingCase] = useState<TestCase | null>(null)

  const { data: suite, isLoading, error, refetch } = useQuery({
    queryKey: ['qa', 'suite', id],
    queryFn: () => api.get<Resource<TestSuite>>(`/qa/suites/${id}`).then((r) => r.data),
  })
  const { data: runs = [] } = useQuery({
    queryKey: ['qa', 'runs', 'suite', id],
    queryFn: () => api.get<Resource<TestRun[]>>('/qa/runs', { suite_id: id, limit: 10 }).then((r) => r.data),
  })

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['qa'] })

  const reorder = useMutation({
    mutationFn: (ids: number[]) => api.put(`/qa/suites/${id}/cases/order`, { ids }),
    onMutate: (ids) => {
      queryClient.setQueryData<TestSuite>(['qa', 'suite', id], (current) =>
        current?.cases ? { ...current, cases: ids.map((caseId) => current.cases!.find((c) => c.id === caseId)!).filter(Boolean) } : current,
      )
    },
    onError: (e) => {
      toast.error(errorMessage(e))
      refresh()
    },
  })

  const removeCase = useMutation({
    mutationFn: (caseId: number) => api.delete(`/qa/cases/${caseId}`),
    onSuccess: () => {
      setDeletingCase(null)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const removeSuite = useMutation({
    mutationFn: () => api.delete(`/qa/suites/${id}`),
    onSuccess: () => {
      refresh()
      toast.success('Suite deleted')
      navigate('/qa')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const clearIntent = () =>
    setSearchParams(
      (current) => {
        current.delete('case')
        current.delete('run')
        return current
      },
      { replace: true },
    )

  if (isLoading) return <PageLoader />
  if (error || !suite) return <ErrorState error={error} onRetry={() => void refetch()} />

  const cases = suite.cases ?? []
  const canEdit = Boolean(suite.abilities.edit)
  const openNewCase = caseDialog === 'new' || (searchParams.get('case') === 'new' && canEdit)
  const openRun = starting || (searchParams.get('run') === '1' && Boolean(suite.abilities.execute) && cases.length > 0)
  const activeCase = caseDialog && caseDialog !== 'new' ? caseDialog : openNewCase ? 'new' : null
  const move = (index: number, delta: number) => {
    const ids = cases.map((c) => c.id)
    const [moved] = ids.splice(index, 1)
    ids.splice(index + delta, 0, moved)
    reorder.mutate(ids)
  }
  const activeRun = runs.find((run) => run.status === 'in_progress')

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'QA & Testing', to: '/qa' }, ...(suite.project ? [{ label: suite.project.name, to: `/projects/${suite.project.id}/qa` }] : []), { label: suite.name }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {suite.name}
            <Badge>{SUITE_TYPES.find((t) => t.value === suite.type)?.label ?? suite.type}</Badge>
          </span>
        }
        meta={suite.description ?? `${cases.length} case${cases.length === 1 ? '' : 's'}`}
        actions={
          <>
            {activeRun && (
              <Button size="sm" asChild>
                <Link to={`/qa/runs/${activeRun.id}`}>Continue run in progress</Link>
              </Button>
            )}
            {suite.abilities.execute && (
              <Button variant="primary" size="sm" disabled={!cases.length} onClick={() => setStarting(true)}>
                <Play /> Start run
              </Button>
            )}
            {canEdit && (
              <DropdownMenu
                trigger={
                  <Button size="icon" aria-label="Suite actions">
                    <MoreHorizontal />
                  </Button>
                }
              >
                <MenuItem icon={<Pencil />} onSelect={() => setEditingSuite(true)}>
                  Edit suite
                </MenuItem>
                <MenuSeparator />
                <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(true)}>
                  Delete suite
                </MenuItem>
              </DropdownMenu>
            )}
          </>
        }
      />

      <Attachments type="test_suite" id={suite.id} />
      <Card className="mb-4">
        <CardHeader
          title="Test cases"
          meta={cases.length ? String(cases.length) : undefined}
          actions={
            canEdit && (
              <Button size="sm" onClick={() => setCaseDialog('new')}>
                <Plus /> Add case
              </Button>
            )
          }
        />
        {cases.length === 0 ? (
          <EmptyState title="No test cases yet" hint="Write each case as numbered steps with the result you expect to see." action={canEdit && <Button onClick={() => setCaseDialog('new')}>Add the first case</Button>} />
        ) : (
          <ol className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {cases.map((testCase, index) => (
              <li key={testCase.id} className="group flex gap-3 px-4 py-3">
                <span className="w-6 pt-0.5 text-right text-xs text-slate-400 tabular-nums">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <PriorityIcon priority={testCase.priority} />
                    <button type="button" className="truncate text-left font-medium hover:underline" onClick={() => canEdit && setCaseDialog(testCase)}>
                      {testCase.title}
                    </button>
                    {testCase.requirement && (
                      <Link to={`/requirements/${testCase.requirement.id}`} className="mono-id shrink-0 text-xs text-slate-500 hover:underline" title={testCase.requirement.title}>
                        {testCase.requirement.key}
                      </Link>
                    )}
                  </div>
                  {testCase.preconditions && <p className="mt-0.5 text-xs text-slate-500">Given: {testCase.preconditions}</p>}
                  {testCase.steps.length > 0 && (
                    <ol className="mt-1.5 list-decimal space-y-0.5 pl-5 text-sm text-slate-700 dark:text-slate-300">
                      {testCase.steps.map((step, stepIndex) => (
                        <li key={stepIndex}>
                          {step.action}
                          {step.expected && <span className="text-slate-500"> → {step.expected}</span>}
                        </li>
                      ))}
                    </ol>
                  )}
                  {testCase.expected_result && (
                    <p className="mt-1 text-sm">
                      <span className="text-xs font-medium text-slate-500">Expected: </span>
                      {testCase.expected_result}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <div className="flex shrink-0 items-start gap-0.5 opacity-60 group-hover:opacity-100">
                    <Button size="icon" variant="ghost" aria-label="Move up" disabled={index === 0 || reorder.isPending} onClick={() => move(index, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label="Move down" disabled={index === cases.length - 1 || reorder.isPending} onClick={() => move(index, 1)}>
                      <ArrowDown />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label="Edit case" onClick={() => setCaseDialog(testCase)}>
                      <Pencil />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label="Delete case" onClick={() => setDeletingCase(testCase)}>
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <CardHeader title="Run history" />
        {runs.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-slate-400">This suite hasn't been run yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {runs.map((run) => (
              <li key={run.id}>
                <Link to={`/qa/runs/${run.id}`} className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-900/60">
                  <span className="min-w-0 flex-1 truncate">{run.name}</span>
                  {run.status === 'in_progress' && <Badge tone="info">In progress</Badge>}
                  <span className="w-24 text-xs text-slate-500">{ENVIRONMENTS.find((e) => e.value === run.environment)?.label}</span>
                  <RunSummaryBar summary={run.summary} />
                  <span className="w-24 text-right text-xs text-slate-500">{run.started_at ? timeAgo(run.started_at) : ''}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {editingSuite && <SuiteDialog suite={suite} onClose={() => setEditingSuite(false)} />}
      {openRun && (
        <StartRunDialog
          suite={suite}
          onClose={() => {
            setStarting(false)
            clearIntent()
          }}
        />
      )}
      {activeCase && (
        <CaseDialog
          suite={suite}
          testCase={activeCase === 'new' ? undefined : activeCase}
          onClose={() => {
            setCaseDialog(null)
            clearIntent()
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(deletingCase)}
        onOpenChange={(open) => !open && setDeletingCase(null)}
        title="Delete this test case?"
        description="Past run results keep their copy of the case."
        confirmLabel="Delete case"
        loading={removeCase.isPending}
        onConfirm={() => deletingCase && removeCase.mutate(deletingCase.id)}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${suite.name}?`}
        description="The suite and its cases are removed. Past runs and the bugs they found are kept."
        confirmLabel="Delete suite"
        loading={removeSuite.isPending}
        onConfirm={() => removeSuite.mutate()}
      />
    </Page>
  )
}

function StartRunDialog({ suite, onClose }: { suite: TestSuite; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [name, setName] = useState(`${suite.name} · ${formatDate(new Date().toISOString())}`)
  const [environment, setEnvironment] = useState<Environment>('staging')
  const [releaseId, setReleaseId] = useState('')
  const { data: drafts = [] } = useQuery({
    queryKey: ['releases', 'options', suite.project?.id, 'draft'],
    queryFn: () => api.get<Resource<Release[]>>('/releases', { project_id: suite.project?.id, status: 'draft' }).then((r) => r.data),
    enabled: Boolean(suite.project),
  })

  const start = useMutation({
    mutationFn: () => api.post<Resource<TestRun>>(`/qa/suites/${suite.id}/runs`, { name, environment, release_id: releaseId ? Number(releaseId) : null }),
    onSuccess: ({ data }) => {
      void queryClient.invalidateQueries({ queryKey: ['qa'] })
      navigate(`/qa/runs/${data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Start a test run"
      description={`${suite.cases?.length ?? 0} cases will be copied into the run, so later edits to the suite don't change its results.`}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={start.isPending} onClick={() => start.mutate()}>
            <Play /> Start run
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Run name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Environment">
          {(id) => (
            <Select id={id} value={environment} onChange={(e) => setEnvironment(e.target.value as Environment)}>
              {ENVIRONMENTS.map((env) => (
                <option key={env.value} value={env.value}>
                  {env.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="For release" optional hint="The latest run linked to a release is its QA sign-off.">
          {(id) => (
            <Select id={id} value={releaseId} onChange={(e) => setReleaseId(e.target.value)} disabled={!drafts.length}>
              <option value="">{drafts.length ? 'No release' : 'No draft releases'}</option>
              {drafts.map((r) => (
                <option key={r.id} value={r.id}>
                  v{r.version}
                  {r.title ? ` · ${r.title}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  )
}

function CaseDialog({ suite, testCase, onClose }: { suite: TestSuite; testCase?: TestCase; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(testCase?.title ?? '')
  const [preconditions, setPreconditions] = useState(testCase?.preconditions ?? '')
  const [steps, setSteps] = useState<TestStep[]>(testCase?.steps.length ? testCase.steps : [{ action: '', expected: '' }])
  const [expected, setExpected] = useState(testCase?.expected_result ?? '')
  const [priority, setPriority] = useState<Priority>(testCase?.priority ?? 'medium')
  const [requirementId, setRequirementId] = useState(testCase?.requirement ? String(testCase.requirement.id) : '')
  const { data: requirements = [] } = useQuery({
    queryKey: ['requirements', 'options', suite.project?.id],
    queryFn: () => api.get<Resource<Requirement[]>>('/requirements', { project_id: suite.project?.id }).then((r) => r.data),
    enabled: Boolean(suite.project),
  })

  const setStep = (index: number, patch: Partial<TestStep>) => setSteps((current) => current.map((step, i) => (i === index ? { ...step, ...patch } : step)))

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        title,
        preconditions: preconditions || null,
        steps: steps.filter((s) => s.action.trim()).map((s) => ({ action: s.action.trim(), expected: s.expected?.trim() || null })),
        expected_result: expected || null,
        priority,
        requirement_id: requirementId ? Number(requirementId) : null,
      }
      return testCase ? api.patch(`/qa/cases/${testCase.id}`, payload) : api.post(`/qa/suites/${suite.id}/cases`, payload)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['qa', 'suite', suite.id] })
      toast.success(testCase ? 'Case updated' : 'Case added')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={testCase ? 'Edit test case' : 'New test case'}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!title.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            {testCase ? 'Save case' : 'Add case'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Customer can pay with a saved card" autoFocus />}
        </Field>
        <Field label="Preconditions" optional className="sm:col-span-2">
          {(id) => <Input id={id} value={preconditions} onChange={(e) => setPreconditions(e.target.value)} placeholder="Logged in as a customer with items in the cart" />}
        </Field>
        <div className="space-y-1.5 sm:col-span-2">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Steps</span>
          {steps.map((step, index) => (
            <div key={index} className="grid grid-cols-[20px_1fr_1fr_28px] items-center gap-2">
              <span className="text-right text-xs text-slate-400 tabular-nums">{index + 1}.</span>
              <Input value={step.action} onChange={(e) => setStep(index, { action: e.target.value })} placeholder="Action" aria-label={`Step ${index + 1} action`} />
              <Input value={step.expected ?? ''} onChange={(e) => setStep(index, { expected: e.target.value })} placeholder="Expected (optional)" aria-label={`Step ${index + 1} expected`} />
              <Button size="icon" variant="ghost" aria-label="Remove step" disabled={steps.length === 1} onClick={() => setSteps((current) => current.filter((_, i) => i !== index))}>
                <X />
              </Button>
            </div>
          ))}
          <Button size="xs" variant="ghost" onClick={() => setSteps((current) => [...current, { action: '', expected: '' }])} disabled={steps.length >= 50}>
            <Plus /> Add step
          </Button>
        </div>
        <Field label="Expected result" optional className="sm:col-span-2">
          {(id) => <Textarea id={id} rows={2} value={expected} onChange={(e) => setExpected(e.target.value)} />}
        </Field>
        <Field label="Priority">
          {(id) => (
            <Select id={id} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Covers requirement" optional>
          {(id) => (
            <Select id={id} value={requirementId} onChange={(e) => setRequirementId(e.target.value)} disabled={!requirements.length}>
              <option value="">{requirements.length ? 'None' : 'No requirements'}</option>
              {requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.key} · {r.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  )
}
