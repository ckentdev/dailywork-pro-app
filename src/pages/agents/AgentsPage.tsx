import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { AiAgent, AiRun, Resource } from '@/lib/types'
import { cn, humanize, timeAgo } from '@/lib/utils'

const HUE: Record<string, number> = { cora: 170, atlas: 215, aria: 18, sage: 140, nova: 275, rex: 195 }

const IDEAS = [
  "Turn this week's meeting notes into tasks",
  'Analyze the upload timeout bug',
  'Write the changelog for v2.4',
  'Map the client approval flow',
]

const NEXT: Record<string, string> = {
  cora: 'Open a requirement or meeting note and use Ask Cora.',
  atlas: 'Open a bug and use Ask Atlas.',
  aria: 'Open a project’s QA page and use Ask Aria.',
  sage: 'Open a project and use Ask Sage.',
  nova: 'Open a user-flow diagram and ask Nova.',
  rex: 'Open an infrastructure diagram and ask Rex.',
}

const ROUTE: [RegExp, string][] = [
  [/bug|error|crash|fix|api/i, 'atlas'],
  [/test|qa|regression|edge/i, 'aria'],
  [/doc|summary|changelog|release|write/i, 'sage'],
  [/flow|ux|screen|navigation|journey|design/i, 'nova'],
  [/deploy|infra|server|network|pipeline|\bci\b/i, 'rex'],
]

const KIND_LABEL: Record<string, string> = {
  qa_generation: 'QA generation',
  requirement_to_tasks: 'Requirement to tasks',
  meeting_to_requirements: 'Meeting to requirements',
  bug_analysis: 'Bug analysis',
  project_summary: 'Project summary',
}

function kindLabel(kind: string) {
  return KIND_LABEL[kind] ?? humanize(kind)
}

function routePrompt(prompt: string) {
  return ROUTE.find(([pattern]) => pattern.test(prompt))?.[1] ?? 'cora'
}

function subjectPath(type: string, id: number) {
  if (type === 'requirement') return `/requirements/${id}`
  if (type === 'issue') return `/issues/${id}`
  if (type === 'project') return `/projects/${id}`
  if (type === 'diagram') return '/diagrams/drawio'
  return null
}

function draftText(output: Record<string, unknown> | null) {
  if (!output) return 'The draft is empty.'
  const lines: string[] = []
  const rows = (key: string) => (Array.isArray(output[key]) ? output[key] : []) as { title?: string; description?: string; expected_result?: string }[]
  for (const item of [...rows('tasks'), ...rows('requirements'), ...rows('cases')]) {
    if (item.title) lines.push(`• ${item.title}${item.description || item.expected_result ? ` — ${item.description || item.expected_result}` : ''}`)
  }
  if (typeof output.summary === 'string' && output.summary) lines.push(output.summary)
  if (typeof output.markdown === 'string' && output.markdown && output.markdown !== output.summary) lines.push(output.markdown)
  if (typeof output.likely_cause === 'string') lines.push(`Likely cause: ${output.likely_cause}`)
  if (typeof output.where_to_look === 'string') lines.push(output.where_to_look)
  if (typeof output.next_step === 'string') lines.push(output.next_step)
  if (Array.isArray(output.findings)) lines.push(...output.findings.map((item) => `• ${String(item)}`))
  if (typeof output.sql === 'string') lines.push(output.sql)
  if (typeof output.openapi === 'string') lines.push(output.openapi)
  const document = output.document as { pages?: { nodes?: { data?: { label?: string } }[] }[] } | undefined
  const labels = document?.pages?.flatMap((page) => page.nodes ?? []).map((node) => node.data?.label).filter(Boolean) ?? []
  if (labels.length) lines.push(labels.map((label) => `• ${label}`).join('\n'))
  return lines.filter(Boolean).join('\n') || 'The draft is empty.'
}

export function AgentsPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const promptRef = useRef<HTMLInputElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const [prompt, setPrompt] = useState('')
  const [selected, setSelected] = useState('auto')
  const [tab, setTab] = useState('all')
  const [open, setOpen] = useState<number[]>([])
  const [hint, setHint] = useState<string | null>(null)
  const agents = useQuery({
    queryKey: ['ai-agents'],
    queryFn: () => api.get<{ data: AiAgent[] }>('/ai-agents').then((response) => response.data),
  })
  const runs = useQuery({
    queryKey: ['ai-runs'],
    queryFn: () => api.get<Resource<AiRun[]>>('/ai-runs').then((response) => response.data),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['ai-runs'] })
    void queryClient.invalidateQueries({ queryKey: ['tasks'] })
    void queryClient.invalidateQueries({ queryKey: ['requirements'] })
    void queryClient.invalidateQueries({ queryKey: ['notes'] })
    void queryClient.invalidateQueries({ queryKey: ['qa'] })
    void queryClient.invalidateQueries({ queryKey: ['diagram'] })
    void queryClient.invalidateQueries({ queryKey: ['diagrams'] })
  }

  const review = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'approve' | 'reject' }) => api.post(`/ai-runs/${id}/${action}`),
    onSuccess: (_data, { action }) => {
      refresh()
      toast.success(action === 'approve' ? 'Approved. Creating it now.' : 'Rejected')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  const approveAll = useMutation({
    mutationFn: (ids: number[]) => Promise.all(ids.map((id) => api.post(`/ai-runs/${id}/approve`))),
    onSuccess: (_data, ids) => {
      refresh()
      toast.success(`Approved ${ids.length} draft${ids.length === 1 ? '' : 's'}`)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const list = agents.data ?? []
  const pending = (runs.data ?? []).filter((run) => run.status === 'pending')
  const approvedToday = (runs.data ?? []).filter((run) => run.status === 'approved' && run.approved_at && new Date(run.approved_at).toDateString() === new Date().toDateString()).length
  const visible = pending.filter((run) => tab === 'all' || run.agent?.slug === tab)
  const names = list.map((agent) => agent.name)

  function choose(slug: string) {
    const agent = list.find((item) => item.slug === slug) ?? list[0]
    if (!agent) return
    setSelected(agent.slug)
    setHint(`${agent.name} drafts this from a record. ${NEXT[agent.slug] ?? 'Open the record and ask them there.'}`)
    toast.success(`${agent.name} drafts this from a record.`)
  }

  function submit() {
    const text = prompt.trim()
    if (!text) {
      toast.error('Describe what you want drafted.')
      promptRef.current?.focus()
      return
    }
    choose(selected === 'auto' ? routePrompt(text) : selected)
    setPrompt('')
  }

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        title="Agents"
        meta={`${names.length ? names.join(', ') : 'The agents'} draft work. A person approves it before anything is created.`}
      />
      <div ref={barRef} className="relative rounded-2xl p-px shadow-[0_10px_40px_-18px_rgb(11_122_110/0.35)]">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden>
          <div className="absolute top-1/2 left-1/2 size-[160%] -translate-1/2 bg-[conic-gradient(#2dd4bf,#60a5fa,#c4b5fd,#fbbf24,#2dd4bf)] opacity-55 motion-safe:animate-spin [animation-duration:8s]" />
        </div>
        <div className="relative rounded-[15px] bg-surface p-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <AgentOrb slug="cora" size="sm" />
            <input
              ref={promptRef}
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') submit() }}
              placeholder="Ask an agent to draft something…"
              aria-label="Task for the agents"
              autoComplete="off"
              className="h-11 min-w-0 flex-1 bg-transparent text-[17px] text-text outline-none placeholder:text-text-muted"
            />
            <Button variant="primary" className="h-10 w-full px-4 sm:w-auto" onClick={submit}>Draft it</Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose agent">
            <Pill on={selected === 'auto'} onClick={() => setSelected('auto')}>Auto-route</Pill>
            {list.map((agent) => (
              <Pill key={agent.slug} on={selected === agent.slug} onClick={() => setSelected(agent.slug)}>
                <AgentOrb slug={agent.slug} size="sm" /> {agent.name}
              </Pill>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {IDEAS.map((idea) => (
              <Pill key={idea} muted onClick={() => { setPrompt(idea); promptRef.current?.focus() }}>{idea}</Pill>
            ))}
          </div>
          {hint && <p className="mt-2 text-body-sm text-text-muted">{hint}</p>}
        </div>
      </div>

      <div className="mt-6 mb-2.5 flex items-baseline justify-between">
        <h2 className="text-headline-md">Your agents</h2>
        <p className="text-body-sm text-text-muted">{pending.length} waiting · {approvedToday} approved today</p>
      </div>
      {agents.error ? <ErrorState error={agents.error} onRetry={() => void agents.refetch()} /> : agents.isLoading ? <SkeletonRows /> : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((agent) => {
            const waiting = pending.filter((run) => run.agent?.slug === agent.slug).length
            const reviewed = (runs.data ?? []).filter((run) => run.agent?.slug === agent.slug && run.status !== 'pending')
            const rate = reviewed.length ? Math.round((reviewed.filter((run) => run.status === 'approved').length / reviewed.length) * 100) : null
            const latest = (runs.data ?? []).find((run) => run.agent?.slug === agent.slug)
            return (
              <Card key={agent.id} className="flex flex-col gap-2.5 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <AgentOrb slug={agent.slug} />
                  <div className="min-w-0">
                    <p className="text-base leading-tight font-semibold">{agent.name}</p>
                    <p className="text-body-sm text-text-muted">{agent.persona}</p>
                  </div>
                  <span className={cn('ml-auto inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', agent.status === 'active' ? 'bg-primary-subtle text-primary' : 'bg-surface-hover text-text-muted')}>
                    <span className={cn('size-1.5 rounded-full bg-current', agent.status === 'active' && 'motion-safe:animate-pulse')} />
                    {agent.status === 'active' ? 'Active' : humanize(agent.status)}
                  </span>
                </div>
                <p className="text-sm text-text">{agent.description}</p>
                <p className="flex min-h-5 items-center text-body-sm text-text-muted">
                  {latest ? `Last: ${kindLabel(latest.kind)}` : 'No drafts yet'}
                </p>
                <div className="flex items-center justify-between border-t border-border pt-2.5 text-body-sm text-text-muted">
                  <span>{waiting} waiting{rate != null ? ` · ${rate}% approved` : ''}</span>
                  <button
                    type="button"
                    className="font-semibold text-primary"
                    onClick={() => {
                      setSelected(agent.slug)
                      barRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      promptRef.current?.focus()
                    }}
                  >
                    Assign task
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <h2 className="mt-6 mb-2.5 text-headline-md">Waiting for approval</h2>
      <Card className="overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3">
          <div className="flex flex-wrap gap-1.5">
            <Pill on={tab === 'all'} onClick={() => setTab('all')}>All <span className="text-text-muted">{pending.length}</span></Pill>
            {list.map((agent) => (
              <Pill key={agent.slug} on={tab === agent.slug} onClick={() => setTab(agent.slug)}>
                {agent.name} <span className="text-text-muted">{pending.filter((run) => run.agent?.slug === agent.slug).length}</span>
              </Pill>
            ))}
          </div>
          {can('ai.approve') && (
            <Button variant="primary" size="sm" disabled={visible.length === 0 || approveAll.isPending} onClick={() => approveAll.mutate(visible.map((run) => run.id))}>Approve all</Button>
          )}
        </div>
        {runs.error ? <ErrorState error={runs.error} onRetry={() => void runs.refetch()} /> : runs.isLoading ? <SkeletonRows /> : visible.length === 0 ? (
          <p className="border-t border-border px-4 py-8 text-center text-body-sm text-text-muted">All caught up. Ask an agent to draft something new.</p>
        ) : visible.map((run) => {
          const shown = open.includes(run.id)
          const path = subjectPath(run.subject_type, run.subject_id)
          const busy = review.isPending && review.variables?.id === run.id
          return (
            <div key={run.id} className="border-t border-border px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <AgentOrb slug={run.agent?.slug ?? 'cora'} size="sm" />
                <div className="min-w-0 flex-1">
                  <p>
                    <span className="font-semibold">{run.agent?.name}</span>
                    <span className="ml-1.5 rounded-md border border-border bg-surface-hover px-2 py-px text-xs text-text-muted">{kindLabel(run.kind)}</span>
                    <span className="ml-1.5 text-body-sm text-text-muted">{run.created_at ? timeAgo(run.created_at) : ''}</span>
                  </p>
                  <button type="button" className="text-body-sm font-medium text-primary" onClick={() => setOpen((current) => shown ? current.filter((id) => id !== run.id) : [...current, run.id])}>
                    {shown ? 'Hide draft' : 'Preview draft'}
                  </button>
                  {path && <Link to={path} className="ml-3 text-body-sm text-text-muted hover:text-text">Open record</Link>}
                </div>
                {can('ai.approve') && (
                  <div className="flex gap-2">
                    <Button size="sm" disabled={busy || approveAll.isPending} onClick={() => review.mutate({ id: run.id, action: 'reject' })}>Reject</Button>
                    <Button size="sm" variant="primary" disabled={busy || approveAll.isPending} onClick={() => review.mutate({ id: run.id, action: 'approve' })}>Approve</Button>
                  </div>
                )}
              </div>
              {shown && <pre className="mt-2.5 ml-0 rounded-lg border border-border bg-surface-hover p-3 text-sm whitespace-pre-wrap text-text sm:ml-9">{draftText(run.output)}</pre>}
            </div>
          )
        })}
      </Card>
    </Page>
  )
}

function Pill({ on, muted, children, onClick }: { on?: boolean; muted?: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-body-sm',
        on ? 'border-primary bg-primary-subtle font-semibold text-primary' : muted ? 'border-border bg-surface-hover text-text-muted hover:text-text' : 'border-border bg-surface-hover hover:text-text',
      )}
    >
      {children}
    </button>
  )
}

function AgentOrb({ slug, size = 'md' }: { slug: string; size?: 'sm' | 'md' }) {
  const hue = HUE[slug] ?? 170
  return (
    <span
      aria-hidden
      className={cn('relative inline-block shrink-0 overflow-hidden rounded-full ring-1 ring-black/5', size === 'sm' ? 'size-[26px]' : 'size-10')}
      style={{ boxShadow: `0 6px 16px -4px hsl(${hue} 80% 58% / 0.6)` }}
    >
      <span
        className="absolute -inset-[30%] motion-safe:animate-[spin_9s_linear_infinite]"
        style={{ background: `conic-gradient(hsl(${hue} 85% 62%), hsl(${hue + 55} 90% 72%), hsl(${hue - 45} 85% 58%), hsl(${hue} 85% 62%))` }}
      />
      <span className="absolute inset-0 bg-[radial-gradient(circle_at_30%_26%,rgba(255,255,255,0.95)_0_6%,transparent_38%)]" />
    </span>
  )
}
