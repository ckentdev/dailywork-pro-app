import { Background, ReactFlow, ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ShapeNode } from '@/components/diagrams/ShapeNode'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'
import { usePageMeta } from '@/lib/page-meta'
import type { DiagramDocument } from '@/lib/diagram/types'

const nodeTypes = { shape: ShapeNode }

export function SharedDiagramPage() {
  usePageMeta({
    title: 'Shared diagram — Dailywork',
    description: 'A diagram shared from a Dailywork workspace.',
    path: '/share',
    index: false,
  })
  const { token = '' } = useParams()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<{ name: string; document: DiagramDocument; allow_download: boolean } | null>(null)

  async function open(event?: { preventDefault: () => void }) {
    event?.preventDefault()
    try {
      const response = await api.post<{ data: { name: string; document: DiagramDocument; allow_download: boolean } }>(`/shared/diagrams/${token}`, { password: password || undefined })
      setData(response.data)
      setError(null)
    } catch (reason) {
      setError(errorMessage(reason))
    }
  }

  if (!data) {
    return (
      <form onSubmit={(event) => void open(event)} className="mx-auto mt-24 w-full max-w-sm space-y-3 px-4">
        <h1 className="text-lg font-medium">Shared diagram</h1>
        <Field label="Password"><Input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Leave blank if the link has none" /></Field>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button variant="primary" type="submit">Open</Button>
      </form>
    )
  }

  const page = data.document.pages[0]
  return (
    <div className="flex h-dvh flex-col">
      <header className="flex h-11 items-center justify-between border-b border-slate-200 px-3 text-sm dark:border-slate-800">
        <span>{data.name}</span>
        {!data.allow_download && <span className="text-xs text-slate-500">Download disabled</span>}
      </header>
      <div className="min-h-0 flex-1">
        <ReactFlowProvider>
          <ReactFlow
            nodes={(page?.nodes ?? []).map((node) => ({ id: node.id, type: 'shape', position: node.position, data: { model: node }, style: { width: node.width, height: node.height } }))}
            edges={(page?.edges ?? []).map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, label: edge.label }))}
            nodeTypes={nodeTypes}
            fitView
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background />
          </ReactFlow>
        </ReactFlowProvider>
      </div>
    </div>
  )
}
