import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { GateWarnings } from '@/components/releases/ReleaseDialogs'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'
import type { DeployEnvironment, Deployment, Release, Resource } from '@/lib/types'
import { cn } from '@/lib/utils'

type Outcome = 'successful' | 'deploying' | 'failed'

const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: 'successful', label: 'It is live' },
  { value: 'deploying', label: 'Still deploying' },
  { value: 'failed', label: 'It failed' },
]

export function invalidateDeployments(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of [['deployments'], ['environments'], ['release'], ['releases'], ['dashboard'], ['tasks'], ['project']]) {
    void queryClient.invalidateQueries({ queryKey: key })
  }
}

/**
 * Records a deployment that happened in CI or on a server. Nothing is executed from here.
 */
export function DeployDialog({ projectId, environmentId, releaseId, onClose }: { projectId?: number; environmentId?: number; releaseId?: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [environment, setEnvironment] = useState(environmentId ? String(environmentId) : '')
  const [source, setSource] = useState<'release' | 'build'>('release')
  const [release, setRelease] = useState(releaseId ? String(releaseId) : '')
  const [branch, setBranch] = useState('')
  const [commit, setCommit] = useState('')
  const [outcome, setOutcome] = useState<Outcome>('successful')
  const [notes, setNotes] = useState('')
  const [reason, setReason] = useState('')
  const [typed, setTyped] = useState('')

  const environments = useQuery({
    queryKey: ['environments', projectId ?? 'all'],
    queryFn: () => api.get<Resource<DeployEnvironment[]>>('/environments', { project_id: projectId }).then((r) => r.data),
  })
  const deployable = (environments.data ?? []).filter((e) => e.abilities.deploy)
  const selected = deployable.find((e) => String(e.id) === environment)
  const selectedProject = selected?.project?.id ?? projectId
  const production = selected?.kind === 'production'

  const releases = useQuery({
    queryKey: ['releases', 'options', selectedProject],
    queryFn: () => api.get<Resource<Release[]>>('/releases', { project_id: selectedProject }).then((r) => r.data),
    enabled: Boolean(selectedProject),
  })
  const releaseValue = source === 'release' ? release : ''

  const gate = useQuery({
    queryKey: ['deployments', 'gate', environment, releaseValue],
    queryFn: () => api.get<{ warnings: string[] }>('/deployments/gate', { environment_id: environment, release_id: releaseValue }).then((r) => r.warnings),
    enabled: production,
  })
  const warnings = production ? (gate.data ?? []) : []

  const hasSource = source === 'release' ? Boolean(release) : Boolean(branch.trim() || commit.trim())
  const ready = Boolean(selected) && hasSource && (warnings.length === 0 || reason.trim()) && (!production || typed === selected?.name) && !gate.isFetching

  const record = useMutation({
    mutationFn: () =>
      api.post<Resource<Deployment>>('/deployments', {
        environment_id: Number(environment),
        release_id: source === 'release' ? Number(release) : null,
        branch: source === 'build' ? branch.trim() || null : null,
        commit_sha: source === 'build' ? commit.trim() || null : null,
        status: outcome,
        notes: notes.trim() || null,
        gate_override_reason: reason.trim() || null,
      }),
    onSuccess: ({ data }) => {
      invalidateDeployments(queryClient)
      if (data.status === 'failed') toast.error(`Recorded a failed deploy of ${data.label} to ${data.environment?.name}`)
      else toast.success(data.status === 'deploying' ? `Deploying ${data.label} to ${data.environment?.name}` : `${data.label} is live on ${data.environment?.name}`)
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Record a deployment"
      description="Log a deploy done by CI or on the server. Nothing runs from here."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={production ? 'danger' : 'primary'} disabled={!ready} loading={record.isPending} onClick={() => record.mutate()}>
            {production ? 'Record production deploy' : 'Record deploy'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Environment" hint={environments.data && deployable.length === 0 ? 'You cannot record deployments to any environment yet.' : undefined}>
          {(id) => (
            <Select
              id={id}
              value={environment}
              onChange={(e) => {
                setEnvironment(e.target.value)
                setTyped('')
                if (!releaseId) setRelease('')
              }}
            >
              <option value="">Choose an environment…</option>
              {deployable.map((e) => (
                <option key={e.id} value={e.id}>
                  {projectId ? e.name : `${e.project?.code} · ${e.name}`}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="flex gap-1 rounded border border-slate-200 p-0.5 text-sm dark:border-slate-800" role="tablist">
          {(['release', 'build'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={source === value}
              onClick={() => setSource(value)}
              className={cn('flex-1 rounded px-2 py-1', source === value ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800')}
            >
              {value === 'release' ? 'A release' : 'A branch or commit'}
            </button>
          ))}
        </div>

        {source === 'release' ? (
          <Field label="Release">
            {(id) => (
              <Select id={id} value={release} onChange={(e) => setRelease(e.target.value)} disabled={!selectedProject}>
                <option value="">{selectedProject ? 'Choose a release…' : 'Choose an environment first'}</option>
                {(releases.data ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    v{r.version}
                    {r.title ? ` · ${r.title}` : ''}
                    {r.status === 'draft' ? ' (draft)' : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Branch">{(id) => <Input id={id} value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="main" />}</Field>
            <Field label="Commit" optional>
              {(id) => <Input id={id} value={commit} onChange={(e) => setCommit(e.target.value)} placeholder="a1b2c3d" className="font-mono" />}
            </Field>
          </div>
        )}

        <Field label="Outcome">
          {(id) => (
            <Select id={id} value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
              {OUTCOMES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Notes" optional>
          {(id) => <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="CI run link, migration notes, anything the next person should know" />}
        </Field>

        <GateWarnings warnings={warnings} reason={reason} onReasonChange={setReason} action="deploy" />

        {production && selected && (
          <Field label={`Type "${selected.name}" to confirm this is production`}>
            {(id) => <Input id={id} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}
          </Field>
        )}
      </div>
    </Dialog>
  )
}

export function RollbackDialog({ deployment, onClose }: { deployment: Deployment; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')

  const rollback = useMutation({
    mutationFn: () => api.post<Resource<Deployment>>(`/deployments/${deployment.id}/rollback`, { reason }),
    onSuccess: ({ data }) => {
      invalidateDeployments(queryClient)
      toast.success(`${deployment.environment?.name} is back on ${data.label}`)
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Roll back ${deployment.environment?.name}?`}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={!reason.trim()} loading={rollback.isPending} onClick={() => rollback.mutate()}>
            Record rollback
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
        <p>
          {deployment.label} is marked as rolled back and the previous successful build is recorded as live again. Do the actual rollback in CI or on the server.
        </p>
        <Field label="What went wrong?">{(id) => <Textarea id={id} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />}</Field>
      </div>
    </Dialog>
  )
}
