import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight, Folder, FolderOpen, Plus, Workflow } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { DrawioFrame } from '@/components/diagrams/DrawioFrame'
import { StudioViewToggle, studioLayoutClass, useStudioView } from '@/components/studio/view'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/form'
import { Page, PageHeader, Pagination, useClientPage } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { usePageDocumentTitle } from '@/lib/page-meta'

interface DiagramFolderCard {
  id: number
  name: string
  parent_id: number | null
}

interface DiagramCard {
  id: number
  name: string
  folder_id: number | null
  thumbnail: string | null
  drawio_xml?: string | null
}

function studioBase(projectId?: string) {
  return projectId ? `/projects/${projectId}/diagrams/drawio` : '/diagrams/drawio'
}

export function DrawioStudioPage() {
  const { diagramId } = useParams()
  return diagramId ? <DrawioEditor /> : <DrawioLibrary />
}

function DrawioLibrary() {
  const { projectId } = useParams()
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const folder = params.get('folder') || 'root'
  const canEdit = can('diagrams.edit')
  const [view, setView] = useStudioView()
  const [draft, setDraft] = useState<'folder' | 'diagram' | null>(null)
  const [name, setName] = useState('')

  const folders = useQuery({
    queryKey: ['diagram-folders', 'drawio', folder],
    queryFn: () => api.get<{ data: DiagramFolderCard[] }>('/diagram-folders', { parent_id: folder, kind: 'drawio' }).then((result) => result.data),
  })
  const diagrams = useQuery({
    queryKey: ['diagrams', 'drawio', folder, projectId ?? 'all'],
    queryFn: () => api.get<{ data: DiagramCard[] }>('/diagrams', {
      folder_id: folder,
      project_id: projectId,
      view: 'all',
      exclude_type: 'whiteboard',
    }).then((result) => result.data),
  })
  const current = useQuery({
    queryKey: ['diagram-folder', folder],
    queryFn: () => api.get<{ data: { ancestors: { id: number; name: string }[] } }>(`/diagram-folders/${folder}`).then((result) => result.data),
    enabled: folder !== 'root',
  })

  const crumbs = [{ id: 'root', name: 'Diagrams' }, ...(current.data?.ancestors ?? []).map((item) => ({ id: String(item.id), name: item.name }))]
  const items = [
    ...(folders.data ?? []).map((item) => ({ kind: 'folder' as const, item })),
    ...(diagrams.data ?? []).map((item) => ({ kind: 'diagram' as const, item })),
  ]
  const page = useClientPage(items, 12)
  const base = studioBase(projectId)

  function openFolder(id: string) {
    setParams((currentParams) => {
      if (id === 'root') currentParams.delete('folder')
      else currentParams.set('folder', id)
      return currentParams
    })
  }

  const createFolder = useMutation({
    mutationFn: (folderName: string) => api.post('/diagram-folders', {
      name: folderName,
      kind: 'drawio',
      parent_id: folder === 'root' ? null : Number(folder),
    }),
    onSuccess: async () => {
      setDraft(null)
      setName('')
      await queryClient.invalidateQueries({ queryKey: ['diagram-folders', 'drawio', folder] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const createDiagram = useMutation({
    mutationFn: (diagramName: string) => api.post<{ data: { id: number } }>('/diagrams', {
      name: diagramName,
      type: 'flowchart',
      folder_id: folder === 'root' ? null : Number(folder),
      project_id: projectId ? Number(projectId) : null,
    }),
    onSuccess: (result) => navigate(`${base}/${result.data.id}`),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const removeFolder = useMutation({
    mutationFn: (id: number) => api.delete(`/diagram-folders/${id}`),
    onSuccess: async () => {
      toast.success('Folder removed. Its diagrams moved up one level.')
      await queryClient.invalidateQueries({ queryKey: ['diagram-folders'] })
      await queryClient.invalidateQueries({ queryKey: ['diagrams', 'drawio'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const removeDiagram = useMutation({
    mutationFn: (id: number) => api.delete(`/diagrams/${id}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['diagrams', 'drawio'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = name.trim()
    if (!value || !draft) return
    if (draft === 'folder') createFolder.mutate(value)
    else createDiagram.mutate(value)
  }

  return (
    <Page>
      <PageHeader
        title="Create with Draw.io"
        meta="Diagrams stay in Dailywork and open in Draw.io here."
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <StudioViewToggle value={view} onChange={setView} />
            {canEdit ? (
              <>
                <Button onClick={() => { setName(''); setDraft('folder') }}>
                  <Folder />
                  New folder
                </Button>
                <Button variant="primary" onClick={() => { setName(''); setDraft('diagram') }}>
                  <Plus />
                  New diagram
                </Button>
              </>
            ) : null}
          </div>
        )}
      />
      <FolderBreadcrumbs path={crumbs} onOpen={openFolder} />
      {folders.isLoading || diagrams.isLoading ? (
        <p className="text-body-sm text-text-muted">Loading diagrams...</p>
      ) : page.meta.total === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-surface px-6 py-14 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
            <Workflow className="size-6" aria-hidden />
          </div>
          <p className="text-headline-md text-text">{folder === 'root' ? 'No diagrams yet' : 'This folder is empty'}</p>
          <p className="mt-1 max-w-sm text-body-sm text-text-muted">Create a diagram to edit it with Draw.io inside Dailywork, or add a folder to group them.</p>
        </div>
      ) : (
        <>
          <div className={studioLayoutClass(view)}>
            {page.rows.map((entry) => entry.kind === 'folder' ? (
              <article key={`folder-${entry.item.id}`} className={view === 'list' ? 'flex items-center gap-2 border-b border-border px-2 py-1.5 last:border-b-0 hover:bg-surface-hover' : 'overflow-hidden rounded-lg border border-border bg-surface shadow-sm transition-shadow hover:shadow-md'}>
                <button type="button" onClick={() => openFolder(String(entry.item.id))} className={view === 'list' ? 'flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1 text-left' : 'block w-full cursor-pointer text-left'}>
                  {view === 'list' ? (
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-subtle text-primary">
                      <Folder className="size-4" aria-hidden />
                    </span>
                  ) : (
                    <span className="flex aspect-video items-center justify-center bg-primary-subtle">
                      <FolderCover />
                    </span>
                  )}
                  <span className={view === 'list' ? 'truncate text-sm font-medium' : 'flex items-center gap-1.5 px-3 py-2 text-sm font-medium'}>
                    {view === 'grid' ? <Folder className="size-3.5 shrink-0 text-text-muted" aria-hidden /> : null}
                    <span className="truncate">{entry.item.name}</span>
                  </span>
                </button>
                {canEdit ? (
                  <div className={view === 'list' ? 'shrink-0' : 'flex justify-end px-2 pb-2'}>
                    <Button size="sm" variant="ghost" loading={removeFolder.isPending && removeFolder.variables === entry.item.id} onClick={() => removeFolder.mutate(entry.item.id)}>
                      Remove
                    </Button>
                  </div>
                ) : null}
              </article>
            ) : (
              <article key={`diagram-${entry.item.id}`} className={view === 'list' ? 'flex items-center gap-2 border-b border-border px-2 py-1.5 last:border-b-0 hover:bg-surface-hover' : 'overflow-hidden rounded-lg border border-border bg-surface shadow-sm transition-shadow hover:shadow-md'}>
                <button type="button" onClick={() => navigate(`${base}/${entry.item.id}`)} className={view === 'list' ? 'flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1 text-left' : 'block w-full cursor-pointer text-left'}>
                  {entry.item.thumbnail ? (
                    view === 'list' ? (
                      <img src={entry.item.thumbnail} alt="" className="h-10 w-16 shrink-0 rounded-md bg-surface object-contain" />
                    ) : (
                      <span className="block aspect-video w-full overflow-hidden bg-surface">
                        <img src={entry.item.thumbnail} alt="" className="size-full object-contain" />
                      </span>
                    )
                  ) : (
                    <span className={view === 'list' ? 'flex h-10 w-16 shrink-0 items-center justify-center rounded-md bg-surface-hover text-text-muted' : 'flex aspect-video items-center justify-center bg-surface-hover text-text-muted'}>
                      <Workflow className={view === 'list' ? 'size-4' : 'size-8'} aria-hidden />
                    </span>
                  )}
                  <span className={view === 'list' ? 'flex min-w-0 items-center gap-1.5 text-sm font-medium' : 'flex items-center gap-1.5 px-3 py-2 text-sm font-medium'}>
                    <Workflow className="size-3.5 shrink-0 text-text-muted" aria-hidden />
                    <span className="truncate">{entry.item.name}</span>
                  </span>
                </button>
                {canEdit ? (
                  <div className={view === 'list' ? 'shrink-0' : 'flex justify-end px-2 pb-2'}>
                    <Button size="sm" variant="ghost" loading={removeDiagram.isPending && removeDiagram.variables === entry.item.id} onClick={() => removeDiagram.mutate(entry.item.id)}>
                      Remove
                    </Button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
          <Pagination meta={page.meta} onPage={page.setPage} />
        </>
      )}
      <Dialog
        open={draft !== null}
        onOpenChange={(open) => { if (!open) setDraft(null) }}
        title={draft === 'folder' ? 'New folder' : 'New diagram'}
        size="sm"
        footer={(
          <>
            <Button onClick={() => setDraft(null)}>Cancel</Button>
            <Button variant="primary" loading={createFolder.isPending || createDiagram.isPending} onClick={() => { if (name.trim() && draft) (draft === 'folder' ? createFolder : createDiagram).mutate(name.trim()) }}>
              Create
            </Button>
          </>
        )}
      >
        <form onSubmit={submit}>
          <Field label="Name">
            <Input value={name} autoFocus onChange={(event) => setName(event.target.value)} placeholder={draft === 'folder' ? 'Client diagrams' : 'Network overview'} />
          </Field>
        </form>
      </Dialog>
    </Page>
  )
}

function DrawioEditor() {
  const { diagramId } = useParams()
  const diagram = useQuery({
    queryKey: ['diagram', diagramId],
    queryFn: () => api.get<{ data: DiagramCard }>(`/diagrams/${diagramId}`).then((result) => result.data),
    enabled: Boolean(diagramId),
  })
  usePageDocumentTitle(diagram.data?.name ?? 'Create with Draw.io')
  const xmlRef = useRef('')
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (diagram.data?.drawio_xml) xmlRef.current = diagram.data.drawio_xml
  }, [diagram.data?.drawio_xml])

  const save = useMutation({
    mutationFn: (body: { xml: string; thumbnail?: string; checkpoint?: boolean }) => api.put(`/diagrams/${diagramId}/drawio`, body),
    onError: (error) => toast.error(errorMessage(error)),
  })

  function persist(xml: string, checkpoint: boolean) {
    xmlRef.current = xml
    window.clearTimeout(timer.current)
    if (checkpoint) {
      save.mutate({ xml, checkpoint: true })
      return
    }
    timer.current = window.setTimeout(() => save.mutate({ xml }), 800)
  }

  return (
    <div className="relative h-full min-h-0 flex-1">
      {diagram.isSuccess ? (
        <DrawioFrame
          xml={diagram.data.drawio_xml ?? ''}
          title={diagram.data.name}
          onSave={persist}
          onPreview={(dataUrl) => {
            if (dataUrl.length <= 200000 && xmlRef.current) save.mutate({ xml: xmlRef.current, thumbnail: dataUrl })
          }}
        />
      ) : (
        <p className="p-6 text-body-sm text-text-muted">{diagram.isError ? 'This diagram is unavailable.' : 'Opening Draw.io...'}</p>
      )}
    </div>
  )
}

function FolderBreadcrumbs({ path, onOpen }: { path: { id: string; name: string }[]; onOpen: (id: string) => void }) {
  if (path.length <= 1) return null
  return (
    <nav aria-label="Folder" className="mb-3 flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-lg border border-border bg-surface px-1.5 py-1.5">
      {path.map((crumb, index) => {
        const current = index === path.length - 1
        const Icon = current ? FolderOpen : Folder
        return (
          <span key={`${crumb.id}-${index}`} className="flex min-w-0 items-center">
            {index > 0 ? <ChevronRight className="size-3.5 shrink-0 text-text-muted" aria-hidden /> : null}
            <button
              type="button"
              onClick={() => onOpen(crumb.id)}
              aria-current={current ? 'page' : undefined}
              className={current ? 'flex min-w-0 items-center gap-1.5 rounded-md bg-primary-subtle px-2 py-1 text-sm font-medium text-primary' : 'flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-text-muted hover:bg-surface-hover hover:text-text'}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{crumb.name}</span>
            </button>
          </span>
        )
      })}
    </nav>
  )
}

function FolderCover() {
  return (
    <svg viewBox="0 0 120 80" className="h-16 w-auto" aria-hidden>
      <rect x="18" y="16" width="72" height="52" rx="4" fill="#fff" />
      <path d="M16 28h34l6 8h48a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6V28z" fill="var(--color-primary)" />
      <path d="M16 40h88v30a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6V40z" fill="var(--color-primary-hover)" />
    </svg>
  )
}
