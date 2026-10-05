import { useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Folder, Presentation, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { FigmaLogo } from '@/components/brand/logos'
import { goToCanva, openCanvaWindow } from '@/components/presentations/CanvaButton'
import { StudioViewToggle, studioLayoutClass, useStudioView } from '@/components/studio/view'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/form'
import { Page, PageHeader, Pagination, useClientPage } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'

interface FigmaFileCard {
  file_key: string
  name: string
  editor_type: string | null
  folder_name: string | null
  thumbnail_url: string | null
  url: string
  touched_at: string | null
}

function kindLabel(editor: string | null) {
  if (editor === 'slides') return 'Slides'
  if (editor === 'figjam') return 'FigJam'
  return 'Design'
}

export function FigmaStudioPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canEdit = can('presentations.edit')
  const [view, setView] = useStudioView()
  const status = useQuery({
    queryKey: ['figma'],
    queryFn: () => api.get<{ configured: boolean; connected: boolean }>('/figma'),
  })
  const connected = Boolean(status.data?.connected)
  const files = useQuery({
    queryKey: ['figma-files'],
    queryFn: () => api.get<{ data: FigmaFileCard[] }>('/figma/files'),
    enabled: connected,
  })
  const [pending, setPending] = useState(false)
  const [url, setUrl] = useState('')
  const page = useClientPage(files.data?.data ?? [], 12)

  const addFile = useMutation({
    mutationFn: (link: string) => api.post<{ data: FigmaFileCard }>('/figma/files', { url: link }),
    onSuccess: async () => {
      setUrl('')
      await queryClient.invalidateQueries({ queryKey: ['figma-files'] })
      toast.success('Figma file added')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const removeFile = useMutation({
    mutationFn: (key: string) => api.delete(`/figma/files/${key}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['figma-files'] })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  async function connect() {
    const tab = openCanvaWindow()
    setPending(true)
    try {
      const start = await api.post<{ url: string }>('/figma/connect', { return_to: '/presentations/figma' })
      goToCanva(tab, start.url)
    } catch (error) {
      tab?.close()
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  async function disconnect() {
    setPending(true)
    try {
      await api.delete('/figma')
      await queryClient.invalidateQueries({ queryKey: ['figma'] })
      await queryClient.invalidateQueries({ queryKey: ['figma-files'] })
      toast.success('Figma disconnected')
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const link = url.trim()
    if (!link || addFile.isPending) return
    addFile.mutate(link)
  }

  return (
    <Page>
      <PageHeader
        title="Figma"
        meta={connected ? 'Files saved for this organization.' : 'Connect Figma for this organization.'}
        actions={connected ? (
          <div className="flex flex-wrap items-center gap-2">
            <StudioViewToggle value={view} onChange={setView} />
            {canEdit ? (
              <>
                <span className="inline-flex h-control items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-label-md text-text">
                  <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
                  Connected
                </span>
                <Button variant="danger" loading={pending} onClick={() => void disconnect()}>
                  <Unplug />
                  Disconnect
                </Button>
              </>
            ) : null}
          </div>
        ) : undefined}
      />

      {status.data?.configured === false ? (
        <FigmaPanel>
          <FigmaMark />
          <p className="text-headline-md text-text">Add the Figma app</p>
          <p className="mt-1 max-w-md text-body-sm text-text-muted">
            Create an OAuth app in Figma and set FIGMA_CLIENT_ID and FIGMA_CLIENT_SECRET on the server. Use scopes current_user:read and file_metadata:read. The redirect URL is {window.location.origin}/presentations/figma/callback.
          </p>
        </FigmaPanel>
      ) : status.data && !connected ? (
        <FigmaPanel>
          <FigmaMark />
          <p className="text-headline-md text-text">Connect Figma</p>
          <p className="mt-1 max-w-sm text-body-sm text-text-muted">Dailywork keeps the files you add and opens them in Figma. Editing stays in Figma.</p>
          {canEdit ? (
            <Button variant="primary" className="mt-5" loading={pending} onClick={() => void connect()}>
              Connect Figma
            </Button>
          ) : (
            <p className="mt-4 max-w-sm text-body-sm text-text-muted">Ask someone who can edit presentations to connect Figma.</p>
          )}
        </FigmaPanel>
      ) : (
        <div>
          {canEdit && connected ? (
            <form onSubmit={submit} className="mb-4 flex flex-col gap-2 sm:flex-row">
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="Paste a Figma design, slides, FigJam, or prototype link"
                aria-label="Figma link"
                className="min-w-0 flex-1"
              />
              <Button type="submit" variant="primary" loading={addFile.isPending} disabled={!url.trim()}>
                Add file
              </Button>
            </form>
          ) : null}

          {files.isLoading ? (
            <p className="text-body-sm text-text-muted">Loading Figma files...</p>
          ) : page.meta.total === 0 ? (
            <FigmaPanel>
              <FigmaMark />
              <p className="text-headline-md text-text">No Figma files yet</p>
              <p className="mt-1 max-w-sm text-body-sm text-text-muted">Paste a figma.com link. Figma does not offer a list of every file, so Dailywork saves the ones you add.</p>
            </FigmaPanel>
          ) : (
            <>
              <div className={studioLayoutClass(view)}>
                {page.rows.map((file) => (
                  <article key={file.file_key} className={view === 'list' ? 'flex items-center gap-2 border-b border-border px-2 py-1.5 last:border-b-0 hover:bg-surface-hover' : 'overflow-hidden rounded-lg border border-border bg-surface shadow-sm transition-shadow hover:shadow-md'}>
                    <a href={file.url} target="_blank" rel="noopener noreferrer" className={view === 'list' ? 'flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1' : 'block cursor-pointer'}>
                      <span className={view === 'list' ? 'relative block shrink-0' : 'relative block'}>
                        {file.thumbnail_url ? (
                          <img src={file.thumbnail_url} alt="" className={view === 'list' ? 'h-10 w-16 rounded-md object-cover' : 'aspect-video w-full object-cover'} />
                        ) : (
                          <span className={view === 'list' ? 'flex h-10 w-16 items-center justify-center rounded-md bg-surface-hover' : 'flex aspect-video items-center justify-center bg-surface-hover'}>
                            <FigmaLogo className={view === 'list' ? 'h-4 w-auto' : 'h-8 w-auto'} />
                          </span>
                        )}
                        {view === 'grid' ? <span className="absolute left-2 top-2 rounded-md bg-surface/90 px-1.5 py-0.5 text-label-sm text-text">{kindLabel(file.editor_type)}</span> : null}
                      </span>
                      {view === 'list' ? (
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 text-sm font-medium">
                            {file.editor_type === 'slides' ? <Presentation className="size-3.5 shrink-0 text-text-muted" aria-hidden /> : <FigmaLogo className="size-3.5 shrink-0" />}
                            <span className="truncate">{file.name}</span>
                          </span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-body-sm text-text-muted">
                            <span>{kindLabel(file.editor_type)}</span>
                            {file.folder_name ? (
                              <>
                                <Folder className="size-3.5 shrink-0" aria-hidden />
                                <span className="truncate">{file.folder_name}</span>
                              </>
                            ) : null}
                          </span>
                        </span>
                      ) : null}
                    </a>
                    {view === 'grid' ? (
                      <div className="flex items-start gap-2 px-3 py-2">
                        <a href={file.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 cursor-pointer">
                          <span className="flex items-center gap-1.5 text-sm font-medium">
                            {file.editor_type === 'slides' ? <Presentation className="size-3.5 shrink-0 text-text-muted" aria-hidden /> : <FigmaLogo className="size-3.5 shrink-0" />}
                            <span className="truncate">{file.name}</span>
                          </span>
                          {file.folder_name ? (
                            <span className="mt-0.5 flex items-center gap-1.5 text-body-sm text-text-muted">
                              <Folder className="size-3.5 shrink-0" aria-hidden />
                              <span className="truncate">{file.folder_name}</span>
                            </span>
                          ) : null}
                        </a>
                        {canEdit ? (
                          <Button size="sm" variant="ghost" loading={removeFile.isPending && removeFile.variables === file.file_key} onClick={() => removeFile.mutate(file.file_key)}>
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    ) : canEdit ? (
                      <Button size="sm" variant="ghost" loading={removeFile.isPending && removeFile.variables === file.file_key} onClick={() => removeFile.mutate(file.file_key)}>
                        Remove
                      </Button>
                    ) : null}
                  </article>
                ))}
              </div>
              <Pagination meta={page.meta} onPage={page.setPage} />
            </>
          )}
        </div>
      )}
    </Page>
  )
}

function FigmaMark() {
  return (
    <span className="mb-3 flex h-12 items-center justify-center">
      <FigmaLogo className="h-10 w-auto" />
    </span>
  )
}

function FigmaPanel({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-surface px-6 py-14 text-center">{children}</div>
}
