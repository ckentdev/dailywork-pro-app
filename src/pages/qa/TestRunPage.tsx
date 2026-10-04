import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, Bug, Check, CheckCircle2, SkipForward, X } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { RunSummaryBar } from '@/components/qa/RunSummaryBar'
import { ActorName } from '@/components/ui/avatar'
import { Badge, TestResultBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { ErrorState, InlineAlert, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { ENVIRONMENTS, SEVERITIES } from '@/lib/constants'
import type { IssueSeverity, Resource, TestResult, TestResultStatus, TestRun } from '@/lib/types'
import { cn, formatDateTime, timeAgo } from '@/lib/utils'

const resultIcon: Record<TestResultStatus, ComponentType<{ className?: string }> | null> = {
  pending: null,
  passed: Check,
  failed: X,
  blocked: Ban,
  skipped: SkipForward,
}

const resultColor: Record<TestResultStatus, string> = {
  pending: 'border border-slate-300 dark:border-slate-700',
  passed: 'bg-emerald-500 text-white',
  failed: 'bg-red-500 text-white',
  blocked: 'bg-amber-400 text-white',
  skipped: 'bg-slate-300 text-white dark:bg-slate-600',
}

function ResultDot({ result }: { result: TestResultStatus }) {
  const Icon = resultIcon[result]
  return <span className={cn('flex size-4 shrink-0 items-center justify-center rounded-full', resultColor[result])}>{Icon && <Icon className="size-2.5" />}</span>
}

export function TestRunPage() {
  const { runId } = useParams()
  const id = Number(runId)
  const queryClient = useQueryClient()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [finishing, setFinishing] = useState(false)

  const { data: run, isLoading, error, refetch } = useQuery({
    queryKey: ['qa', 'run', id],
    queryFn: () => api.get<Resource<TestRun>>(`/qa/runs/${id}`).then((r) => r.data),
  })

  const finish = useMutation({
    mutationFn: () => api.post<Resource<TestRun>>(`/qa/runs/${id}/finish`),
    onSuccess: ({ data }) => {
      queryClient.setQueryData(['qa', 'run', id], data)
      void queryClient.invalidateQueries({ queryKey: ['qa'] })
      setFinishing(false)
      toast.success(`Run finished · ${data.summary.pass_rate ?? 0}% passed`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !run) return <ErrorState error={error} onRetry={() => void refetch()} />

  const results = run.results ?? []
  const selected = results.find((r) => r.id === selectedId) ?? results.find((r) => r.result === 'pending') ?? results[0]
  const executable = Boolean(run.abilities.execute) && run.status === 'in_progress'
  const nextPending = (afterId: number) => {
    const index = results.findIndex((r) => r.id === afterId)
    return [...results.slice(index + 1), ...results.slice(0, index)].find((r) => r.result === 'pending')
  }

  const onRecorded = (updated: TestResult) => {
    queryClient.setQueryData<TestRun>(['qa', 'run', id], (current) => (current ? { ...current, results: current.results?.map((r) => (r.id === updated.id ? updated : r)) } : current))
    void queryClient.invalidateQueries({ queryKey: ['qa', 'run', id] })
    void queryClient.invalidateQueries({ queryKey: ['qa', 'runs'] })
    const next = nextPending(updated.id)
    if (next) setSelectedId(next.id)
  }

  return (
    <Page>
      <PageHeader
        breadcrumbs={[
          { label: 'QA & Testing', to: '/qa' },
          ...(run.suite ? [{ label: run.suite.name, to: `/qa/suites/${run.suite.id}` }] : []),
          { label: run.name },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {run.name}
            {run.status === 'in_progress' ? <Badge tone="info">In progress</Badge> : <Badge tone="success">Completed</Badge>}
          </span>
        }
        meta={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{ENVIRONMENTS.find((e) => e.value === run.environment)?.label}</span>
            {run.project && <span>{run.project.name}</span>}
            {run.release && (
              <Link to={`/releases/${run.release.id}`} className="font-mono hover:underline">
                For v{run.release.version}
              </Link>
            )}
            <span className="flex items-center gap-1">
              Tester <ActorName actor={run.executor} fallback="—" />
            </span>
            {run.started_at && <span>Started {timeAgo(run.started_at)}</span>}
            {run.finished_at && <span>Finished {formatDateTime(run.finished_at)}</span>}
          </span>
        }
        actions={
          executable && (
            <Button variant="primary" size="sm" onClick={() => (run.summary.pending ? setFinishing(true) : finish.mutate())} loading={finish.isPending}>
              <CheckCircle2 /> Finish run
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-md border border-slate-200 bg-white px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-900">
        <RunSummaryBar summary={run.summary} className="[&>span:first-child]:w-40" />
        <span className="text-emerald-700 dark:text-emerald-400">{run.summary.passed} passed</span>
        <span className="text-red-600">{run.summary.failed} failed</span>
        <span className="text-amber-700 dark:text-amber-400">{run.summary.blocked} blocked</span>
        <span className="text-slate-500">{run.summary.skipped} skipped</span>
        {run.summary.pending > 0 && <span className="text-slate-500">{run.summary.pending} not run</span>}
        {executable && <span className="ml-auto hidden text-xs text-slate-400 md:inline">Shortcuts: P pass · F fail · B blocked · S skip · ↑↓ move</span>}
      </div>

      <div className="grid gap-4 md:grid-cols-[300px_1fr]">
        <Card className="h-fit overflow-hidden">
          <ol className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/70">
            {results.map((result, index) => (
              <li key={result.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(result.id)}
                  className={cn('flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-900/60', selected?.id === result.id && 'bg-slate-100 dark:bg-slate-800')}
                >
                  <ResultDot result={result.result} />
                  <span className="w-5 text-right text-xs text-slate-400 tabular-nums">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{result.case_title}</span>
                  {result.issue && <Bug className="size-3.5 shrink-0 text-red-500" aria-label="Bug filed" />}
                </button>
              </li>
            ))}
          </ol>
        </Card>

        {selected ? (
          <ResultPanel
            key={selected.id}
            result={selected}
            index={results.indexOf(selected)}
            executable={executable}
            onRecorded={onRecorded}
            onMove={(delta) => {
              const target = results[results.indexOf(selected) + delta]
              if (target) setSelectedId(target.id)
            }}
          />
        ) : (
          <Card className="p-6 text-center text-sm text-slate-400">This run has no test cases.</Card>
        )}
      </div>

      <ConfirmDialog
        open={finishing}
        onOpenChange={setFinishing}
        title="Finish with cases not run?"
        description={`${run.summary.pending} case${run.summary.pending === 1 ? '' : 's'} will be marked as skipped.`}
        confirmLabel="Finish run"
        tone="primary"
        loading={finish.isPending}
        onConfirm={() => finish.mutate()}
      />
      {run.status === 'completed' && run.summary.failed > 0 && run.project && (
        <p className="mt-3 text-sm text-slate-500">
          Failed cases filed bugs automatically.{' '}
          <Link to={`/projects/${run.project.id}/issues`} className="text-accent-600 hover:underline">
            Review the project's bugs
          </Link>
        </p>
      )}
    </Page>
  )
}

function ResultPanel({ result, index, executable, onRecorded, onMove }: { result: TestResult; index: number; executable: boolean; onRecorded: (result: TestResult) => void; onMove: (delta: number) => void }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [failing, setFailing] = useState(false)
  const [notes, setNotes] = useState(result.result === 'failed' ? '' : (result.notes ?? ''))
  const [severity, setSeverity] = useState<IssueSeverity>('medium')
  const [issueTitle, setIssueTitle] = useState('')
  const notesRef = useRef<HTMLTextAreaElement>(null)

  const record = useMutation({
    mutationFn: (status: TestResultStatus) =>
      api.patch<Resource<TestResult>>(`/qa/results/${result.id}`, {
        result: status,
        notes: notes.trim() || null,
        ...(status === 'failed' ? { severity, issue_title: issueTitle.trim() || null } : {}),
      }),
    onSuccess: ({ data }) => {
      if (data.result === 'failed' && data.issue) {
        const issue = data.issue
        toast.error(`Failed · ${issue.key} ${result.issue ? 'updated' : 'filed'}`, {
          description: issue.title,
          action: { label: 'Open bug', onClick: () => navigate(`/issues/${issue.id}`) },
        })
        void queryClient.invalidateQueries({ queryKey: ['issues'] })
      }
      if (data.issue_awaiting_verification) {
        toast.info(`${data.issue_awaiting_verification.key} can now be verified`, { description: 'This case passed after the bug was fixed.' })
      }
      onRecorded(data)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const verify = useMutation({
    mutationFn: (issueId: number) => api.patch(`/issues/${issueId}/status`, { status: 'verified' }),
    onSuccess: () => {
      toast.success('Fix verified')
      void queryClient.invalidateQueries({ queryKey: ['qa', 'run', result.test_run_id] })
      void queryClient.invalidateQueries({ queryKey: ['issues'] })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const startFailing = () => {
    setFailing(true)
    requestAnimationFrame(() => notesRef.current?.focus())
  }

  const latest = useRef({ record, startFailing, onMove, failing })
  useEffect(() => {
    latest.current = { record, startFailing, onMove, failing }
  })

  useEffect(() => {
    if (!executable) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.ctrlKey || event.metaKey || event.altKey || target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      const { record: mutation, startFailing: fail, onMove: move, failing: isFailing } = latest.current
      if (mutation.isPending) return
      const key = event.key.toLowerCase()
      if (key === 'p') mutation.mutate('passed')
      else if (key === 'b') mutation.mutate('blocked')
      else if (key === 's') mutation.mutate('skipped')
      else if (key === 'f' && !isFailing) fail()
      else if (event.key === 'ArrowDown' || key === 'j') move(1)
      else if (event.key === 'ArrowUp' || key === 'k') move(-1)
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [executable])

  return (
    <Card className="p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Case {index + 1}</p>
          <h2 className="text-base font-semibold">{result.case_title}</h2>
        </div>
        <TestResultBadge result={result.result} />
      </div>

      {result.case_steps.length > 0 ? (
        <ol className="mb-4 space-y-2">
          {result.case_steps.map((step, stepIndex) => (
            <li key={stepIndex} className="flex gap-3 text-sm">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">{stepIndex + 1}</span>
              <div>
                <p className="text-slate-800 dark:text-slate-200">{step.action}</p>
                {step.expected && <p className="text-xs text-slate-500">Expect: {step.expected}</p>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mb-4 text-sm text-slate-400">No steps were written for this case.</p>
      )}

      {result.case_expected_result && (
        <div className="mb-4 rounded border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">Expected result</span>
          <p className="text-slate-800 dark:text-slate-200">{result.case_expected_result}</p>
        </div>
      )}

      {result.issue && (
        <InlineAlert tone="danger">
          Bug{' '}
          <Link to={`/issues/${result.issue.id}`} className="font-medium underline">
            {result.issue.key}
          </Link>{' '}
          · {result.issue.title}
        </InlineAlert>
      )}

      {result.issue_awaiting_verification && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded border border-sky-200 bg-sky-50 px-3 py-2 text-sm dark:border-sky-900/50 dark:bg-sky-950/30">
          <span>
            {result.issue_awaiting_verification.key} was fixed and this case now passes.
          </span>
          <Button size="xs" variant="primary" loading={verify.isPending} onClick={() => verify.mutate(result.issue_awaiting_verification!.id)}>
            Verify fix
          </Button>
        </div>
      )}

      {result.result !== 'pending' && result.notes && !failing && (
        <p className="mt-3 text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-400">
          <span className="text-xs font-medium text-slate-500">Notes: </span>
          {result.notes}
        </p>
      )}
      {result.executed_at && (
        <p className="mt-2 text-xs text-slate-400">
          Recorded {timeAgo(result.executed_at)}
          {result.executor ? ` by ${result.executor.name}` : ''}
        </p>
      )}

      {executable && (
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          {failing ? (
            <div className="space-y-3">
              <Field label="What actually happened?" hint="This becomes the actual result on the bug report.">
                {(id) => <Textarea id={id} ref={notesRef} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="The payment page showed a blank screen after tapping Pay." />}
              </Field>
              <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
                <Field label="Bug title" optional>
                  {(id) => <Input id={id} value={issueTitle} onChange={(e) => setIssueTitle(e.target.value)} placeholder={`Failed: ${result.case_title}`} />}
                </Field>
                <Field label="Severity">
                  {(id) => (
                    <Select id={id} value={severity} onChange={(e) => setSeverity(e.target.value as IssueSeverity)}>
                      {SEVERITIES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <div className="flex justify-end gap-2">
                <Button size="sm" onClick={() => setFailing(false)}>
                  Cancel
                </Button>
                <Button size="sm" variant="danger" disabled={!notes.trim()} loading={record.isPending} onClick={() => record.mutate('failed')}>
                  <Bug /> Record failure and file bug
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" loading={record.isPending && record.variables === 'passed'} onClick={() => record.mutate('passed')}>
                <Check /> Pass <kbd className="ml-1 text-[10px] opacity-70">P</kbd>
              </Button>
              <Button size="sm" variant="danger" onClick={startFailing}>
                <X /> Fail <kbd className="ml-1 text-[10px] opacity-70">F</kbd>
              </Button>
              <Button size="sm" loading={record.isPending && record.variables === 'blocked'} onClick={() => record.mutate('blocked')}>
                <Ban /> Blocked <kbd className="ml-1 text-[10px] text-slate-400">B</kbd>
              </Button>
              <Button size="sm" variant="ghost" loading={record.isPending && record.variables === 'skipped'} onClick={() => record.mutate('skipped')}>
                <SkipForward /> Skip <kbd className="ml-1 text-[10px] text-slate-400">S</kbd>
              </Button>
              <Input className="min-w-40 flex-1" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" aria-label="Notes" />
            </div>
          )}
        </div>
      )}
    </Card>
  )
}
