import { Background, ReactFlow, ReactFlowProvider } from '@xyflow/react'
import { Markdown } from '@/components/markdown/Markdown'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ShapeNode } from '@/components/diagrams/ShapeNode'
import { api } from '@/lib/api'
import type { DiagramDocument, DiagramRecord } from '@/lib/diagram/types'
import type { Resource } from '@/lib/types'

const nodeTypes = { shape: ShapeNode }

export function DiagramEmbed({ id, version }: { id: number; version?: number }) {
  const diagram = useQuery({
    queryKey: ['diagram-embed', id],
    queryFn: () => api.get<Resource<DiagramRecord>>(`/diagrams/${id}`).then((r) => r.data),
  })
  const pinned = useQuery({
    queryKey: ['diagram-version', id, version],
    queryFn: () => api.get<Resource<{ document: DiagramDocument; revision: number }>>(`/diagrams/${id}/versions/${version}`).then((r) => r.data),
    enabled: Boolean(version),
  })

  const liveRevision = diagram.data?.revision
  const document = version ? pinned.data?.document : diagram.data?.document
  const page = document?.pages[0]
  const stale = Boolean(version && liveRevision && pinned.data && pinned.data.revision !== liveRevision)

  if (!page) return <p className="text-xs text-slate-500">Diagram unavailable.</p>

  return (
    <div className="my-3 overflow-hidden rounded border border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between border-b border-slate-200 px-2 py-1 text-xs dark:border-slate-800">
        <Link to={`/diagrams/drawio/${id}`} className="font-medium hover:underline">{diagram.data?.name ?? 'Diagram'}</Link>
        {stale && <span className="text-amber-700">A newer version is available. Update the embed to {`[[diagram:${id}]]`}.</span>}
      </div>
      <div className="h-64">
        <ReactFlowProvider>
          <ReactFlow
            nodes={page.nodes.map((node) => ({ id: node.id, type: 'shape', position: node.position, data: { model: node }, style: { width: node.width, height: node.height } }))}
            edges={page.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target }))}
            nodeTypes={nodeTypes}
            fitView
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            proOptions={{ hideAttribution: true }}
            panOnDrag
            zoomOnScroll={false}
          >
            <Background />
          </ReactFlow>
        </ReactFlowProvider>
      </div>
    </div>
  )
}

export function MarkdownBody({ source }: { source: string }) {
  const blocks = splitDiagramEmbeds(source)
  return (
    <div className="space-y-2">
      {blocks.map((block, index) =>
        block.kind === 'markdown' ? <Markdown key={index} source={block.text} /> : <DiagramEmbed key={`${block.id}-${index}`} id={block.id} version={block.version} />,
      )}
    </div>
  )
}

/** Splits wiki markdown on `[[diagram:12]]` and `[[diagram:12@3]]` lines. */
export function splitDiagramEmbeds(source: string): Array<{ kind: 'markdown'; text: string } | { kind: 'diagram'; id: number; version?: number }> {
  const blocks: Array<{ kind: 'markdown'; text: string } | { kind: 'diagram'; id: number; version?: number }> = []
  let buffer: string[] = []
  const flush = () => {
    if (buffer.length) blocks.push({ kind: 'markdown', text: buffer.join('\n') })
    buffer = []
  }
  for (const line of source.split('\n')) {
    const match = /^\[\[diagram:(\d+)(?:@(\d+))?\]\]$/.exec(line.trim())
    if (!match) {
      buffer.push(line)
      continue
    }
    flush()
    blocks.push({ kind: 'diagram', id: Number(match[1]), version: match[2] ? Number(match[2]) : undefined })
  }
  flush()
  return blocks
}
