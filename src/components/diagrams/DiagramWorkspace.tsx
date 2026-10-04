import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type NodeChange,
  type OnConnect,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { toPng, toSvg } from 'html-to-image'
import { Copy, Download, Eye, EyeOff, Lock, Plus, Search, Share2, Trash2, Unlock } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { AskAgent } from '@/components/ai/AskAgent'
import { CommentThread } from '@/components/comments/CommentThread'
import { ShapeNode, type ShapeFlowNode } from '@/components/diagrams/ShapeNode'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'
import { SHAPE_LIBRARY } from '@/lib/diagram/shapes'
import {
  createEdge,
  createNode,
  healthOf,
  newId,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type DiagramPage,
  type DiagramRecord,
} from '@/lib/diagram/types'
import type { Resource } from '@/lib/types'
import { cn } from '@/lib/utils'

const nodeTypes = { shape: ShapeNode }

export function DiagramWorkspace({ diagram, onChange }: { diagram: DiagramRecord; onChange: (next: DiagramRecord) => void }) {
  const document = diagram.document ?? { version: 1, pages: [] }
  const [pageId, setPageId] = useState(document.pages[0]?.id ?? '')
  const page = document.pages.find((item) => item.id === pageId) ?? document.pages[0]
  const [tool, setTool] = useState<'select' | 'pen' | 'sticky' | 'text' | 'frame' | 'connect'>('select')
  const [grid, setGrid] = useState(true)
  const [snap, setSnap] = useState(true)
  const [panel, setPanel] = useState<'properties' | 'layers' | 'pages' | 'health' | 'comments'>('properties')
  const [libraryQuery, setLibraryQuery] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [narrow, setNarrow] = useState(false)
  const [tablet, setTablet] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(true)
  const [shareOpen, setShareOpen] = useState(false)
  const [commandsOpen, setCommandsOpen] = useState(false)
  const history = useRef<DiagramDocument[]>([])
  const future = useRef<DiagramDocument[]>([])
  const clipboard = useRef<DiagramNode[]>([])
  const libraryRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onResize = () => {
      setNarrow(window.innerWidth < 768)
      setTablet(window.innerWidth >= 768 && window.innerWidth < 1024)
    }
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const commit = useCallback(
    (next: DiagramDocument, remember = true) => {
      if (remember && diagram.document) {
        history.current = [...history.current.slice(-40), diagram.document]
        future.current = []
      }
      onChange({ ...diagram, document: next })
    },
    [diagram, onChange],
  )

  const updatePage = useCallback(
    (recipe: (page: DiagramPage) => DiagramPage, remember = true) => {
      if (!page) return
      commit(
        { ...document, pages: document.pages.map((item) => (item.id === page.id ? recipe(item) : item)) },
        remember,
      )
    },
    [commit, document, page],
  )

  const nodes = useMemo(() => (page ? toFlowNodes(page) : []), [page])
  const edges = useMemo(() => (page ? toFlowEdges(page) : []), [page])

  const onNodesChange = useCallback(
    (changes: NodeChange<ShapeFlowNode>[]) => {
      if (!diagram.abilities.edit || !page) return
      const structural = changes.some((change) => change.type !== 'select' && change.type !== 'position')
      const next = applyNodeChanges(changes, nodes)
      setSelected(next.filter((node) => node.selected).map((node) => node.id))
      if (changes.every((change) => change.type === 'select')) return
      updatePage((current) => ({ ...current, nodes: fromFlowNodes(current, next) }), structural || changes.some((c) => c.type === 'position' && c.dragging === false))
    },
    [diagram.abilities.edit, nodes, page, updatePage],
  )

  const onConnect: OnConnect = useCallback(
    (connection: Connection) => {
      if (!diagram.abilities.edit || !connection.source || !connection.target) return
      const edge = createEdge(connection.source, connection.target)
      edge.sourceHandle = connection.sourceHandle
      edge.targetHandle = connection.targetHandle
      updatePage((current) => ({ ...current, edges: [...current.edges, edge] }))
    },
    [diagram.abilities.edit, updatePage],
  )

  const addShape = useCallback(
    (type: string) => {
      if (!diagram.abilities.edit) return
      const count = page?.nodes.length ?? 0
      const node = createNode(type, { x: 80 + (count % 5) * 24, y: 80 + (count % 5) * 24 })
      updatePage((current) => ({ ...current, nodes: [...current.nodes, node] }))
      setSelected([node.id])
    },
    [diagram.abilities.edit, page?.nodes.length, updatePage],
  )

  const selectedNodes = page?.nodes.filter((node) => selected.includes(node.id)) ?? []
  const selectedEdges = page?.edges.filter((edge) => selected.includes(edge.id)) ?? []
  const active = selectedNodes[0]

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && (event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))
      const meta = event.ctrlKey || event.metaKey
      if (meta && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void save()
        return
      }
      if (meta && event.key.toLowerCase() === 'k') return
      if (typing) return
      if (meta && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        const previous = history.current.pop()
        if (previous && diagram.document) {
          future.current.push(diagram.document)
          onChange({ ...diagram, document: previous })
        }
      } else if (meta && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        const next = future.current.pop()
        if (next && diagram.document) {
          history.current.push(diagram.document)
          onChange({ ...diagram, document: next })
        }
      } else if (meta && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        libraryRef.current?.focus()
      } else if (meta && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        setSelected(page?.nodes.map((node) => node.id) ?? [])
      } else if (meta && event.key.toLowerCase() === 'c') {
        clipboard.current = selectedNodes
      } else if (meta && event.key.toLowerCase() === 'v') {
        paste(24, 24)
      } else if (meta && event.key.toLowerCase() === 'd') {
        event.preventDefault()
        paste(32, 32)
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        removeSelected()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagram, page, selected])

  function paste(dx: number, dy: number) {
    if (!diagram.abilities.edit || clipboard.current.length === 0) return
    const copies = clipboard.current.map((node) => ({ ...node, id: newId('n'), position: { x: node.position.x + dx, y: node.position.y + dy }, data: structuredClone(node.data) }))
    updatePage((current) => ({ ...current, nodes: [...current.nodes, ...copies] }))
    setSelected(copies.map((node) => node.id))
  }

  function removeSelected() {
    if (!diagram.abilities.edit || !page) return
    const ids = new Set(selected)
    updatePage((current) => ({
      ...current,
      nodes: current.nodes.filter((node) => !ids.has(node.id) && !node.locked),
      edges: current.edges.filter((edge) => !ids.has(edge.id) && !ids.has(edge.source) && !ids.has(edge.target)),
    }))
    setSelected([])
  }

  async function save() {
    if (!diagram.abilities.edit || !diagram.document) return
    try {
      const saved = await api.put<Resource<DiagramRecord>>(`/diagrams/${diagram.id}/document`, {
        revision: diagram.revision,
        document: diagram.document,
      }).then((r) => r.data)
      onChange(saved)
      toast.success('Diagram saved')
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  async function exportAs(format: 'svg' | 'png' | 'json' | 'pdf') {
    if (format === 'json') {
      const payload = await api.post<Resource<{ document: DiagramDocument; name: string }>>(`/diagrams/${diagram.id}/export`).then((r) => r.data)
      download(`${diagram.name}.diagram.json`, JSON.stringify(payload, null, 2), 'application/json')
      return
    }
    const surface = window.document.querySelector('.react-flow') as HTMLElement | null
    if (!surface) return
    if (format === 'png') {
      const url = await toPng(surface, { cacheBust: true, backgroundColor: '#fafafa' })
      const link = window.document.createElement('a')
      link.href = url
      link.download = `${diagram.name}.png`
      link.click()
    } else {
      const svg = await toSvg(surface, { cacheBust: true })
      if (format === 'svg') {
        const link = window.document.createElement('a')
        link.href = svg
        link.download = `${diagram.name}.svg`
        link.click()
      } else {
        const popup = window.open('', '_blank')
        popup?.document.write(`<img src="${svg}" style="width:100%" /><script>window.print()<\/script>`)
      }
    }
  }

  function arrange(mode: 'left' | 'distribute' | 'front' | 'back' | 'group' | 'ungroup') {
    if (!diagram.abilities.edit || selectedNodes.length === 0) return
    updatePage((current) => {
      const ids = new Set(selectedNodes.map((node) => node.id))
      if (mode === 'group' && selectedNodes.length > 1) {
        const minX = Math.min(...selectedNodes.map((node) => node.position.x))
        const minY = Math.min(...selectedNodes.map((node) => node.position.y))
        const maxX = Math.max(...selectedNodes.map((node) => node.position.x + node.width))
        const maxY = Math.max(...selectedNodes.map((node) => node.position.y + node.height))
        const parent = createNode('frame', { x: minX - 16, y: minY - 16 })
        parent.width = maxX - minX + 32
        parent.height = maxY - minY + 32
        parent.data.label = ''
        return {
          ...current,
          nodes: [
            parent,
            ...current.nodes.map((node) =>
              ids.has(node.id)
                ? { ...node, parentId: parent.id, position: { x: node.position.x - parent.position.x, y: node.position.y - parent.position.y } }
                : node,
            ),
          ],
        }
      }
      if (mode === 'ungroup') {
        const parents = new Set(selectedNodes.filter((node) => current.nodes.some((child) => child.parentId === node.id)).map((node) => node.id))
        return {
          ...current,
          nodes: current.nodes
            .filter((node) => !parents.has(node.id))
            .map((node) => {
              if (!node.parentId || !parents.has(node.parentId)) return node
              const parent = current.nodes.find((item) => item.id === node.parentId)
              if (!parent) return { ...node, parentId: null }
              return { ...node, parentId: null, position: { x: parent.position.x + node.position.x, y: parent.position.y + node.position.y } }
            }),
        }
      }
      const ordered = [...selectedNodes].sort((a, b) => a.position.x - b.position.x)
      const left = ordered[0]?.position.x ?? 0
      const span = ordered.length > 1 ? (ordered[ordered.length - 1]!.position.x - left) / (ordered.length - 1) : 0
      const top = Math.max(...current.nodes.map((node) => node.zIndex)) + 1
      return {
        ...current,
        nodes: current.nodes.map((node) => {
          if (!ids.has(node.id)) return node
          if (mode === 'left') return { ...node, position: { ...node.position, x: left } }
          if (mode === 'distribute') {
            const index = ordered.findIndex((item) => item.id === node.id)
            return { ...node, position: { ...node.position, x: left + span * index } }
          }
          if (mode === 'front') return { ...node, zIndex: top }
          return { ...node, zIndex: 0 }
        }),
      }
    })
  }

  async function saveToFiles() {
    if (!diagram.project) {
      toast.error('Attach the diagram to a project first')
      return
    }
    const surface = window.document.querySelector('.react-flow') as HTMLElement | null
    if (!surface) return
    const url = await toPng(surface, { cacheBust: true, backgroundColor: '#fafafa' })
    const file = new File([await (await fetch(url)).blob()], `${diagram.name}.png`, { type: 'image/png' })
    const body = new FormData()
    body.append('format', 'png')
    body.append('file', file)
    try {
      const saved = await api.post<{ data: { href: string } }>(`/diagrams/${diagram.id}/save-to-files`, body)
      toast.success('Saved to files')
      window.location.assign(saved.data.href)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const filtered = SHAPE_LIBRARY.map((group) => ({
    ...group,
    shapes: group.shapes.filter((shape) => shape.label.toLowerCase().includes(libraryQuery.toLowerCase())),
  })).filter((group) => group.shapes.length > 0)

  if (!page) return null
  const health = healthOf(document, diagram.status, diagram.last_reviewed_at)

  return (
    <div className="relative flex h-[calc(100dvh-7.5rem)] min-h-0 flex-col bg-slate-50 md:h-[calc(100dvh-3rem)] dark:bg-slate-950">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 dark:border-slate-800 dark:bg-slate-900">
        <Link to={diagram.project ? `/projects/${diagram.project.id}/diagrams` : '/diagrams'} className="px-1 text-xs font-medium text-slate-500">Diagram Studio</Link>
        <input
          value={diagram.name}
          disabled={!diagram.abilities.edit}
          onChange={(event) => onChange({ ...diagram, name: event.target.value })}
          onBlur={() => void api.patch(`/diagrams/${diagram.id}`, { name: diagram.name }).catch((error) => toast.error(errorMessage(error)))}
          className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
        />
        {diagram.project && <span className="hidden text-xs text-slate-500 sm:inline">{diagram.project.name}</span>}
        {diagram.is_official && <span className="text-[11px] font-medium text-emerald-700">Official</span>}
        <Button size="sm" variant="ghost" onClick={() => setCommandsOpen(true)}>Commands</Button>
        <Button size="sm" disabled={!diagram.abilities.edit} onClick={() => void save()}>Save</Button>
        {diagram.abilities.share && <Button size="sm" variant="ghost" onClick={() => setShareOpen(true)}><Share2 /> Share</Button>}
        <Button size="sm" variant="ghost" onClick={() => void exportAs('png')}><Download /> Export</Button>
        {diagram.abilities.edit && diagram.project && <Button size="sm" variant="ghost" onClick={() => void saveToFiles()}>Save to files</Button>}
        {tablet && <Button size="sm" variant="ghost" onClick={() => setDrawer((open) => !open)}>Panels</Button>}
      </header>
      <div className="flex min-h-0 flex-1">
        {!narrow && libraryOpen && !tablet && (
          <aside className="hidden w-52 shrink-0 flex-col border-r border-slate-200 bg-white md:flex dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-2 dark:border-slate-800">
              <div className="flex items-center gap-1 rounded border border-slate-200 px-2 dark:border-slate-700">
                <Search className="size-3.5 text-slate-400" />
                <input ref={libraryRef} value={libraryQuery} onChange={(event) => setLibraryQuery(event.target.value)} placeholder="Search shapes" className="h-7 w-full bg-transparent text-xs outline-none" />
              </div>
            </div>
            <div className="scrollbar-thin flex-1 overflow-y-auto p-2">
              {filtered.map((group) => (
                <div key={group.category} className="mb-3">
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-slate-400">{group.category}</p>
                  <div className="grid grid-cols-2 gap-1">
                    {group.shapes.map((shape) => (
                      <button key={`${group.category}-${shape.type}`} type="button" disabled={!diagram.abilities.edit} onClick={() => addShape(shape.type)} className="rounded border border-slate-200 px-1.5 py-1 text-left text-[11px] hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:hover:bg-slate-800">
                        {shape.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}
        <div className="relative min-w-0 flex-1">
          <ReactFlowProvider>
            <Canvas
              nodes={nodes}
              edges={edges}
              tool={tool}
              grid={grid}
              snap={snap}
              editable={diagram.abilities.edit}
              onNodesChange={onNodesChange}
              onConnect={onConnect}
              onEdgeClick={(id) => setSelected([id])}
              onPaneClick={() => setSelected([])}
              onDraw={(points, bounds) => {
                const node = createNode('freehand', { x: bounds.x, y: bounds.y })
                node.width = Math.max(24, bounds.width)
                node.height = Math.max(24, bounds.height)
                node.data.points = points.map((point) => ({ x: ((point.x - bounds.x) / node.width) * 100, y: ((point.y - bounds.y) / node.height) * 100 }))
                node.data.label = ''
                updatePage((current) => ({ ...current, nodes: [...current.nodes, node] }))
              }}
              onDropShape={(type, position) => updatePage((current) => ({ ...current, nodes: [...current.nodes, createNode(type, position)] }))}
            />
          </ReactFlowProvider>
        </div>
        {(!narrow && !tablet) || drawer ? (
          <aside className={cn('flex w-64 shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900', tablet && 'absolute inset-y-11 right-0 z-20 shadow-lg')}>
            <div className="flex border-b border-slate-200 text-[11px] dark:border-slate-800">
              {(['properties', 'layers', 'pages', 'health', 'comments'] as const).map((item) => (
                <button key={item} type="button" onClick={() => setPanel(item)} className={cn('flex-1 py-2 capitalize', panel === item ? 'text-slate-900 dark:text-slate-100' : 'text-slate-400')}>{item === 'properties' ? 'Style' : item}</button>
              ))}
            </div>
            <div className="scrollbar-thin flex-1 overflow-y-auto p-3 text-sm">
              {panel === 'properties' && (
                <Properties
                  node={active}
                  edge={selectedEdges[0]}
                  disabled={!diagram.abilities.edit}
                  onNode={(next) => updatePage((current) => ({ ...current, nodes: current.nodes.map((node) => (node.id === next.id ? next : node)) }))}
                  onEdge={(next) => updatePage((current) => ({ ...current, edges: current.edges.map((edge) => (edge.id === next.id ? next : edge)) }))}
                />
              )}
              {panel === 'layers' && <Layers page={page} disabled={!diagram.abilities.edit} onChange={(layers) => updatePage((current) => ({ ...current, layers }))} />}
              {panel === 'pages' && (
                <Pages
                  document={document}
                  pageId={page.id}
                  disabled={!diagram.abilities.edit}
                  onSelect={setPageId}
                  onChange={(pages) => commit({ ...document, pages })}
                />
              )}
              {panel === 'health' && <Health health={health} updatedAt={diagram.updated_at} reviewedAt={diagram.last_reviewed_at} status={diagram.status} />}
              {panel === 'comments' && <CommentThread type="diagrams" id={diagram.id} projectId={diagram.project?.id} />}
            </div>
          </aside>
        ) : null}
      </div>
      <footer className="flex h-8 shrink-0 items-center gap-2 border-t border-slate-200 bg-white px-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        <button type="button" className="md:hidden" onClick={() => addShape('rectangle')}>Add shape</button>
        <button type="button" onClick={() => setLibraryOpen((open) => !open)} className="hidden md:inline">{libraryOpen ? 'Hide library' : 'Library'}</button>
        {diagram.type === 'whiteboard' && (
          <>
            {(['select', 'pen', 'sticky', 'text', 'frame'] as const).map((item) => (
              <button key={item} type="button" onClick={() => { setTool(item); if (item === 'sticky') addShape('sticky'); if (item === 'text') addShape('text'); if (item === 'frame') addShape('frame') }} className={cn('capitalize', tool === item && 'text-slate-900 dark:text-slate-100')}>{item}</button>
            ))}
          </>
        )}
        {diagram.type === 'mind_map' && <button type="button" disabled={!diagram.abilities.edit} onClick={() => addBranch()}>Add branch</button>}
        {selectedNodes.length > 1 && (
          <>
            <button type="button" onClick={() => arrange('left')}>Align</button>
            <button type="button" onClick={() => arrange('distribute')}>Distribute</button>
            <button type="button" onClick={() => arrange('group')}>Group</button>
          </>
        )}
        {selectedNodes.length > 0 && (
          <>
            <button type="button" onClick={() => arrange('ungroup')}>Ungroup</button>
            <button type="button" onClick={() => arrange('front')}>Front</button>
            <button type="button" onClick={() => arrange('back')}>Back</button>
          </>
        )}
        <span className="ml-auto">Zoom with the wheel · Space+drag pans</span>
        <button type="button" onClick={() => setGrid((value) => !value)}>Grid {grid ? 'on' : 'off'}</button>
        <button type="button" onClick={() => setSnap((value) => !value)}>Snap {snap ? 'on' : 'off'}</button>
        <span>{page.name}</span>
      </footer>
      {shareOpen && <ShareDialog diagram={diagram} onClose={() => setShareOpen(false)} onChange={onChange} />}
      {commandsOpen && (
        <CommandDialog
          onClose={() => setCommandsOpen(false)}
          onRun={(command) => {
            setCommandsOpen(false)
            if (command === 'export-pdf') void exportAs('pdf')
            if (command === 'export-svg') void exportAs('svg')
            if (command === 'export-png') void exportAs('png')
            if (command === 'page') updatePage((current) => current)
            if (command === 'add-page') commit({ ...document, pages: [...document.pages, blankPage(`Page ${document.pages.length + 1}`)] })
            if (command === 'add-layer') updatePage((current) => ({ ...current, layers: [...current.layers, { id: newId('layer'), name: 'Layer', visible: true, locked: false }] }))
            if (command === 'share') setShareOpen(true)
            if (command === 'versions' || command === 'health') setPanel(command === 'health' ? 'health' : 'pages')
          }}
        />
      )}
      <div className="pointer-events-none absolute right-3 top-14 hidden gap-1 lg:flex">
        {diagram.abilities.edit && diagram.project && (
          <div className="pointer-events-auto flex gap-1">
            <AskAgent kind="diagram_analyze" subjectType="diagram" subjectId={diagram.id} label="Analyze" />
            <AskAgent kind="diagram_generate" subjectType="diagram" subjectId={diagram.id} label="Generate" withPrompt />
          </div>
        )}
      </div>
    </div>
  )

  function addBranch() {
    const parent = active ?? page?.nodes[0]
    if (!page) return
    const child = createNode('process', { x: (parent?.position.x ?? 80) + 220, y: (parent?.position.y ?? 40) + page.nodes.length * 16 }, 'Branch')
    if (parent) child.parentId = null
    const edge = parent ? createEdge(parent.id, child.id) : null
    updatePage((current) => ({ ...current, nodes: layoutMind([...current.nodes, child]), edges: edge ? [...current.edges, edge] : current.edges }))
  }
}

function Canvas({
  nodes,
  edges,
  tool,
  grid,
  snap,
  editable,
  onNodesChange,
  onConnect,
  onEdgeClick,
  onPaneClick,
  onDraw,
  onDropShape,
}: {
  nodes: ShapeFlowNode[]
  edges: Edge[]
  tool: string
  grid: boolean
  snap: boolean
  editable: boolean
  onNodesChange: (changes: NodeChange<ShapeFlowNode>[]) => void
  onConnect: OnConnect
  onEdgeClick: (id: string) => void
  onPaneClick: () => void
  onDraw: (points: { x: number; y: number }[], bounds: { x: number; y: number; width: number; height: number }) => void
  onDropShape: (type: string, position: { x: number; y: number }) => void
}) {
  const flow = useReactFlow()
  const drawing = useRef<{ x: number; y: number }[] | null>(null)

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onConnect={onConnect}
      onEdgeClick={(_, edge) => onEdgeClick(edge.id)}
      onPaneClick={onPaneClick}
      fitView
      panOnDrag={tool !== 'pen'}
      panActivationKeyCode="Space"
      selectionOnDrag={tool === 'select'}
      snapToGrid={snap}
      snapGrid={[16, 16]}
      nodesDraggable={editable && tool !== 'pen'}
      nodesConnectable={editable}
      elementsSelectable
      proOptions={{ hideAttribution: true }}
      onPointerDown={(event) => {
        if (tool !== 'pen') return
        const point = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY })
        drawing.current = [point]
      }}
      onPointerMove={(event) => {
        if (!drawing.current) return
        drawing.current.push(flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }))
      }}
      onPointerUp={() => {
        const points = drawing.current
        drawing.current = null
        if (!points || points.length < 2) return
        const xs = points.map((point) => point.x)
        const ys = points.map((point) => point.y)
        const x = Math.min(...xs)
        const y = Math.min(...ys)
        onDraw(points, { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y })
      }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        const type = event.dataTransfer.getData('application/x-shape')
        if (!type) return
        onDropShape(type, flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }))
      }}
    >
      {grid && <Background gap={16} size={1} />}
      <Controls showInteractive={false} />
    </ReactFlow>
  )
}

function Properties({
  node,
  edge,
  disabled,
  onNode,
  onEdge,
}: {
  node?: DiagramNode
  edge?: DiagramEdge
  disabled: boolean
  onNode: (node: DiagramNode) => void
  onEdge: (edge: DiagramEdge) => void
}) {
  if (!node && !edge) return <p className="text-xs text-slate-500">Select a shape or connector.</p>
  if (edge) {
    return (
      <div className="space-y-2">
        <Field label="Label"><Input value={edge.label} disabled={disabled} onChange={(event) => onEdge({ ...edge, label: event.target.value })} /></Field>
        <Field label="Routing">
          <Select value={edge.routing} disabled={disabled} onChange={(event) => onEdge({ ...edge, routing: event.target.value as DiagramEdge['routing'] })}>
            <option value="straight">Straight</option>
            <option value="orthogonal">Orthogonal</option>
            <option value="elbow">Elbow</option>
            <option value="curved">Curved</option>
          </Select>
        </Field>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={edge.data.arrowStart} disabled={disabled} onChange={(event) => onEdge({ ...edge, data: { ...edge.data, arrowStart: event.target.checked } })} /> Start arrow</label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={edge.data.arrowEnd} disabled={disabled} onChange={(event) => onEdge({ ...edge, data: { ...edge.data, arrowEnd: event.target.checked } })} /> End arrow</label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={edge.data.dashed} disabled={disabled} onChange={(event) => onEdge({ ...edge, data: { ...edge.data, dashed: event.target.checked } })} /> Dashed</label>
        <p className="text-[11px] text-slate-400">Source {edge.source} · Target {edge.target}</p>
      </div>
    )
  }
  if (!node) return null
  const set = (patch: Partial<DiagramNode>) => onNode({ ...node, ...patch })
  return (
    <div className="space-y-2">
      <Field label="Text"><Textarea value={node.data.label} disabled={disabled} onChange={(event) => onNode({ ...node, data: { ...node.data, label: event.target.value } })} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="X"><Input type="number" value={Math.round(node.position.x)} disabled={disabled} onChange={(event) => set({ position: { ...node.position, x: Number(event.target.value) } })} /></Field>
        <Field label="Y"><Input type="number" value={Math.round(node.position.y)} disabled={disabled} onChange={(event) => set({ position: { ...node.position, y: Number(event.target.value) } })} /></Field>
        <Field label="Width"><Input type="number" value={Math.round(node.width)} disabled={disabled} onChange={(event) => set({ width: Number(event.target.value) })} /></Field>
        <Field label="Height"><Input type="number" value={Math.round(node.height)} disabled={disabled} onChange={(event) => set({ height: Number(event.target.value) })} /></Field>
        <Field label="Rotation"><Input type="number" value={node.rotation} disabled={disabled} onChange={(event) => set({ rotation: Number(event.target.value) })} /></Field>
        <Field label="Radius"><Input type="number" value={node.data.style.radius} disabled={disabled} onChange={(event) => onNode({ ...node, data: { ...node.data, style: { ...node.data.style, radius: Number(event.target.value) } } })} /></Field>
      </div>
      <Field label="Fill"><Input type="color" value={node.data.style.fill === 'transparent' ? '#ffffff' : node.data.style.fill} disabled={disabled} onChange={(event) => onNode({ ...node, data: { ...node.data, style: { ...node.data.style, fill: event.target.value } } })} /></Field>
      <Field label="Border"><Input type="color" value={node.data.style.stroke} disabled={disabled} onChange={(event) => onNode({ ...node, data: { ...node.data, style: { ...node.data.style, stroke: event.target.value } } })} /></Field>
      <Field label="Text color"><Input type="color" value={node.data.style.color} disabled={disabled} onChange={(event) => onNode({ ...node, data: { ...node.data, style: { ...node.data.style, color: event.target.value } } })} /></Field>
      <p className="text-[11px] text-slate-400">ID {node.id}</p>
      {(node.type === 'table' || node.type === 'class') && (
        <div>
          <p className="mb-1 text-xs text-slate-500">Columns</p>
          {node.data.columns.map((column, index) => (
            <div key={index} className="mb-1 grid grid-cols-[1fr_72px_auto] gap-1">
              <Input value={column.name} disabled={disabled} onChange={(event) => {
                const columns = node.data.columns.slice()
                columns[index] = { ...column, name: event.target.value }
                onNode({ ...node, data: { ...node.data, columns } })
              }} />
              <Input value={column.type} disabled={disabled} onChange={(event) => {
                const columns = node.data.columns.slice()
                columns[index] = { ...column, type: event.target.value }
                onNode({ ...node, data: { ...node.data, columns } })
              }} />
              <span className="text-[10px] text-slate-400">{column.pk ? 'PK' : column.fk ? 'FK' : ''}</span>
            </div>
          ))}
          <Button size="sm" disabled={disabled} onClick={() => onNode({ ...node, data: { ...node.data, columns: [...node.data.columns, { name: 'column', type: 'string', pk: false, fk: false, nullable: true }] } })}><Plus /> Column</Button>
        </div>
      )}
    </div>
  )
}

function Layers({ page, disabled, onChange }: { page: DiagramPage; disabled: boolean; onChange: (layers: DiagramPage['layers']) => void }) {
  return (
    <ul className="space-y-1">
      {page.layers.map((layer) => (
        <li key={layer.id} className="flex items-center gap-1">
          <button type="button" aria-label={layer.visible ? 'Hide layer' : 'Show layer'} onClick={() => onChange(page.layers.map((item) => item.id === layer.id ? { ...item, visible: !item.visible } : item))}>{layer.visible ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</button>
          <button type="button" aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'} onClick={() => onChange(page.layers.map((item) => item.id === layer.id ? { ...item, locked: !item.locked } : item))}>{layer.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}</button>
          <input value={layer.name} disabled={disabled} onChange={(event) => onChange(page.layers.map((item) => item.id === layer.id ? { ...item, name: event.target.value } : item))} className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
          <button type="button" disabled={disabled} aria-label="Move layer up" onClick={() => {
            const index = page.layers.findIndex((item) => item.id === layer.id)
            if (index <= 0) return
            const next = page.layers.slice()
            const [item] = next.splice(index, 1)
            if (item) next.splice(index - 1, 0, item)
            onChange(next)
          }}>↑</button>
          <button type="button" disabled={disabled} onClick={() => onChange(page.layers.filter((item) => item.id !== layer.id))} aria-label="Delete layer"><Trash2 className="size-3.5" /></button>
        </li>
      ))}
      <Button size="sm" disabled={disabled} onClick={() => onChange([...page.layers, { id: newId('layer'), name: 'Layer', visible: true, locked: false }])}><Plus /> Layer</Button>
    </ul>
  )
}

function Pages({ document, pageId, disabled, onSelect, onChange }: { document: DiagramDocument; pageId: string; disabled: boolean; onSelect: (id: string) => void; onChange: (pages: DiagramPage[]) => void }) {
  return (
    <ul className="space-y-1">
      {document.pages.map((item, index) => (
        <li key={item.id} className="flex items-center gap-1">
          <button type="button" onClick={() => onSelect(item.id)} className={cn('w-6 text-[11px] text-slate-400', item.id === pageId && 'text-slate-900 dark:text-slate-100')}>{String(index + 1).padStart(2, '0')}</button>
          <input value={item.name} disabled={disabled} onChange={(event) => onChange(document.pages.map((page) => page.id === item.id ? { ...page, name: event.target.value } : page))} className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
          <button type="button" disabled={disabled || index === 0} aria-label="Move page up" onClick={() => {
            const next = document.pages.slice()
            const [moved] = next.splice(index, 1)
            if (moved) next.splice(index - 1, 0, moved)
            onChange(next)
          }}>↑</button>
          <button type="button" disabled={disabled} aria-label="Duplicate page" onClick={() => onChange([...document.pages, { ...structuredClone(item), id: newId('page'), name: `${item.name} copy` }])}><Copy className="size-3.5" /></button>
          <button type="button" disabled={disabled || document.pages.length === 1} aria-label="Delete page" onClick={() => onChange(document.pages.filter((page) => page.id !== item.id))}><Trash2 className="size-3.5" /></button>
        </li>
      ))}
      <Button size="sm" disabled={disabled} onClick={() => onChange([...document.pages, blankPage(`Page ${document.pages.length + 1}`)])}><Plus /> Page</Button>
    </ul>
  )
}

function Health({ health, updatedAt, reviewedAt, status }: { health: ReturnType<typeof healthOf>; updatedAt: string | null; reviewedAt: string | null; status: string }) {
  return (
    <div className="space-y-2 text-xs">
      <p>Nodes {health.nodes}</p>
      <p>Connections {health.connections}</p>
      <p>Layers {health.layers}</p>
      <p>Pages {health.pages}</p>
      <p>Status {status.replace('_', ' ')}</p>
      <p>Updated {updatedAt ? new Date(updatedAt).toLocaleString() : '—'}</p>
      <p>Reviewed {reviewedAt ? new Date(reviewedAt).toLocaleDateString() : '—'}</p>
      {health.warnings.map((warning) => <p key={warning} className="text-amber-700">! {warning}</p>)}
    </div>
  )
}

function ShareDialog({ diagram, onClose, onChange }: { diagram: DiagramRecord; onClose: () => void; onChange: (next: DiagramRecord) => void }) {
  const [userId, setUserId] = useState('')
  const [access, setAccess] = useState('view')
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Share diagram" footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-3 text-sm">
        <div className="flex gap-2">
          <Input value={userId} onChange={(event) => setUserId(event.target.value)} placeholder="User id" />
          <Select value={access} onChange={(event) => setAccess(event.target.value)}>
            <option value="view">View</option>
            <option value="comment">Comment</option>
            <option value="edit">Edit</option>
            <option value="manage">Manage</option>
          </Select>
          <Button size="sm" onClick={() => void api.post(`/diagrams/${diagram.id}/shares`, { grantee_type: 'user', grantee_id: Number(userId), access }).then(() => api.get<Resource<DiagramRecord>>(`/diagrams/${diagram.id}`).then((r) => onChange(r.data))).catch((error) => toast.error(errorMessage(error)))}>Add</Button>
        </div>
        <ul className="space-y-1 text-xs">
          {(diagram.shares ?? []).map((share) => <li key={share.id}>{share.grantee?.name ?? 'Member'} · {share.access}</li>)}
        </ul>
        <Button size="sm" onClick={() => void api.post<Resource<{ url: string }>>(`/diagrams/${diagram.id}/share-links`, { allow_download: false }).then((response) => { toast.success(`Link ${response.data.url}`); return api.get<Resource<DiagramRecord>>(`/diagrams/${diagram.id}`).then((r) => onChange(r.data)) }).catch((error) => toast.error(errorMessage(error)))}>Create view link</Button>
        <ul className="space-y-1 text-xs">
          {(diagram.share_links ?? []).filter((link) => !link.revoked_at).map((link) => <li key={link.id}>/share/d/{link.token}</li>)}
        </ul>
      </div>
    </Dialog>
  )
}

function CommandDialog({ onClose, onRun }: { onClose: () => void; onRun: (command: string) => void }) {
  const commands = [
    ['add-page', 'Add page'],
    ['add-layer', 'Add layer'],
    ['share', 'Share diagram'],
    ['versions', 'View pages'],
    ['health', 'Diagram health'],
    ['export-pdf', 'Export as PDF'],
    ['export-svg', 'Export as SVG'],
    ['export-png', 'Export as PNG'],
  ] as const
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Commands">
      <ul className="space-y-1">
        {commands.map(([id, label]) => (
          <li key={id}><button type="button" className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => onRun(id)}>{label}</button></li>
        ))}
      </ul>
    </Dialog>
  )
}

function blankPage(name: string): DiagramPage {
  return {
    id: newId('page'),
    name,
    layers: [
      { id: 'background', name: 'Background', visible: true, locked: false },
      { id: 'diagram', name: 'Diagram', visible: true, locked: false },
      { id: 'connections', name: 'Connections', visible: true, locked: false },
      { id: 'notes', name: 'Notes', visible: true, locked: false },
    ],
    nodes: [],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  }
}

function layoutMind(nodes: DiagramNode[]): DiagramNode[] {
  return nodes.map((node, index) => ({ ...node, position: { x: 80 + (index % 4) * 200, y: 40 + Math.floor(index / 4) * 110 } }))
}

function toFlowNodes(page: DiagramPage): ShapeFlowNode[] {
  const hidden = new Set(page.layers.filter((layer) => !layer.visible).map((layer) => layer.id))
  const locked = new Set(page.layers.filter((layer) => layer.locked).map((layer) => layer.id))
  return page.nodes.filter((node) => !hidden.has(node.layerId)).map((node) => ({
    id: node.id,
    type: 'shape',
    position: node.position,
    width: node.width,
    height: node.height,
    parentId: node.parentId ?? undefined,
    zIndex: node.zIndex,
    draggable: !node.locked && !locked.has(node.layerId),
    data: { model: node },
    style: { width: node.width, height: node.height },
  }))
}

function fromFlowNodes(page: DiagramPage, nodes: ShapeFlowNode[]): DiagramNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  return page.nodes.map((node) => {
    const flow = byId.get(node.id)
    if (!flow) return node
    const width = flow.measured?.width ?? flow.width ?? node.width
    const height = flow.measured?.height ?? flow.height ?? node.height
    return { ...flow.data.model, position: flow.position, width, height, parentId: flow.parentId ?? null, zIndex: flow.zIndex ?? node.zIndex }
  })
}

function toFlowEdges(page: DiagramPage): Edge[] {
  const hidden = new Set(page.layers.filter((layer) => !layer.visible).map((layer) => layer.id))
  return page.edges.filter((edge) => !hidden.has(edge.layerId)).map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    label: edge.label || undefined,
    type: edge.routing === 'straight' ? 'straight' : edge.routing === 'curved' ? 'smoothstep' : 'step',
    markerEnd: edge.data.arrowEnd ? { type: MarkerType.ArrowClosed, color: edge.data.stroke } : undefined,
    markerStart: edge.data.arrowStart ? { type: MarkerType.ArrowClosed, color: edge.data.stroke } : undefined,
    style: { stroke: edge.data.stroke, strokeWidth: edge.data.strokeWidth, strokeDasharray: edge.data.dashed ? '6 4' : undefined },
  }))
}

function download(name: string, body: string, type: string) {
  const blob = new Blob([body], { type })
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
