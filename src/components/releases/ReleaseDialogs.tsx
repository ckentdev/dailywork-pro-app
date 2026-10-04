import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/form'
import { useProjectOptions } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import type { Release, ReleaseBump, Resource } from '@/lib/types'
import { cn } from '@/lib/utils'

const BUMPS: { value: ReleaseBump; label: string; hint: string }[] = [
  { value: 'patch', label: 'Patch', hint: 'Bug fixes only' },
  { value: 'minor', label: 'Minor', hint: 'New features' },
  { value: 'major', label: 'Major', hint: 'Breaking or big changes' },
]

/** Amber list of QA warnings plus the reason field required to go past them. */
export function GateWarnings({ warnings, reason, onReasonChange, action }: { warnings: string[]; reason: string; onReasonChange: (reason: string) => void; action: string }) {
  if (warnings.length === 0) return null
  return (
    <div className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
      <div className="flex items-start gap-2 text-sm text-amber-900 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">QA has not signed this off</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      </div>
      <Field label={`Why ${action} anyway?`} hint="Recorded on the release and in the activity log.">
        {(id) => <Textarea id={id} rows={2} value={reason} onChange={(e) => onReasonChange(e.target.value)} placeholder="e.g. Hotfix agreed with the client; the open bug is in an unused flow" />}
      </Field>
    </div>
  )
}

export function NewReleaseDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: projects = [] } = useProjectOptions(!projectId)
  const creatable = projects.filter((p) => p.abilities['deployments.create'])
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const [bump, setBump] = useState<ReleaseBump>('minor')
  const [version, setVersion] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [collect, setCollect] = useState(true)

  const suggested = useQuery({
    queryKey: ['releases', 'next-version', project, bump],
    queryFn: () => api.get<{ version: string }>('/releases/next-version', { project_id: project, bump }).then((r) => r.version),
    enabled: Boolean(project),
  })

  const create = useMutation({
    mutationFn: () =>
      api.post<Resource<Release>>('/releases', { project_id: Number(project), bump, version: version || suggested.data, title: title || null, collect }),
    onSuccess: ({ data }) => {
      void queryClient.invalidateQueries({ queryKey: ['releases'] })
      onClose()
      navigate(`/releases/${data.id}`)
      if (collect) toast.success(`${data.key} drafted with ${data.entries?.length ?? 0} changes`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="New release"
      description="Drafts stay internal until you publish them."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!project || !(version || suggested.data)} loading={create.isPending} onClick={() => create.mutate()}>
            Create draft
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {!projectId && (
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
        <div>
          <p className="mb-1 text-xs font-medium text-slate-700 dark:text-slate-300">Type of release</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Type of release">
            {BUMPS.map((b) => (
              <button
                key={b.value}
                type="button"
                role="radio"
                aria-checked={bump === b.value}
                onClick={() => {
                  setBump(b.value)
                  setVersion(null)
                }}
                className={cn(
                  'rounded border px-2.5 py-2 text-left text-sm transition-colors',
                  bump === b.value ? 'border-accent-500 bg-accent-50 dark:bg-slate-800' : 'border-slate-200 hover:border-slate-300 dark:border-slate-800',
                )}
              >
                <span className="block font-medium">{b.label}</span>
                <span className="block text-xs text-slate-500">{b.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <Field label="Version" hint="Semantic version. Suggested from the latest release of this project.">
          {(id) => <Input id={id} value={version ?? suggested.data ?? ''} onChange={(e) => setVersion(e.target.value)} placeholder={project ? '…' : 'Choose a project first'} className="font-mono" />}
        </Field>
        <Field label="Title" optional>
          {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Online payments" />}
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={collect} onCheckedChange={setCollect} className="mt-0.5" />
          <span>
            Collect finished work
            <span className="block text-xs text-slate-500">Adds tasks that are ready for deployment or done, and verified bugs, that no release lists yet.</span>
          </span>
        </label>
      </div>
    </Dialog>
  )
}

export function PublishDialog({ release, onClose }: { release: Release; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const warnings = release.gate ?? []
  const shared = release.entries?.filter((e) => e.visibility === 'shared').length ?? 0

  const publish = useMutation({
    mutationFn: () => api.post<Resource<Release>>(`/releases/${release.id}/publish`, { gate_override_reason: reason || null }),
    onSuccess: ({ data }) => {
      queryClient.setQueryData(['release', release.id], data)
      void queryClient.invalidateQueries({ queryKey: ['releases'] })
      void queryClient.invalidateQueries({ queryKey: ['release', release.id, 'activity'] })
      toast.success(`${data.key} is published`)
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Publish ${release.key}?`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={warnings.length > 0 && !reason.trim()} loading={publish.isPending} onClick={() => publish.mutate()}>
            {warnings.length > 0 ? 'Publish anyway' : 'Publish'}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
        <p>
          The version is locked once published. Client users on this project will see the release notes and{' '}
          <strong className="text-slate-900 dark:text-slate-100">{shared === 1 ? '1 shared change' : `${shared} shared changes`}</strong>. Internal entries stay hidden.
        </p>
        <GateWarnings warnings={warnings} reason={reason} onReasonChange={setReason} action="publish" />
      </div>
    </Dialog>
  )
}
