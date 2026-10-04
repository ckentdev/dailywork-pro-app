import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { Table, Td, Th, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { CREATE_ACTIONS } from '@/lib/diagram/shapes'
import { DIAGRAM_STATUSES, DIAGRAM_TYPES, type DiagramRecord, type DiagramTemplate } from '@/lib/diagram/types'
import type { Resource } from '@/lib/types'
import { cn, timeAgo } from '@/lib/utils'

const VIEWS = [
  ['all', 'All Diagrams'],
  ['mine', 'My Diagrams'],
  ['recent', 'Recent'],
  ['starred', 'Starred'],
  ['shared', 'Shared With Me'],
  ['project', 'Project Diagrams'],
  ['team', 'Team Diagrams'],
  ['templates', 'Templates'],
  ['trash', 'Trash'],
] as const

export function DiagramsPage() {
  return <Studio />
}

export function ProjectDiagrams() {
  return <Studio />
}

function Studio() {
  const { projectId } = useParams()
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') ?? 'all'
  const type = params.get('type') ?? ''
  const queryClient = useQueryClient()
  const [creating, setCreating] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  const diagrams = useQuery({
    queryKey: ['diagrams', projectId ?? 'all', view, type],
    queryFn: () => api.get<Resource<DiagramRecord[]>>('/diagrams', { view: view === 'templates' ? 'all' : view, project_id: projectId, type: type || undefined }).then((r) => r.data),
    enabled: view !== 'templates' && can('diagrams.view'),
  })

  const templates = useQuery({
    queryKey: ['diagram-templates', type],
    queryFn: () => api.get<Resource<DiagramTemplate[]>>('/diagrams/templates', { type: type || undefined }).then((r) => r.data),
    enabled: can('diagrams.view'),
  })

  const star = useMutation({
    mutationFn: ({ id, starred }: { id: number; starred: boolean }) => (starred ? api.delete(`/diagrams/${id}/star`) : api.post(`/diagrams/${id}/star`)),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['diagrams'] }),
  })

  return (
    <Page className="max-w-none">
      <PageHeader
        title="Diagram Studio"
        meta={projectId ? 'Diagrams for this project' : 'Architecture, flows and whiteboards'}
        actions={can('diagrams.edit') ? <Button size="sm" onClick={() => setGenerating(true)}>Generate with AI</Button> : undefined}
      />
      <div className="mb-4 flex gap-1 overflow-x-auto text-sm">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setParams((current) => { current.set('view', id); return current })} className={cn('shrink-0 rounded px-2 py-1', view === id ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800')}>
            {label}
          </button>
        ))}
      </div>
      {projectId && (
        <div className="mb-4 flex gap-1 overflow-x-auto">
          <TypeChip label="All" active={!type} onClick={() => setParams((current) => { current.delete('type'); return current })} />
          {DIAGRAM_TYPES.map((item) => (
            <TypeChip key={item.value} label={item.label} active={type === item.value} onClick={() => setParams((current) => { current.set('type', item.value); return current })} />
          ))}
        </div>
      )}
      {can('diagrams.edit') && view !== 'trash' && (
        <div className="mb-5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Create new</p>
          <div className="flex flex-wrap gap-2">
            {CREATE_ACTIONS.map((action) => (
              <Button key={action.type} size="sm" variant="secondary" onClick={() => setCreating(action.type)}>{action.label}</Button>
            ))}
          </div>
        </div>
      )}
      {view !== 'templates' && (
        <Card className="mb-5">
          {diagrams.error ? <ErrorState error={diagrams.error} onRetry={() => void diagrams.refetch()} /> : diagrams.isLoading ? <SkeletonRows rows={6} /> : (diagrams.data ?? []).length === 0 ? (
            <EmptyState title="No diagrams" hint="Create a blank diagram or start from a template." />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Project</Th>
                  <Th>Owner</Th>
                  <Th>Modified</Th>
                  <Th>Editor</Th>
                  <Th>Status</Th>
                  <Th>Shared</Th>
                  <Th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {(diagrams.data ?? []).map((diagram) => (
                  <Tr key={diagram.id}>
                    <Td><Link to={`/diagrams/${diagram.id}`} className="font-medium hover:underline">{diagram.name}</Link>{diagram.is_official && <span className="ml-2 text-[11px] text-emerald-700">Official</span>}</Td>
                    <Td>{diagram.project?.name ?? '—'}</Td>
                    <Td>{diagram.owner?.name ?? '—'}</Td>
                    <Td>{diagram.updated_at ? timeAgo(diagram.updated_at) : '—'}</Td>
                    <Td>{diagram.updated_by?.name ?? '—'}</Td>
                    <Td>{DIAGRAM_STATUSES.find((item) => item.value === diagram.status)?.label ?? diagram.status}</Td>
                    <Td>{diagram.shares_count ?? 0}</Td>
                    <Td>
                      <button type="button" aria-label="Star" onClick={() => star.mutate({ id: diagram.id, starred: Boolean(diagram.starred) })}>
                        <Star className={cn('size-4', diagram.starred ? 'fill-amber-400 text-amber-500' : 'text-slate-400')} />
                      </button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      )}
      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">Templates</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {(templates.data ?? []).map((template) => (
            <button key={template.id} type="button" onClick={() => setCreating(`template:${template.id}`)} className="rounded border border-slate-200 bg-white p-3 text-left hover:border-slate-400 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-medium">{template.name}</p>
              <p className="mt-1 text-xs text-slate-500">{template.description}</p>
              <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-400">{template.category}</p>
            </button>
          ))}
        </div>
      </div>
      {creating && (
        <CreateDialog
          kind={creating}
          projectId={projectId ? Number(projectId) : undefined}
          onClose={() => setCreating(null)}
        />
      )}
      {generating && <GenerateDialog projectId={projectId ? Number(projectId) : undefined} onClose={() => setGenerating(false)} />}
    </Page>
  )
}

function TypeChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={cn('shrink-0 rounded border px-2 py-0.5 text-xs', active ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900' : 'border-slate-200 text-slate-600 dark:border-slate-700')}>{label}</button>
}

function CreateDialog({ kind, projectId, onClose }: { kind: string; projectId?: number; onClose: () => void }) {
  const templateId = kind.startsWith('template:') ? Number(kind.slice(9)) : null
  const type = templateId ? 'architecture' : kind === 'blank' ? 'architecture' : kind
  const [name, setName] = useState(CREATE_ACTIONS.find((item) => item.type === kind)?.label ?? 'Untitled diagram')
  const create = useMutation({
    mutationFn: () => templateId
      ? api.post<Resource<DiagramRecord>>(`/diagrams/templates/${templateId}/use`, { name, project_id: projectId }).then((r) => r.data)
      : api.post<Resource<DiagramRecord>>('/diagrams', { name, type, project_id: projectId }).then((r) => r.data),
    onSuccess: (diagram) => {
      window.location.assign(`/diagrams/${diagram.id}`)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Create diagram" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Create</Button></>}>
      <Field label="Name"><Input value={name} onChange={(event) => setName(event.target.value)} /></Field>
    </Dialog>
  )
}

function GenerateDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const [prompt, setPrompt] = useState('Create a Laravel SaaS architecture with a React frontend, Laravel API, Redis queue, MySQL database, object storage, email, and a payment gateway.')
  const [name, setName] = useState('Generated architecture')
  const generate = useMutation({
    mutationFn: async () => {
      const diagram = await api.post<Resource<DiagramRecord>>('/diagrams', { name, type: 'architecture', project_id: projectId }).then((r) => r.data)
      await api.post('/ai-runs', { kind: 'diagram_generate', subject_type: 'diagram', subject_id: diagram.id, prompt })
      return diagram
    },
    onSuccess: (diagram) => {
      toast.success('A draft is waiting for approval')
      window.location.assign(`/diagrams/${diagram.id}`)
    },
    onError: (error) => toast.error(errorMessage(error)),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Generate with AI" description="The result is an editable diagram. Nothing is applied until you approve the draft." footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={generate.isPending} onClick={() => generate.mutate()}>Generate</Button></>}>
      <div className="space-y-3">
        <Field label="Name"><Input value={name} onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Describe the system"><Textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} /></Field>
      </div>
    </Dialog>
  )
}
