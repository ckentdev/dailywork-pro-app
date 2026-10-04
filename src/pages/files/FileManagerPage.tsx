import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FolderPlus, Grid2X2, List, Lock, Search, Star, Trash2, Upload, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { FilePreview } from '@/components/files/FilePreview'
import type { FileBrowse, ManagedFile, ManagedFolder, StorageSummary } from '@/components/files/types'
import { CommentThread } from '@/components/comments/CommentThread'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Input, Textarea } from '@/components/ui/form'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { uploadManagedFile } from '@/lib/file-upload'
import { cn, formatBytes, formatDateTime } from '@/lib/utils'
import { useProject } from '@/pages/projects/ProjectLayout'

const NAV = [
  { id: '', label: 'Overview' },
  { id: 'my', label: 'My Files' },
  { id: 'recent', label: 'Recent' },
  { id: 'starred', label: 'Starred' },
  { id: 'shared', label: 'Shared With Me' },
  { id: 'shared-by-me', label: 'Shared By Me' },
  { id: 'projects', label: 'Project Files' },
  { id: 'clients', label: 'Client Files' },
  { id: 'teams', label: 'Team Files' },
  { id: 'documents', label: 'Documents' },
  { id: 'images', label: 'Images' },
  { id: 'code', label: 'Code / Archives' },
  { id: 'downloads', label: 'Downloads' },
  { id: 'trash', label: 'Trash' },
  { id: 'storage', label: 'Storage' },
  { id: 'activity', label: 'File Activity' },
] as const

const CLIENT_NAV = new Set(['', 'recent', 'starred', 'shared'])

export function FileManagerPage() {
  const location = useLocation()
  const rest = location.pathname.replace(/^\/files\/?/, '')
  const [kind, rawId] = rest.split('/')
  const section = kind === 'browse' || kind === 'item' ? '' : kind
  const folderId = kind === 'browse' ? Number(rawId) : undefined
  const fileId = kind === 'item' ? Number(rawId) : undefined

  return <FileWorkspace section={section} folderId={folderId} fileId={fileId} />
}

export function ProjectFiles() {
  const { project } = useProject()
  return <FileWorkspace projectId={project.id} embedded />
}

export function ClientFiles({ clientId }: { clientId: number }) {
  return <FileWorkspace clientId={clientId} embedded />
}

function FileWorkspace({
  section = '',
  folderId,
  fileId,
  projectId,
  clientId,
  embedded = false,
}: {
  section?: string
  folderId?: number
  fileId?: number
  projectId?: number
  clientId?: number
  embedded?: boolean
}) {
  const session = useSession()
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const external = session.is_external
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [openId, setOpenId] = useState<number | null>(fileId ?? null)
  const [uploading, setUploading] = useState(false)
  const [newFolder, setNewFolder] = useState(false)
  const [queue, setQueue] = useState<{ name: string; percent: number; error?: string; file: File; relativePath?: string }[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)
  const [params, setParams] = useSearchParams()

  useEffect(() => { setOpenId(fileId ?? null) }, [fileId])
  useEffect(() => {
    const input = folderInputRef.current
    if (!input) return
    input.setAttribute('webkitdirectory', '')
    input.setAttribute('directory', '')
  }, [])
  useEffect(() => {
    if (params.get('upload') === '1') inputRef.current?.click()
    if (params.get('folder') === '1') setNewFolder(true)
    if (params.get('upload') || params.get('folder')) setParams({}, { replace: true })
  }, [params, setParams])

  const query = useQuery({
    queryKey: ['files', section, folderId, projectId, clientId, search],
    queryFn: () => api.get<FileBrowse>('/files', {
      collection: section || undefined,
      folder_id: folderId,
      project_id: projectId,
      client_id: clientId,
      q: search || undefined,
    }),
    enabled: section !== 'storage' && section !== 'activity',
  })

  const storage = useQuery({
    queryKey: ['file-storage'],
    queryFn: () => api.get<{ data: { summary: StorageSummary; by_kind: Record<string, number>; by_project: Record<string, number>; settings: { max_bytes: number; trash_days: number; temporary_days: number; public_links: boolean; disk: string } | null; quotas: { id: number; subject_type: string; subject_id: number; bytes_limit: number }[] } }>('/files/storage').then((response) => response.data),
    enabled: section === 'storage' || section === '',
  })

  const activity = useQuery({
    queryKey: ['file-activity'],
    queryFn: () => api.get<{ data: { id: number; description: string; created_at: string | null; actor: { name: string } | null }[] }>('/files/activity').then((response) => response.data),
    enabled: section === 'activity',
  })

  const detail = useQuery({
    queryKey: ['file', openId],
    queryFn: () => api.get<{ data: ManagedFile }>(`/files/${openId}`).then((response) => response.data),
    enabled: openId !== null,
  })

  const preview = useQuery({
    queryKey: ['file-preview', openId],
    queryFn: async () => {
      const link = await api.get<{ url: string; kind: string; mime: string }>(`/files/${openId}/preview`)
      const file = detail.data
      const textLike = file && ['txt', 'md', 'csv', 'json', 'xml', 'sql', 'php', 'js', 'ts', 'css', 'scss', 'html', 'py', 'java', 'c', 'cpp', 'cs'].includes(file.extension ?? '')
      const text = textLike ? await api.get<string>(`/files/${openId}/content`) : null
      return { ...link, text: typeof text === 'string' ? text : null }
    },
    enabled: openId !== null && Boolean(detail.data),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['files'] })
    void queryClient.invalidateQueries({ queryKey: ['file-storage'] })
  }

  const savePrefs = useMutation({
    mutationFn: (body: Partial<FileBrowse['preferences']>) => api.put('/files/preferences', body),
    onSuccess: invalidate,
  })

  const runUpload = async (items: { file: File; relativePath?: string }[]) => {
    setUploading(true)
    setQueue(items.map((item) => ({ name: item.file.name, percent: 0, file: item.file, relativePath: item.relativePath })))
    for (const item of items) {
      try {
        const result = await uploadManagedFile(item.file, {
          folderId: query.data?.folder?.id ?? folderId,
          relativePath: item.relativePath,
          onProgress: (percent) => setQueue((current) => current.map((entry) => entry.name === item.file.name ? { ...entry, percent } : entry)),
        })
        if (result.duplicate) {
          const anyway = window.confirm(`Duplicate detected\n\n${item.file.name}\n\nUpload anyway?`)
          if (anyway) await uploadManagedFile(item.file, { folderId: query.data?.folder?.id ?? folderId, relativePath: item.relativePath, duplicate: 'upload_anyway' })
        }
      } catch (error) {
        if (error instanceof DOMException) {
          setQueue((current) => current.map((entry) => entry.name === item.file.name ? { ...entry, error: 'Cancelled' } : entry))
        } else {
          setQueue((current) => current.map((entry) => entry.name === item.file.name ? { ...entry, error: errorMessage(error) } : entry))
          toast.error(errorMessage(error))
        }
      }
    }
    setUploading(false)
    invalidate()
  }

  const nav = NAV.filter((item) => !external || CLIENT_NAV.has(item.id))
  const files = query.data?.data ?? []
  const folders = query.data?.folders ?? []
  const prefs = query.data?.preferences
  const view = prefs?.view ?? 'list'
  const summary = query.data?.storage ?? storage.data?.summary

  const body = (
    <div className={cn('grid gap-4', embedded ? '' : 'lg:grid-cols-[200px_1fr]')}>
      {!embedded && (
        <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {nav.map((item) => (
            <Link key={item.id || 'home'} to={item.id ? `/files/${item.id}` : '/files'} className={cn('shrink-0 rounded px-2 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800', section === item.id && !folderId && !fileId && 'bg-slate-100 font-medium dark:bg-slate-800')}>
              {item.label}
            </Link>
          ))}
        </nav>
      )}
      <div className="min-w-0 space-y-4">
        {section === '' && !folderId && !projectId && !clientId && summary && <StorageCard summary={summary} />}
        {section === '' && !folderId && !projectId && !clientId && <Dashboard files={files} />}
        {section === 'storage' && storage.data && <StorageAdmin data={storage.data} canManage={can('files.manage')} />}
        {section === 'activity' && (
          <Card>
            <CardHeader title="File activity" />
            <CardBody>
              {(activity.data ?? []).length === 0 ? <p className="text-sm text-slate-500">No file activity yet.</p> : (
                <ul className="space-y-2 text-sm">
                  {(activity.data ?? []).map((entry) => (
                    <li key={entry.id}><span className="text-slate-400">{entry.created_at ? formatDateTime(entry.created_at) : ''}</span> {entry.actor?.name} {entry.description}</li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        )}
        {section !== 'storage' && section !== 'activity' && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-48 flex-1">
                <Search className="absolute top-2 left-2 size-3.5 text-slate-400" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, tags, description…" className="pl-7" />
              </div>
              {can('files.upload') && (
                <>
                  <Button size="sm" variant="primary" onClick={() => inputRef.current?.click()}><Upload /> Upload</Button>
                  <Button size="sm" onClick={() => folderInputRef.current?.click()}>Folder</Button>
                  <Button size="sm" onClick={() => setNewFolder(true)}><FolderPlus /> New folder</Button>
                </>
              )}
              <Button size="icon" variant={view === 'list' ? 'secondary' : 'ghost'} aria-label="List view" onClick={() => savePrefs.mutate({ view: 'list' })}><List /></Button>
              <Button size="icon" variant={view === 'grid' ? 'secondary' : 'ghost'} aria-label="Grid view" onClick={() => savePrefs.mutate({ view: 'grid' })}><Grid2X2 /></Button>
              <select className="h-7 rounded border border-slate-200 bg-white px-2 text-sm dark:border-slate-800 dark:bg-slate-900" value={`${prefs?.sort ?? 'modified'}:${prefs?.direction ?? 'desc'}`} onChange={(event) => {
                const [sort, direction] = event.target.value.split(':')
                savePrefs.mutate({ sort, direction: direction as 'asc' | 'desc' })
              }}>
                <option value="name:asc">Name</option>
                <option value="modified:desc">Newest</option>
                <option value="modified:asc">Oldest</option>
                <option value="size:desc">Largest</option>
                <option value="type:asc">Type</option>
                <option value="owner:asc">Owner</option>
              </select>
            </div>
            <input ref={inputRef} type="file" multiple className="hidden" onChange={(event) => { const list = [...(event.target.files ?? [])]; if (list.length) void runUpload(list.map((file) => ({ file }))); event.target.value = '' }} />
            <input ref={folderInputRef} type="file" multiple className="hidden" onChange={(event) => {
              const list = [...(event.target.files ?? [])]
              if (list.length) void runUpload(list.map((file) => ({ file, relativePath: file.webkitRelativePath || file.name })))
              event.target.value = ''
            }} />
            {queue.length > 0 && (
              <Card>
                <CardBody className="space-y-2">
                  {queue.map((item) => (
                    <div key={item.name} className="text-sm">
                      <div className="flex justify-between"><span>{item.error ? item.error : 'Uploading…'} {item.name}</span><span>{item.percent}%</span></div>
                      <div className="mt-1 h-1.5 rounded bg-slate-100 dark:bg-slate-800"><div className="h-1.5 rounded bg-slate-900 dark:bg-slate-100" style={{ width: `${item.percent}%` }} /></div>
                    </div>
                  ))}
                  {uploading && <Button size="xs" onClick={() => setQueue([])}>Cancel</Button>}
                </CardBody>
              </Card>
            )}
            {(query.data?.breadcrumb.length ?? 0) > 0 && (
              <div className="flex flex-wrap gap-1 text-sm text-slate-500">
                {query.data?.breadcrumb.map((crumb) => (
                  <Link key={crumb.id} to={`/files/browse/${crumb.id}`} className="hover:underline">{crumb.name} /</Link>
                ))}
              </div>
            )}
            {selected.length > 0 && <BulkBar ids={selected} onDone={() => { setSelected([]); invalidate() }} />}
            {query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : files.length === 0 && folders.length === 0 ? (
              <EmptyState icon={Upload} title="No files here" hint="Upload a file or create a folder." />
            ) : view === 'grid' ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {folders.map((folder) => <FolderCard key={folder.id} folder={folder} />)}
                {files.map((file) => (
                  <button key={file.id} type="button" onClick={() => setOpenId(file.id)} className="rounded border border-slate-200 p-3 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900">
                    <p className="truncate text-sm font-medium">{file.name}</p>
                    <p className="text-xs text-slate-500">{formatBytes(file.size)} · {file.updated_at ? formatDateTime(file.updated_at) : ''}</p>
                  </button>
                ))}
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th className="w-8" />
                    <Th>Name</Th>
                    <Th className="hidden sm:table-cell">Type</Th>
                    <Th>Size</Th>
                    <Th className="hidden md:table-cell">Owner</Th>
                    <Th className="hidden lg:table-cell">Modified</Th>
                    <Th className="hidden lg:table-cell">Location</Th>
                    <Th className="hidden md:table-cell">Sharing</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {folders.map((folder) => (
                    <Tr key={`folder-${folder.id}`}>
                      <Td />
                      <Td><Link to={embedded ? `/files/browse/${folder.id}` : `/files/browse/${folder.id}`} className="font-medium hover:underline">{folder.name}</Link></Td>
                      <Td className="hidden sm:table-cell">Folder</Td>
                      <Td>—</Td>
                      <Td className="hidden md:table-cell" />
                      <Td className="hidden lg:table-cell" />
                      <Td className="hidden lg:table-cell" />
                      <Td className="hidden md:table-cell" />
                      <Td>
                        {!folder.is_system && (
                          <div className="flex justify-end gap-1">
                            <Button size="xs" variant="ghost" onClick={() => {
                              const name = window.prompt('Rename folder', folder.name)
                              if (!name || name === folder.name) return
                              void api.patch(`/folders/${folder.id}`, { name }).then(invalidate).catch((error) => toast.error(errorMessage(error)))
                            }}>Rename</Button>
                            <Button size="xs" variant="ghost" onClick={() => {
                              if (!window.confirm(`Move “${folder.name}” to the trash?`)) return
                              void api.delete(`/folders/${folder.id}`).then(invalidate).catch((error) => toast.error(errorMessage(error)))
                            }}>Delete</Button>
                          </div>
                        )}
                      </Td>
                    </Tr>
                  ))}
                  {files.map((file) => (
                    <Tr key={file.id}>
                      <Td><input type="checkbox" checked={selected.includes(file.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, file.id] : current.filter((id) => id !== file.id))} aria-label={`Select ${file.name}`} /></Td>
                      <Td><button type="button" className="text-left font-medium hover:underline" onClick={() => setOpenId(file.id)}>{file.starred ? '★ ' : ''}{file.locked ? '🔒 ' : ''}{file.name}</button></Td>
                      <Td className="hidden sm:table-cell">{(file.extension ?? '').toUpperCase()}</Td>
                      <Td>{formatBytes(file.size)}</Td>
                      <Td className="hidden md:table-cell">{file.owner?.name}</Td>
                      <Td className="hidden lg:table-cell">{file.updated_at ? formatDateTime(file.updated_at) : ''}</Td>
                      <Td className="hidden lg:table-cell">{file.location}</Td>
                      <Td className="hidden md:table-cell">{file.sharing_count || file.visibility}</Td>
                      <Td><FileActions file={file} onChanged={invalidate} /></Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </>
        )}
      </div>
      {openId !== null && detail.data && (
        <FileDrawer file={detail.data} preview={preview.data} onClose={() => { setOpenId(null); if (fileId) navigate('/files') }} onChanged={() => { invalidate(); void detail.refetch() }} />
      )}
      {newFolder && <NewFolderDialog parentId={query.data?.folder?.id} onClose={() => setNewFolder(false)} onCreated={invalidate} />}
    </div>
  )

  if (embedded) return body

  return (
    <Page>
      <PageHeader title="File Manager" meta="Documents and assets for clients, projects, and the rest of the portal." />
      {body}
    </Page>
  )
}

function StorageCard({ summary }: { summary: StorageSummary }) {
  return (
    <Card>
      <CardHeader title="Storage" />
      <CardBody>
        <p className="text-sm">{formatBytes(summary.used)} used</p>
        <p className="text-xs text-slate-500">of {formatBytes(summary.total)} · {formatBytes(summary.available)} available</p>
        <div className="mt-2 h-2 rounded bg-slate-100 dark:bg-slate-800"><div className="h-2 rounded bg-slate-900 dark:bg-slate-100" style={{ width: `${Math.min(100, summary.percent)}%` }} /></div>
        {summary.warning && <p className="mt-2 text-xs text-amber-600">{summary.warning}% of storage is used.</p>}
      </CardBody>
    </Card>
  )
}

function Dashboard({ files }: { files: ManagedFile[] }) {
  const links = [
    ['/files/my', 'My Files'],
    ['/files/projects', 'Project Files'],
    ['/files/clients', 'Client Documents'],
    ['/files/recent', 'Recent Uploads'],
    ['/files/starred', 'Starred Files'],
    ['/files/trash', 'Trash'],
  ]
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader title="Recent files" />
        <CardBody>
          {files.slice(0, 6).map((file) => <Link key={file.id} to={`/files/item/${file.id}`} className="block truncate py-1 text-sm hover:underline">{file.name}</Link>)}
          {files.length === 0 && <p className="text-sm text-slate-500">Nothing recent yet.</p>}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Quick access" />
        <CardBody className="grid grid-cols-2 gap-2">
          {links.map(([to, label]) => <Link key={to} to={to} className="rounded border border-slate-200 px-2 py-2 text-sm hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900">{label}</Link>)}
        </CardBody>
      </Card>
    </div>
  )
}

function FolderCard({ folder }: { folder: ManagedFolder }) {
  return <Link to={`/files/browse/${folder.id}`} className="rounded border border-slate-200 p-3 text-sm font-medium hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900">{folder.name}</Link>
}

function BulkBar({ ids, onDone }: { ids: number[]; onDone: () => void }) {
  const act = async (action: string) => {
    try {
      await api.post('/files/bulk', { action, ids, tags: action === 'tag' ? [window.prompt('Tag') || ''] : undefined, folder_id: action === 'move' ? Number(window.prompt('Folder id') || 0) : undefined })
      toast.success(`${ids.length} files updated`)
      onDone()
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
      <span>{ids.length} files selected</span>
      <Button size="xs" onClick={() => void act('download')}><Download /> Download</Button>
      <Button size="xs" onClick={() => void act('move')}>Move</Button>
      <Button size="xs" onClick={() => void act('tag')}>Tag</Button>
      <Button size="xs" onClick={() => void act('archive')}>Archive</Button>
      <Button size="xs" variant="danger" onClick={() => void act('delete')}><Trash2 /> Delete</Button>
    </div>
  )
}

function FileActions({ file, onChanged }: { file: ManagedFile; onChanged: () => void }) {
  const star = async () => {
    await api.post(`/files/${file.id}/star`)
    onChanged()
  }
  const download = async () => {
    const link = await api.get<{ url: string }>(`/files/${file.id}/download`)
    window.open(link.url, '_blank', 'noopener')
  }
  return (
    <div className="flex gap-1">
      <button type="button" aria-label="Star" onClick={() => void star()}><Star className="size-3.5" /></button>
      <button type="button" aria-label="Download" onClick={() => void download()}><Download className="size-3.5" /></button>
    </div>
  )
}

function FileDrawer({ file, preview, onClose, onChanged }: { file: ManagedFile; preview?: { url: string; text: string | null }; onClose: () => void; onChanged: () => void }) {
  const [note, setNote] = useState('')
  const [description, setDescription] = useState(file.description ?? '')
  const [shareUser, setShareUser] = useState('')
  const [permission, setPermission] = useState('view')
  const queryClient = useQueryClient()
  const activity = useQuery({
    queryKey: ['file-activity', file.id],
    queryFn: () => api.get<{ data: { id: number; description: string; created_at: string | null }[] }>(`/files/${file.id}/activity`).then((response) => response.data),
  })

  const rename = async () => {
    const name = window.prompt('Rename', file.name)
    if (!name || name === file.name) return
    await api.patch(`/files/${file.id}`, { name })
    onChanged()
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/20">
      <div className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{file.name}</h2>
            <p className="text-xs text-slate-500">{file.kind} · {formatBytes(file.size)} · {file.status}{file.source === 'ai' ? ' · Created by AI agent' : ''}</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
        </div>
        {file.locked && <p className="mb-3 rounded border border-slate-200 px-2 py-1 text-sm dark:border-slate-800"><Lock className="mr-1 inline size-3.5" /> Locked. {file.locked.note}</p>}
        <FilePreview name={file.name} extension={file.extension} kind={file.kind} size={file.size} text={preview?.text ?? null} mediaUrl={preview?.url ?? null} />
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <dt className="text-slate-500">Owner</dt><dd>{file.owner?.name}{file.owner?.type === 'ai_agent' ? ` · AI Agent — ${file.owner.name}` : ''}</dd>
          <dt className="text-slate-500">Project</dt><dd>{file.project?.name ?? '—'}</dd>
          <dt className="text-slate-500">Client</dt><dd>{file.client?.name ?? '—'}</dd>
          <dt className="text-slate-500">Location</dt><dd>{file.location ?? '—'}</dd>
          <dt className="text-slate-500">Version</dt><dd>v{file.current_version?.version ?? 1}</dd>
          <dt className="text-slate-500">Approved by</dt><dd>{file.approved_by?.name ?? '—'}</dd>
        </dl>
        <Textarea className="mt-3" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
        <div className="mt-2 flex flex-wrap gap-2">
          {file.abilities.edit && <Button size="sm" onClick={() => void api.patch(`/files/${file.id}`, { description }).then(onChanged)}>Save description</Button>}
          {file.abilities.manage && <Button size="sm" onClick={() => void rename()}>Rename</Button>}
          {file.abilities.edit && <Button size="sm" onClick={() => void api.post(`/files/${file.id}/lock`, { note: 'Updating this file.' }).then(onChanged)}>Lock</Button>}
          {file.abilities.manage && file.locked && <Button size="sm" onClick={() => void api.delete(`/files/${file.id}/lock`).then(onChanged)}>Unlock</Button>}
          {file.locked && <Button size="sm" onClick={() => void api.post(`/files/${file.id}/access-request`).then(() => toast.success('Access requested'))}>Request access</Button>}
          {file.abilities.edit && <Button size="sm" onClick={() => void api.post(`/files/${file.id}/approval`, { action: 'approve', note }).then(onChanged)}>Approve</Button>}
          {file.abilities.edit && <Button size="sm" onClick={() => void api.post(`/files/${file.id}/approval`, { action: 'request_changes', note }).then(onChanged)}>Request changes</Button>}
          <Button size="sm" onClick={() => void api.post(`/files/${file.id}/duplicate`).then(onChanged)}>Duplicate</Button>
          <Button size="sm" onClick={() => void api.post(`/files/${file.id}/analyze`, { agent: 'sage' }).then(() => { toast.success('Analysis requested'); void queryClient.invalidateQueries({ queryKey: ['file', file.id] }) })}>Analyze</Button>
        </div>
        <h3 className="mt-4 text-xs font-semibold tracking-wide text-slate-500 uppercase">Versions</h3>
        <ul className="mt-1 space-y-1 text-sm">
          {(file.versions ?? []).map((version) => (
            <li key={version.id} className="flex items-center justify-between gap-2">
              <span>v{version.version} {version.change_note} {version.version === file.current_version?.version ? 'Current' : ''}</span>
              {file.abilities.edit && version.version !== file.current_version?.version && <Button size="xs" onClick={() => void api.post(`/files/${file.id}/versions/${version.id}/restore`).then(onChanged)}>Restore</Button>}
            </li>
          ))}
        </ul>
        <h3 className="mt-4 text-xs font-semibold tracking-wide text-slate-500 uppercase">Shared with</h3>
        <ul className="text-sm">{(file.shares ?? []).map((share) => <li key={share.id}>{share.grantee?.name ?? share.grantee_type} · {share.permission}</li>)}</ul>
        {file.abilities.manage && (
          <div className="mt-2 flex gap-2">
            <Input value={shareUser} onChange={(event) => setShareUser(event.target.value)} placeholder="User id" />
            <select value={permission} onChange={(event) => setPermission(event.target.value)} className="h-8 rounded border border-slate-200 px-2 text-sm dark:border-slate-800 dark:bg-slate-900">
              <option value="view">View</option>
              <option value="comment">Comment</option>
              <option value="edit">Edit</option>
              <option value="manage">Manage</option>
            </select>
            <Button size="sm" onClick={() => void api.post(`/files/${file.id}/shares`, { grantee_type: 'user', grantee_id: Number(shareUser), permission }).then(onChanged)}>Share</Button>
          </div>
        )}
        <h3 className="mt-4 text-xs font-semibold tracking-wide text-slate-500 uppercase">Activity</h3>
        <ul className="text-sm">{(activity.data ?? []).map((entry) => <li key={entry.id}>{entry.description}</li>)}</ul>
        <div className="mt-4"><CommentThread type="files" id={file.id} projectId={file.project?.id} /></div>
        <input className="mt-3" placeholder="Approval note" value={note} onChange={(event) => setNote(event.target.value)} />
      </div>
    </div>
  )
}

function NewFolderDialog({ parentId, onClose, onCreated }: { parentId?: number; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('')
  return (
    <Dialog open title="New folder" onOpenChange={(open) => { if (!open) onClose() }} footer={<Button size="sm" variant="primary" onClick={() => void api.post('/folders', { name, parent_id: parentId }).then(() => { onCreated(); onClose() }).catch((error) => toast.error(errorMessage(error)))}>Create</Button>}>
      <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Folder name" />
    </Dialog>
  )
}

function StorageAdmin({ data, canManage }: { data: { summary: StorageSummary; by_kind: Record<string, number>; settings: { max_bytes: number; trash_days: number; public_links: boolean; disk: string } | null; quotas: { subject_type: string; subject_id: number; bytes_limit: number }[] }; canManage: boolean }) {
  const [disk, setDisk] = useState(data.settings?.disk ?? 'local')
  const [trashDays, setTrashDays] = useState(String(data.settings?.trash_days ?? 30))
  const save = async () => {
    await api.put('/files/settings', { disk, trash_days: Number(trashDays), public_links: data.settings?.public_links ?? true })
    toast.success('Storage settings saved')
  }
  const kinds = useMemo(() => Object.entries(data.by_kind), [data.by_kind])
  return (
    <Card>
      <CardHeader title="Storage usage" />
      <CardBody className="space-y-3">
        <StorageCard summary={data.summary} />
        {kinds.map(([kind, bytes]) => <p key={kind} className="text-sm capitalize">{kind} {formatBytes(bytes)}</p>)}
        {data.quotas.map((quota) => <p key={`${quota.subject_type}-${quota.subject_id}`} className="text-sm">{quota.subject_type} #{quota.subject_id} · {formatBytes(quota.bytes_limit)}</p>)}
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <select value={disk} onChange={(event) => setDisk(event.target.value)} className="h-8 rounded border border-slate-200 px-2 text-sm dark:border-slate-800 dark:bg-slate-900">
              <option value="local">Local storage</option>
              <option value="s3">S3-compatible</option>
            </select>
            <Input value={trashDays} onChange={(event) => setTrashDays(event.target.value)} className="w-24" />
            <Button size="sm" onClick={() => void save()}>Save</Button>
          </div>
        )}
        <p className="text-xs text-slate-500">AI agents only see files explicitly shared with them. Trash is kept for the retention window, then removed after a warning.</p>
      </CardBody>
    </Card>
  )
}
