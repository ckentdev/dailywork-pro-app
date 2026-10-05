import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ExternalLink, Folder, FolderOpen, Palette, Plus, Presentation, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { goToCanva, openCanvaWindow } from '@/components/presentations/CanvaButton'
import { studioLayoutClass, type StudioView } from '@/components/studio/view'
import { useAuth } from '@/auth/AuthProvider'
import { api, ApiError, errorMessage } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { ErrorState, Spinner } from '@/components/ui/feedback'
import { Pagination, useClientPage } from '@/components/ui/page'

export interface CanvaPage {
  page: number
  width: number | null
  height: number | null
  url: string
}

export interface CanvaDesign {
  id: string
  title: string
  thumbnail_url: string | null
  page_count: number | null
}

interface CanvaFolder {
  id: string
  name: string
  thumbnail_url: string | null
}

interface CanvaLibraryResponse {
  folder: { id: string; name: string }
  folders: CanvaFolder[]
  designs: CanvaDesign[]
  folders_available: boolean
}

const MIN_ZOOM = 0.5
const MAX_ZOOM = 3

export function CanvaPreview({ presentationId, designId, onAttached }: { presentationId: number; designId: string | null | undefined; onAttached: (designId: string) => void }) {
  const pages = useQuery({
    queryKey: ['canva-pages', presentationId, designId],
    queryFn: () => api.get<{ title: string; pages: CanvaPage[] }>(`/presentations/${presentationId}/canva`),
    enabled: Boolean(designId),
    refetchOnWindowFocus: true,
  })
  const rendered = useQuery({
    queryKey: ['canva-render', presentationId, designId],
    queryFn: () => api.get<{ urls: string[] }>(`/presentations/${presentationId}/canva/render`),
    enabled: Boolean(designId),
    staleTime: 30 * 60 * 1000,
    retry: false,
  })
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [presentZoom, setPresentZoom] = useState(1)
  const [presenting, setPresenting] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const slides = pages.data?.pages ?? []
  const safeIndex = slides.length === 0 ? 0 : Math.min(index, slides.length - 1)
  const current = slides[safeIndex]
  const title = pages.data?.title ?? 'Canva'

  function step(delta: number) {
    setIndex((value) => {
      const next = Math.min(slides.length - 1, Math.max(0, (slides.length === 0 ? 0 : Math.min(value, slides.length - 1)) + delta))
      return next
    })
  }

  function changeZoom(delta: number) {
    setZoom((value) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((value + delta) * 100) / 100)))
  }

  function changePresentZoom(delta: number) {
    setPresentZoom((value) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((value + delta) * 100) / 100)))
  }

  const actions = useRef({ step, changePresentZoom })
  actions.current = { step, changePresentZoom }

  useEffect(() => {
    if (!presenting) return
    const stage = stageRef.current
    let fullscreen = false
    stage?.requestFullscreen?.().then(() => {
      fullscreen = true
    }).catch(() => {})
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setPresenting(false)
      if (event.key === 'ArrowRight' || event.key === ' ') {
        event.preventDefault()
        actions.current.step(1)
      }
      if (event.key === 'ArrowLeft') actions.current.step(-1)
      if (event.key === '+' || event.key === '=') actions.current.changePresentZoom(0.25)
      if (event.key === '-' || event.key === '_') actions.current.changePresentZoom(-0.25)
    }
    function onFullscreen() {
      if (fullscreen && !document.fullscreenElement) setPresenting(false)
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFullscreen)
      if (document.fullscreenElement === stage) void document.exitFullscreen()
    }
  }, [presenting])

  if (!designId) {
    return <CanvaLibrary onOpen={onAttached} presentationId={presentationId} />
  }

  const controlProps = {
    index: safeIndex,
    total: slides.length,
    zoom,
    onPrev: () => step(-1),
    onNext: () => step(1),
    onZoomIn: () => changeZoom(0.25),
    onZoomOut: () => changeZoom(-0.25),
    onPresent: () => {
      setPresentZoom(1)
      setPresenting(true)
    },
    onClose: () => setPresenting(false),
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-canvas">
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
        {pages.isLoading ? <p className="text-sm text-text-muted">Loading the Canva design...</p> : null}
        {pages.isError ? <p className="max-w-md text-center text-sm text-text-muted">{errorMessage(pages.error)} If Canva mentions a missing permission, add design:content:read in the developer portal and connect again.</p> : null}
        {current ? <SlideImage page={current} title={title} zoom={zoom} src={rendered.data?.urls[safeIndex]} /> : null}
        {current && rendered.isFetching && !rendered.data?.urls[safeIndex] ? <SharpeningNotice /> : null}
        {pages.data && slides.length === 0 ? <p className="text-sm text-text-muted">This Canva design has no pages to show yet.</p> : null}
      </div>
      {current ? <SlideControls {...controlProps} presenting={false} /> : null}
      {slides.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto border-t border-border bg-surface p-3">
          {slides.map((page, pageIndex) => (
            <button key={page.page} type="button" aria-label={`Slide ${pageIndex + 1}`} aria-current={pageIndex === safeIndex ? 'true' : undefined} onClick={() => setIndex(pageIndex)} className={pageIndex === safeIndex ? 'ring-2 ring-text' : ''}>
              <img src={page.url} alt="" className="h-16 w-28 rounded object-cover" />
            </button>
          ))}
        </div>
      ) : null}
      {presenting && current ? createPortal(
        <div ref={stageRef} className="fixed inset-0 z-[80] flex flex-col bg-[#090909]">
          <div className="relative min-h-0 flex-1">
            <PresentSlide page={current} title={title} zoom={presentZoom} src={rendered.data?.urls[safeIndex]} />
            {rendered.isFetching && !rendered.data?.urls[safeIndex] ? <SharpeningNotice present /> : null}
          </div>
          <SlideControls {...controlProps} zoom={presentZoom} onZoomIn={() => changePresentZoom(0.25)} onZoomOut={() => changePresentZoom(-0.25)} presenting />
        </div>,
        document.body,
      ) : null}
    </div>
  )
}

function SharpeningNotice({ present = false }: { present?: boolean }) {
  return (
    <p role="status" className={present ? 'absolute top-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#090909] shadow-lg' : 'absolute top-5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-text px-4 py-2 text-sm font-semibold text-surface shadow-lg'}>
      <Spinner className="size-4 text-current" />
      Loading a sharper slide...
    </p>
  )
}

function SlideImage({ page, title, zoom, src }: { page: CanvaPage; title: string; zoom: number; src?: string }) {
  const fitted = zoom === 1
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
  }, [src])
  return (
    <img
      src={!failed && src ? src : page.url}
      alt={`${title}, slide ${page.page}`}
      onError={() => setFailed(true)}
      className={fitted ? 'max-h-full max-w-full rounded-md bg-white shadow' : 'h-auto max-w-none rounded-md bg-white shadow'}
      style={fitted ? undefined : { width: `${zoom * 100}%` }}
    />
  )
}

interface PresentLayer {
  key: string
  src: string
  page: number
  fading: boolean
}

function PresentSlide({ page, title, zoom, src }: { page: CanvaPage; title: string; zoom: number; src?: string }) {
  const frame = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState(page.width && page.height ? page.width / page.height : 16 / 9)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const [failed, setFailed] = useState(false)
  const [layers, setLayers] = useState<PresentLayer[]>([])
  const shownSrc = !failed && src ? src : page.url
  const layerKey = layers.map((layer) => layer.key).join('|')

  useEffect(() => {
    setFailed(false)
  }, [page.page])

  useEffect(() => {
    const imageSrc = shownSrc
    const pageNumber = page.page
    let cancelled = false
    const image = new Image()
    image.onload = () => {
      if (cancelled) return
      if (image.naturalWidth > 0 && image.naturalHeight > 0) setRatio(image.naturalWidth / image.naturalHeight)
      setLayers((current) => {
        const top = current[current.length - 1]
        if (top?.src === imageSrc) return current
        const next = { key: `${pageNumber}:${imageSrc}`, src: imageSrc, page: pageNumber, fading: true }
        return [...current, next].slice(-2)
      })
    }
    image.onerror = () => {
      if (!cancelled && src && !failed) setFailed(true)
    }
    image.src = imageSrc
    return () => {
      cancelled = true
    }
  }, [failed, page.page, shownSrc, src])

  useEffect(() => {
    if (layers.length < 2) return
    const timer = window.setTimeout(() => {
      setLayers((current) => {
        const latest = current[current.length - 1]
        return latest ? [{ ...latest, fading: false }] : current
      })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [layerKey, layers.length])

  useEffect(() => {
    const element = frame.current
    if (!element) return
    const measure = () => {
      const width = element.clientWidth
      const height = element.clientHeight
      if (width <= 0 || height <= 0 || ratio <= 0) return
      let nextWidth = width
      let nextHeight = nextWidth / ratio
      if (nextHeight > height) {
        nextHeight = height
        nextWidth = nextHeight * ratio
      }
      setSize({ width: nextWidth * zoom, height: nextHeight * zoom })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ratio, zoom])

  return (
    <div ref={frame} className="absolute inset-0 overflow-auto bg-[#090909]">
      {layers.map((layer, index) => (
        <PresentLayerImage key={layer.key} layer={layer} title={title} size={size} labeled={index === layers.length - 1} />
      ))}
    </div>
  )
}

function PresentLayerImage({ layer, title, size, labeled }: { layer: PresentLayer; title: string; size: { width: number; height: number } | null; labeled: boolean }) {
  const [visible, setVisible] = useState(!layer.fading)

  useEffect(() => {
    if (!layer.fading || visible) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true)
      return
    }
    const frame = window.requestAnimationFrame(() => setVisible(true))
    return () => window.cancelAnimationFrame(frame)
  }, [layer.fading, visible])

  return (
    <img
      src={layer.src}
      alt={labeled ? `${title}, slide ${layer.page}` : ''}
      className="absolute top-1/2 left-1/2 max-h-full max-w-full -translate-x-1/2 -translate-y-1/2"
      style={{
        ...(size ? { width: size.width, height: size.height } : {}),
        opacity: visible ? 1 : 0,
        transition: layer.fading ? 'opacity 450ms ease-out' : undefined,
      }}
    />
  )
}

function SlideControls({
  index,
  total,
  zoom,
  presenting,
  onPrev,
  onNext,
  onZoomIn,
  onZoomOut,
  onPresent,
  onClose,
}: {
  index: number
  total: number
  zoom: number
  presenting: boolean
  onPrev: () => void
  onNext: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onPresent: () => void
  onClose: () => void
}) {
  return (
    <div className={presenting ? 'flex flex-wrap items-center justify-center gap-2 bg-[#090909] px-3 py-3 text-white' : 'flex flex-wrap items-center justify-center gap-2 border-t border-border bg-surface px-3 py-2'}>
      <Button size="icon" variant={presenting ? 'secondary' : 'ghost'} aria-label="Previous slide" disabled={index <= 0} onClick={onPrev}>
        <ChevronLeft />
      </Button>
      <span className="min-w-14 text-center text-xs tabular-nums">{index + 1} / {total}</span>
      <Button size="icon" variant={presenting ? 'secondary' : 'ghost'} aria-label="Next slide" disabled={index >= total - 1} onClick={onNext}>
        <ChevronRight />
      </Button>
      <Button size="icon" variant={presenting ? 'secondary' : 'ghost'} aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={onZoomOut}>
        <ZoomOut />
      </Button>
      <span className="min-w-12 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
      <Button size="icon" variant={presenting ? 'secondary' : 'ghost'} aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={onZoomIn}>
        <ZoomIn />
      </Button>
      {presenting ? (
        <Button size="sm" variant="secondary" onClick={onClose}>
          <X />
          Exit
        </Button>
      ) : (
        <Button size="sm" variant="primary" onClick={onPresent}>
          Present
        </Button>
      )}
    </div>
  )
}

export function CanvaLibrary({ presentationId, onOpen, connect, onRegisterCreate, layout = 'grid' }: { presentationId?: number; onOpen?: (designId: string) => void; connect?: CanvaConnect; onRegisterCreate?: (action: { run: () => void; pending: boolean } | null) => void; layout?: StudioView }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const canCreate = can('presentations.edit') && connect?.connected !== false && connect?.configured !== false
  const [folderPath, setFolderPath] = useState<{ id: string; name: string }[]>([{ id: 'root', name: 'Projects' }])
  const currentFolder = folderPath[folderPath.length - 1] ?? { id: 'root', name: 'Projects' }
  const designs = useQuery({
    queryKey: ['canva-designs', currentFolder.id],
    queryFn: () => api.get<CanvaLibraryResponse>(`/canva/designs?folder=${encodeURIComponent(currentFolder.id)}`),
    enabled: connect?.connected !== false,
  })
  const [pending, setPending] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const folders = designs.data?.folders ?? []
  const items = [
    ...folders.map((folder) => ({ kind: 'folder' as const, id: folder.id, folder })),
    ...(designs.data?.designs ?? []).map((design) => ({ kind: 'design' as const, id: design.id, design })),
  ]
  const page = useClientPage(items, 12)
  const createRef = useRef<() => void>(() => {})
  const showCreate = canCreate && !onRegisterCreate

  async function createSlides() {
    const tab = openCanvaWindow()
    setCreating(true)
    try {
      const created = await api.post<{ design_id: string; url: string; in_folder: boolean }>('/canva/designs', {
        folder: currentFolder.id === 'root' ? undefined : currentFolder.id,
        presentation_id: presentationId,
      })
      goToCanva(tab, created.url)
      if (presentationId && onOpen) onOpen(created.design_id)
      await queryClient.invalidateQueries({ queryKey: ['canva-designs'] })
      if (!created.in_folder && currentFolder.id !== 'root') {
        toast.message('Opened in Canva. It is saved in Projects until this folder can store new slides.')
      }
    } catch (error) {
      tab?.close()
      toast.error(errorMessage(error))
    } finally {
      setCreating(false)
    }
  }

  createRef.current = () => { void createSlides() }

  useEffect(() => {
    if (!onRegisterCreate) return
    onRegisterCreate(canCreate ? { run: () => createRef.current(), pending: creating } : null)
  }, [canCreate, creating, onRegisterCreate])

  useEffect(() => () => onRegisterCreate?.(null), [onRegisterCreate])

  async function choose(design: CanvaDesign) {
    setPending(design.id)
    try {
      if (presentationId && onOpen) {
        await api.post(`/presentations/${presentationId}/canva/attach`, { design_id: design.id })
        onOpen(design.id)
        await queryClient.invalidateQueries({ queryKey: ['canva-pages', presentationId] })
        return
      }
      const opened = await api.post<{ presentation_id: number }>('/canva/open', { design_id: design.id })
      navigate(`/presentations/canva/${opened.presentation_id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setPending(null)
    }
  }

  if (connect && connect.configured === false) {
    return (
      <CanvaPanel>
        <CanvaMark />
        <p className="text-headline-md text-text">Canva is not set up</p>
        <p className="mt-1 max-w-sm text-body-sm text-text-muted">Add the Canva app credentials on the server, then connect an account from this page.</p>
      </CanvaPanel>
    )
  }
  if (connect?.connected === false || (designs.isError && designs.error instanceof ApiError && designs.error.status === 409)) {
    return <CanvaConnectEmpty connect={connect} />
  }
  if (connect?.connected === undefined && designs.isLoading) return <CanvaLoading />
  if (designs.isLoading) return <CanvaLoading />
  if (designs.isError) return <ErrorState error={designs.error} onRetry={() => void designs.refetch()} />
  if (!items.length) {
    return (
      <div>
        <FolderBreadcrumbs path={folderPath} onOpen={(index) => { setFolderPath((path) => path.slice(0, index + 1)); page.setPage(1) }} />
      <CanvaPanel>
        <CanvaMark />
        <p className="text-headline-md text-text">{currentFolder.id === 'root' ? 'No designs yet' : 'This folder is empty'}</p>
        <p className="mt-1 max-w-sm text-body-sm text-text-muted">
          {designs.data?.folders_available === false
            ? 'Reconnect Canva to show folders. In the Canva developer portal, add the folder:read permission, then disconnect and connect again.'
            : currentFolder.id === 'root'
              ? 'Start new slides here. They open in Canva, then show up in this list.'
              : `${currentFolder.name} has no presentations yet.`}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {showCreate ? (
            <Button variant="primary" loading={creating} onClick={() => void createSlides()}>
              <Plus />
              New slides
            </Button>
          ) : null}
          {currentFolder.id === 'root' ? (
            <Button variant="secondary" onClick={() => window.open('https://www.canva.com/', '_blank', 'noopener')}>
              Open Canva
              <ExternalLink />
            </Button>
          ) : null}
        </div>
      </CanvaPanel>
      </div>
    )
  }

  return (
    <div>
      {designs.data?.folders_available === false ? (
        <p className="mb-3 text-body-sm text-text-muted">Reconnect Canva to show folders. In the Canva developer portal, add the folder:read permission, then disconnect and connect again.</p>
      ) : null}
      <FolderBreadcrumbs path={folderPath} onOpen={(index) => { setFolderPath((path) => path.slice(0, index + 1)); page.setPage(1) }} />
      <div className={layout === 'list' ? studioLayoutClass(layout) : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-4'}>
        {page.rows.map((item) => item.kind === 'folder' ? (
          <button key={`folder-${item.id}`} type="button" onClick={() => { setFolderPath((path) => [...path, { id: item.folder.id, name: item.folder.name }]); page.setPage(1) }} className={layout === 'list' ? 'flex w-full cursor-pointer items-center gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-surface-hover' : 'cursor-pointer overflow-hidden rounded-lg border border-border bg-surface text-left shadow-sm transition-shadow hover:shadow-md'}>
            {layout === 'list' ? (
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary-subtle text-primary">
                <Folder className="size-4" aria-hidden />
              </span>
            ) : (
              <FolderCover folder={item.folder} />
            )}
            <span className={layout === 'list' ? 'min-w-0 truncate text-sm font-medium' : 'flex items-center gap-1.5 px-3 py-2 text-sm font-medium'}>
              {layout === 'grid' ? <Folder className="size-3.5 shrink-0 text-text-muted" aria-hidden /> : null}
              <span className="truncate">{item.folder.name}</span>
            </span>
          </button>
        ) : (
          <button key={`design-${item.id}`} type="button" disabled={pending === item.id} onClick={() => void choose(item.design)} className={layout === 'list' ? 'flex w-full cursor-pointer items-center gap-3 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-surface-hover disabled:cursor-progress' : 'cursor-pointer overflow-hidden rounded-lg border border-border bg-surface text-left shadow-sm transition-shadow hover:shadow-md disabled:cursor-progress'}>
            {item.design.thumbnail_url ? (
              <img src={item.design.thumbnail_url} alt="" className={layout === 'list' ? 'h-10 w-16 shrink-0 rounded-md object-cover' : 'aspect-video w-full object-cover'} />
            ) : (
              <div className={layout === 'list' ? 'h-10 w-16 shrink-0 rounded-md bg-surface-hover' : 'aspect-video bg-surface-hover'} />
            )}
            <span className={layout === 'list' ? 'flex min-w-0 items-center gap-1.5 text-sm font-medium' : 'flex items-center gap-1.5 px-3 py-2 text-sm font-medium'}>
              <Presentation className="size-3.5 shrink-0 text-text-muted" aria-hidden />
              <span className="truncate">{item.design.title}</span>
            </span>
          </button>
        ))}
      </div>
      <Pagination meta={page.meta} onPage={page.setPage} />
    </div>
  )
}

interface CanvaConnect {
  configured?: boolean
  connected?: boolean
  pending: boolean
  canEdit: boolean
  onConnect: () => void
}

function CanvaConnectEmpty({ connect }: { connect?: CanvaConnect }) {
  return (
    <CanvaPanel>
      <CanvaMark />
      <p className="text-headline-md text-text">Connect Canva</p>
      <p className="mt-1 max-w-sm text-body-sm text-text-muted">Dailywork lists your presentations and shows each page here. Editing stays in Canva.</p>
      {connect?.canEdit ? (
        <Button variant="primary" className="mt-5" loading={connect.pending} onClick={connect.onConnect}>
          Connect Canva
        </Button>
      ) : connect ? (
        <p className="mt-4 max-w-sm text-body-sm text-text-muted">Ask someone who can edit presentations to connect Canva.</p>
      ) : (
        <Button variant="primary" className="mt-5" asChild>
          <Link to="/presentations/canva">Connect Canva</Link>
        </Button>
      )}
    </CanvaPanel>
  )
}

function CanvaPanel({ children }: { children: ReactNode }) {
  return <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-surface px-6 py-14 text-center">{children}</div>
}

function FolderBreadcrumbs({ path, onOpen }: { path: { id: string; name: string }[]; onOpen: (index: number) => void }) {
  if (path.length <= 1) return null
  return (
    <nav aria-label="Folder" className="mb-3 flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-lg border border-border bg-surface px-1.5 py-1.5">
      {path.map((crumb, index) => {
        const current = index === path.length - 1
        const Icon = current ? FolderOpen : Folder
        return (
          <span key={`${crumb.id}-${index}`} className="flex min-w-0 items-center">
            {index > 0 ? <ChevronRight className="mx-0.5 size-3.5 shrink-0 text-text-muted" aria-hidden /> : null}
            <button
              type="button"
              aria-current={current ? 'page' : undefined}
              onClick={() => onOpen(index)}
              className={current
                ? 'inline-flex max-w-52 items-center gap-1.5 rounded-md bg-primary-subtle px-2 py-1 text-sm font-medium text-primary'
                : 'inline-flex max-w-44 items-center gap-1.5 rounded-md px-2 py-1 text-sm text-text-muted hover:bg-surface-hover hover:text-text'}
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

function FolderCover({ folder }: { folder: CanvaFolder }) {
  const [failed, setFailed] = useState(false)
  if (folder.thumbnail_url && !failed) {
    return (
      <span className="relative block aspect-video bg-primary-subtle">
        <img src={folder.thumbnail_url} alt="" className="aspect-video w-full object-cover" onError={() => setFailed(true)} />
        <span className="absolute top-2 left-2 flex size-7 items-center justify-center rounded-md bg-surface/90 text-primary shadow-sm">
          <Folder className="size-3.5" aria-hidden />
        </span>
      </span>
    )
  }
  return (
    <span className="relative block aspect-video overflow-hidden bg-primary-subtle">
      <svg viewBox="0 0 320 180" className="h-full w-full" aria-hidden>
        <rect x="88" y="28" width="144" height="96" rx="8" className="fill-white" />
        <rect x="104" y="46" width="72" height="7" rx="3.5" className="fill-primary/35" />
        <rect x="104" y="62" width="112" height="5" rx="2.5" className="fill-black/10" />
        <rect x="104" y="74" width="88" height="5" rx="2.5" className="fill-black/10" />
        <path d="M52 74h66l16 16h136a14 14 0 0 1 14 14v42a14 14 0 0 1-14 14H66a14 14 0 0 1-14-14V74z" className="fill-primary" />
        <path d="M52 108h232v38a14 14 0 0 1-14 14H66a14 14 0 0 1-14-14v-38z" className="fill-primary-hover" />
      </svg>
    </span>
  )
}

function CanvaMark() {
  return (
    <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
      <Palette className="size-6" aria-hidden />
    </div>
  )
}

function CanvaLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-body-sm text-text-muted">
      <Spinner />
      Loading designs
    </div>
  )
}
