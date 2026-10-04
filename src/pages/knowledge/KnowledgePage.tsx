import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, FileText, Plus, Scale } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { AskAgent } from '@/components/ai/AskAgent'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, SearchInput, Select, Textarea } from '@/components/ui/form'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { DOCUMENT_CATEGORIES, NOTE_TYPES } from '@/lib/constants'
import type { KnowledgeDocument, KnowledgeNote, Resource, WikiEntry } from '@/lib/types'
import { formatDate, timeAgo } from '@/lib/utils'
import { useProject } from '@/pages/projects/ProjectLayout'

type KnowledgeTab = 'documents' | 'wiki' | 'articles' | 'decisions'

export function KnowledgePage() {
  return (
    <Page>
      <PageHeader title="Knowledge" meta="Documents, wiki, articles and decisions" />
      <KnowledgeArea />
    </Page>
  )
}

export function ProjectFiles() {
  const { project } = useProject()
  return <DocumentsPanel projectId={project.id} canEdit={Boolean(project.abilities['knowledge.edit'])} />
}

export function ProjectDocs() {
  const { project } = useProject()
  const canEdit = Boolean(project.abilities['knowledge.edit'])
  return (
    <div className="space-y-6">
      <WikiPanel projectId={project.id} canEdit={canEdit} />
      <NotesPanel projectId={project.id} canEdit={canEdit} />
    </div>
  )
}

function KnowledgeArea() {
  const { can, session } = useAuth()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as KnowledgeTab) || 'documents'
  const canEdit = can('knowledge.edit') && !session?.is_external
  const setTab = (value: KnowledgeTab) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (value === 'documents') next.delete('tab')
      else next.set('tab', value)
      return next
    })

  return (
    <>
      <Toolbar>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'documents', label: 'Documents' },
            { value: 'wiki', label: 'Wiki' },
            { value: 'articles', label: 'Articles' },
            { value: 'decisions', label: 'Decisions' },
          ]}
        />
      </Toolbar>
      {tab === 'documents' && <DocumentsPanel canEdit={canEdit} />}
      {tab === 'wiki' && <WikiPanel canEdit={canEdit} />}
      {tab === 'articles' && <ArticlesPanel canEdit={canEdit} />}
      {tab === 'decisions' && <NotesPanel canEdit={canEdit} decisions />}
    </>
  )
}

function DocumentsPanel({ projectId, canEdit }: { projectId?: number; canEdit: boolean }) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['documents', projectId ?? 'all', search],
    queryFn: () => api.get<Resource<KnowledgeDocument[]>>('/documents', { project_id: projectId, search: search || undefined }).then((r) => r.data),
  })

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search documents…" className="w-56" />
        {canEdit && (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus /> Upload
          </Button>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows />
        ) : data.length === 0 ? (
          <EmptyState icon={FileText} title="No documents" hint="Upload contracts, designs and manuals. Each upload keeps the previous version." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Title</Th>
                <Th>Category</Th>
                {!projectId && <Th className="hidden md:table-cell">Project</Th>}
                <Th className="hidden sm:table-cell">File</Th>
                <Th className="text-right">Updated</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((document) => (
                <Tr key={document.id} onClick={() => navigate(`/knowledge/documents/${document.id}`)}>
                  <Td>
                    <span className="font-medium">{document.title}</span>
                    {document.visibility === 'shared' && <Badge tone="info" className="ml-2">Shared</Badge>}
                  </Td>
                  <Td className="text-slate-500">{labelOf(DOCUMENT_CATEGORIES, document.category)}</Td>
                  {!projectId && <Td className="hidden text-slate-500 md:table-cell">{document.project?.code ?? '—'}</Td>}
                  <Td className="hidden text-slate-500 sm:table-cell">{document.current_version ? `v${document.current_version.version}` : '—'}</Td>
                  <Td className="text-right text-xs text-slate-500">{timeAgo(document.updated_at)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && <UploadDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </>
  )
}

function UploadDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('technical')
  const [visibility, setVisibility] = useState('internal')
  const [file, setFile] = useState<File | null>(null)
  const save = useMutation({
    mutationFn: () => {
      const body = new FormData()
      body.set('title', title.trim())
      body.set('category', category)
      body.set('visibility', visibility)
      if (projectId) body.set('project_id', String(projectId))
      if (file) body.set('file', file)
      return api.post<Resource<KnowledgeDocument>>('/documents', body)
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
      toast.success('Document uploaded')
      onClose()
      navigate(`/knowledge/documents/${result.data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Upload document"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!title.trim() || !file} loading={save.isPending} onClick={() => save.mutate()}>
            Upload
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}</Field>
        <Field label="Category">{(id) => <CategorySelect id={id} value={category} onChange={setCategory} />}</Field>
        <Field label="Visibility" hint="Shared documents are visible to the client on this project.">
          {(id) => <VisibilitySelect id={id} value={visibility} onChange={setVisibility} />}
        </Field>
        <Field label="File" hint="PDF, images, Office files, text or zip. Up to 20 MB.">
          {(id) => <Input id={id} type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />}
        </Field>
      </div>
    </Dialog>
  )
}

function WikiPanel({ projectId, canEdit }: { projectId?: number; canEdit: boolean }) {
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['wiki', projectId ?? 'all'],
    queryFn: () => api.get<Resource<WikiEntry[]>>('/wiki', { project_id: projectId }).then((r) => r.data),
  })

  return (
    <section>
      <Toolbar>
        <h2 className="text-sm font-semibold">Wiki</h2>
        {canEdit && (
          <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus /> Page
          </Button>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows />
        ) : data.length === 0 ? (
          <EmptyState icon={BookOpen} title="No wiki pages" hint="Write how the product works so the next person does not have to ask." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.map((page) => (
              <li key={page.id}>
                <Link to={`/knowledge/wiki/${page.id}`} className="flex items-start justify-between gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-900/60">
                  <span>
                    <span className="font-medium">{page.title}</span>
                    {page.excerpt && <span className="mt-0.5 block text-xs text-slate-500">{page.excerpt}</span>}
                  </span>
                  {page.visibility === 'shared' && <Badge tone="info">Shared</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {creating && <PageDialog kind="wiki" projectId={projectId} onClose={() => setCreating(false)} onCreated={(id) => navigate(`/knowledge/wiki/${id}`)} />}
    </section>
  )
}

function ArticlesPanel({ canEdit }: { canEdit: boolean }) {
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['articles'],
    queryFn: () => api.get<Resource<WikiEntry[]>>('/articles').then((r) => r.data),
  })

  return (
    <>
      <Toolbar>
        {canEdit && (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus /> Article
          </Button>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows />
        ) : data.length === 0 ? (
          <EmptyState icon={BookOpen} title="No articles" hint="Published articles are the knowledge base clients and the team can search." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.map((article) => (
              <li key={article.id}>
                <button type="button" onClick={() => navigate(`/knowledge/articles/${article.id}`)} className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60">
                  <span>
                    <span className="font-medium">{article.title}</span>
                    {article.excerpt && <span className="mt-0.5 block text-xs text-slate-500">{article.excerpt}</span>}
                  </span>
                  {article.category && <span className="text-xs text-slate-500">{article.category}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {creating && <PageDialog kind="article" onClose={() => setCreating(false)} onCreated={(id) => navigate(`/knowledge/articles/${id}`)} />}
    </>
  )
}

function NotesPanel({ projectId, canEdit, decisions = false }: { projectId?: number; canEdit: boolean; decisions?: boolean }) {
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['notes', projectId ?? 'all', decisions ? 'decision' : 'all'],
    queryFn: () => api.get<Resource<KnowledgeNote[]>>('/notes', { project_id: projectId, type: decisions ? 'decision' : undefined }).then((r) => r.data),
  })

  return (
    <section>
      <Toolbar>
        <h2 className="text-sm font-semibold">{decisions ? 'Decision log' : 'Notes'}</h2>
        {canEdit && (
          <Button size="sm" className="ml-auto" onClick={() => setCreating(true)}>
            <Plus /> {decisions ? 'Decision' : 'Note'}
          </Button>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows />
        ) : data.length === 0 ? (
          <EmptyState icon={Scale} title={decisions ? 'No decisions recorded' : 'No notes'} hint="Record what was decided, and when, so it stays after the meeting." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.map((note) => (
              <li key={note.id} className="px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{note.title}</span>
                  <Badge>{labelOf(NOTE_TYPES, note.type)}</Badge>
                  {note.visibility === 'shared' && <Badge tone="info">Shared</Badge>}
                  {note.type === 'meeting' && <AskAgent kind="meeting_to_requirements" subjectType="note" subjectId={note.id} label="Ask Cora" />}
                  <span className="ml-auto text-xs text-slate-500">{formatDate(note.decided_at ?? note.created_at)}</span>
                </div>
                <p className="mt-1 text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-400">{note.body}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {creating && <NoteDialog projectId={projectId} decision={decisions} onClose={() => setCreating(false)} />}
    </section>
  )
}

function PageDialog({ kind, projectId, onClose, onCreated }: { kind: 'wiki' | 'article'; projectId?: number; onClose: () => void; onCreated: (id: number) => void }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState('internal')
  const [category, setCategory] = useState('')
  const save = useMutation({
    mutationFn: () =>
      api.post<Resource<WikiEntry>>(kind === 'wiki' ? '/wiki' : '/articles', {
        title: title.trim(),
        body_markdown: body,
        visibility,
        project_id: projectId ?? null,
        category: category || null,
      }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: [kind === 'wiki' ? 'wiki' : 'articles'] })
      toast.success(kind === 'wiki' ? 'Page created' : 'Article published')
      onClose()
      onCreated(result.data.id)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      size="lg"
      onOpenChange={(open) => !open && onClose()}
      title={kind === 'wiki' ? 'New wiki page' : 'New article'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!title.trim() || !body.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}</Field>
        {kind === 'article' && (
          <Field label="Category" optional>{(id) => <Input id={id} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Billing" />}</Field>
        )}
        <Field label="Visibility">{(id) => <VisibilitySelect id={id} value={visibility} onChange={setVisibility} />}</Field>
        <Field label="Body" hint="Markdown: headings, lists, **bold** and links.">
          {(id) => <Textarea id={id} rows={8} value={body} onChange={(e) => setBody(e.target.value)} />}
        </Field>
      </div>
    </Dialog>
  )
}

function NoteDialog({ projectId, decision, onClose }: { projectId?: number; decision: boolean; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [type, setType] = useState(decision ? 'decision' : 'meeting')
  const [visibility, setVisibility] = useState(decision ? 'shared' : 'internal')
  const save = useMutation({
    mutationFn: () => api.post('/notes', { title: title.trim(), body, type, visibility, project_id: projectId ?? null, decided_at: type === 'decision' ? new Date().toISOString() : null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notes'] })
      toast.success(type === 'decision' ? 'Decision recorded' : 'Note saved')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={decision ? 'Record a decision' : 'New note'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!title.trim() || !body.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />}</Field>
        {!decision && (
          <Field label="Type">
            {(id) => (
              <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
                {NOTE_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Visibility">{(id) => <VisibilitySelect id={id} value={visibility} onChange={setVisibility} />}</Field>
        <Field label="What was decided">{(id) => <Textarea id={id} rows={5} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
      </div>
    </Dialog>
  )
}

function CategorySelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {DOCUMENT_CATEGORIES.map((item) => (
        <option key={item.value} value={item.value}>{item.label}</option>
      ))}
    </Select>
  )
}

function VisibilitySelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="internal">Internal</option>
      <option value="shared">Shared with client</option>
    </Select>
  )
}

function labelOf(options: readonly { value: string; label: string }[], value: string): string {
  return options.find((item) => item.value === value)?.label ?? value
}
