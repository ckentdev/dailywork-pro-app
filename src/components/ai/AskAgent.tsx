import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { api, errorMessage } from '@/lib/api'
import type { AiRun, Resource } from '@/lib/types'

export function AskAgent({
  kind,
  subjectType,
  subjectId,
  label,
  withPrompt = false,
}: {
  kind: string
  subjectType: string
  subjectId: number
  label: string
  withPrompt?: boolean
}) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [run, setRun] = useState<AiRun | null>(null)
  const [prompt, setPrompt] = useState('')

  const ask = useMutation({
    mutationFn: () => api.post<Resource<AiRun>>('/ai-runs', { kind, subject_type: subjectType, subject_id: subjectId, prompt: prompt || undefined }).then((r) => r.data),
    onSuccess: (draft) => {
      setRun(draft)
      void queryClient.invalidateQueries({ queryKey: ['ai-runs'] })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const review = useMutation({
    mutationFn: (action: 'approve' | 'reject') => api.post<Resource<AiRun>>(`/ai-runs/${run!.id}/${action}`).then((r) => r.data),
    onSuccess: (_updated, action) => {
      setRun(null)
      void queryClient.invalidateQueries({ queryKey: ['ai-runs'] })
      void queryClient.invalidateQueries({ queryKey: ['tasks'] })
      void queryClient.invalidateQueries({ queryKey: ['requirements'] })
      void queryClient.invalidateQueries({ queryKey: ['notes'] })
      void queryClient.invalidateQueries({ queryKey: ['qa'] })
      void queryClient.invalidateQueries({ queryKey: ['diagram'] })
      void queryClient.invalidateQueries({ queryKey: ['diagrams'] })
      toast.success(action === 'approve' ? 'Draft approved' : 'Draft rejected')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (!can('ai.request')) return null

  return (
    <>
      {withPrompt && <input value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="Describe the diagram" className="h-7 w-40 rounded border border-slate-200 bg-transparent px-2 text-xs dark:border-slate-700" />}
      <Button size="sm" loading={ask.isPending} onClick={() => ask.mutate()}>
        <Sparkles /> {label}
      </Button>
      {run && (
        <Dialog
          open
          onOpenChange={(open) => { if (!open) setRun(null) }}
          title={`${run.agent?.name ?? 'Agent'} drafted this`}
          description="Nothing is created until you approve it."
          footer={
            <>
              <Button onClick={() => setRun(null)}>Close</Button>
              {can('ai.approve') && run.status === 'pending' && (
                <>
                  <Button disabled={review.isPending} onClick={() => review.mutate('reject')}>Reject</Button>
                  <Button variant="primary" loading={review.isPending && review.variables === 'approve'} onClick={() => review.mutate('approve')}>Approve</Button>
                </>
              )}
            </>
          }
        >
          <DraftBody run={run} />
        </Dialog>
      )}
    </>
  )
}

function DraftBody({ run }: { run: AiRun }) {
  const output = run.output ?? {}
  const tasks = Array.isArray(output.tasks) ? output.tasks : []
  const requirements = Array.isArray(output.requirements) ? output.requirements : []
  const cases = Array.isArray(output.cases) ? output.cases : []

  if (tasks.length > 0) {
    return <ul className="space-y-2 text-sm">{tasks.map((item, index) => <Line key={index} item={item} />)}</ul>
  }
  if (requirements.length > 0) {
    return <ul className="space-y-2 text-sm">{requirements.map((item, index) => <Line key={index} item={item} />)}</ul>
  }
  if (cases.length > 0) {
    return <ul className="space-y-2 text-sm">{cases.map((item, index) => <Line key={index} item={item} />)}</ul>
  }
  const document = output.document as { pages?: { nodes?: { data?: { label?: string } }[] }[] } | undefined
  const labels = document?.pages?.flatMap((page) => page.nodes ?? []).map((node) => node.data?.label).filter(Boolean) ?? []
  if (labels.length > 0) {
    return <ul className="space-y-1 text-sm">{labels.map((label) => <li key={label}>{label}</li>)}</ul>
  }
  const findings = Array.isArray(output.findings) ? output.findings : []
  if (findings.length > 0) {
    return <ul className="space-y-1 text-sm">{findings.map((item) => <li key={String(item)}>{String(item)}</li>)}</ul>
  }
  if (typeof output.sql === 'string') return <pre className="overflow-x-auto text-xs">{output.sql}</pre>
  if (typeof output.openapi === 'string') return <pre className="overflow-x-auto text-xs">{output.openapi}</pre>
  if (typeof output.markdown === 'string') return <p className="text-sm whitespace-pre-wrap">{output.markdown}</p>
  if (typeof output.summary === 'string') return <p className="text-sm whitespace-pre-wrap">{output.summary}</p>
  if (typeof output.analysis === 'string') {
    return (
      <div className="space-y-2 text-sm">
        <p>{String(output.likely_cause ?? '')}</p>
        <p>{String(output.where_to_look ?? '')}</p>
        <p>{String(output.next_step ?? '')}</p>
      </div>
    )
  }
  return <p className="text-sm text-slate-500">The draft is empty.</p>
}

function Line({ item }: { item: unknown }) {
  const row = item as { title?: string; description?: string; expected_result?: string }
  return (
    <li>
      <p className="font-medium">{row.title}</p>
      {(row.description || row.expected_result) && <p className="text-slate-500">{row.description || row.expected_result}</p>}
    </li>
  )
}
