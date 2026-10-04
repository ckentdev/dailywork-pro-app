export interface DiagramStyle {
  fill: string
  stroke: string
  strokeWidth: number
  dashed: boolean
  opacity: number
  radius: number
  shadow: boolean
  color: string
  fontSize: number
  fontWeight: number
  align: 'left' | 'center' | 'right'
  fontFamily: 'sans' | 'mono'
}

export interface DiagramColumn {
  name: string
  type: string
  pk: boolean
  fk: boolean
  nullable: boolean
}

export interface DiagramNodeData {
  label: string
  style: DiagramStyle
  columns: DiagramColumn[]
  tags: string[]
  points: { x: number; y: number }[]
  link: { type: string; id: number } | null
  image: string | null
}

export interface DiagramNode {
  id: string
  type: string
  position: { x: number; y: number }
  width: number
  height: number
  rotation: number
  zIndex: number
  parentId: string | null
  layerId: string
  locked: boolean
  data: DiagramNodeData
}

export interface DiagramEdge {
  id: string
  source: string
  target: string
  sourceHandle: string | null
  targetHandle: string | null
  routing: 'straight' | 'orthogonal' | 'curved' | 'elbow'
  label: string
  layerId: string
  data: {
    arrowStart: boolean
    arrowEnd: boolean
    dashed: boolean
    stroke: string
    strokeWidth: number
  }
}

export interface DiagramLayer {
  id: string
  name: string
  visible: boolean
  locked: boolean
}

export interface DiagramPage {
  id: string
  name: string
  layers: DiagramLayer[]
  nodes: DiagramNode[]
  edges: DiagramEdge[]
  viewport: { x: number; y: number; zoom: number }
}

export interface DiagramDocument {
  version: number
  pages: DiagramPage[]
}

export interface DiagramRecord {
  id: number
  name: string
  description: string | null
  type: string
  status: string
  visibility?: string
  is_official: boolean
  revision: number
  last_reviewed_at: string | null
  project?: { id: number; code: string; name: string } | null
  client?: { id: number; name: string } | null
  team?: { id: number; name: string } | null
  owner?: { id: number; name: string; type?: string } | null
  updated_by?: { id: number; name: string; type?: string } | null
  tags?: { id: number; name: string }[]
  starred?: boolean
  shares_count?: number
  document?: DiagramDocument
  findings?: { summary?: string; items?: string[] } | null
  health?: DiagramHealth
  links?: DiagramLinkRecord[]
  shares?: { id: number; access: string; grantee: { type: string; id: number; name: string } | null }[]
  share_links?: { id: number; token: string; has_password: boolean; expires_at: string | null; allow_download: boolean; revoked_at: string | null }[]
  versions?: { id: number; revision: number; label: string; note: string | null; author?: { name: string; type?: string } | null; created_at: string | null }[]
  created_at: string | null
  updated_at: string | null
  abilities: { edit: boolean; comment: boolean; share: boolean; delete: boolean; approve: boolean }
}

export interface DiagramLinkRecord {
  id: number
  type: string
  record_id: number
  node_id: string | null
  label: string | null
  href: string | null
}

export interface DiagramHealth {
  nodes: number
  connections: number
  layers: number
  pages: number
  status: string | null
  warnings: string[]
}

export interface DiagramTemplate {
  id: number
  name: string
  description: string | null
  category: string
  type: string
  is_system: boolean
}

export const DIAGRAM_TYPES = [
  { value: 'architecture', label: 'Architecture' },
  { value: 'database', label: 'Database' },
  { value: 'network', label: 'Network' },
  { value: 'workflow', label: 'Workflow' },
  { value: 'process', label: 'Process' },
  { value: 'ui_flow', label: 'UI Flow' },
  { value: 'user_journey', label: 'User Journey' },
  { value: 'erd', label: 'ERD' },
  { value: 'uml', label: 'UML' },
  { value: 'infrastructure', label: 'Infrastructure' },
  { value: 'deployment', label: 'Deployment' },
  { value: 'organization', label: 'Organization' },
  { value: 'mind_map', label: 'Mind Map' },
  { value: 'wireframe', label: 'Wireframe' },
  { value: 'whiteboard', label: 'Whiteboard' },
  { value: 'flowchart', label: 'Flowchart' },
  { value: 'timeline', label: 'Timeline' },
] as const

export const DIAGRAM_STATUSES = [
  { value: 'draft', label: 'Draft' },
  { value: 'in_review', label: 'In Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'published', label: 'Published' },
  { value: 'archived', label: 'Archived' },
] as const

export function defaultStyle(): DiagramStyle {
  return {
    fill: '#ffffff',
    stroke: '#3f3f46',
    strokeWidth: 1.5,
    dashed: false,
    opacity: 1,
    radius: 4,
    shadow: false,
    color: '#18181b',
    fontSize: 13,
    fontWeight: 500,
    align: 'center',
    fontFamily: 'sans',
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

export function createNode(type: string, position: { x: number; y: number }, label = ''): DiagramNode {
  const wide = type === 'table' || type === 'class' || type === 'screen' || type === 'frame'
  return {
    id: newId('n'),
    type,
    position,
    width: type === 'freehand' ? 160 : wide ? 220 : 168,
    height: type === 'table' || type === 'class' ? 120 : type === 'screen' ? 160 : 72,
    rotation: 0,
    zIndex: 1,
    parentId: null,
    layerId: type === 'sticky' || type === 'text' || type === 'freehand' ? 'notes' : 'diagram',
    locked: false,
    data: {
      label: label || defaultLabel(type),
      style: {
        ...defaultStyle(),
        fill: type === 'sticky' ? '#fef3c7' : type === 'frame' ? 'transparent' : '#ffffff',
        radius: type === 'ellipse' || type === 'circle' || type === 'start' ? 999 : 4,
      },
      columns: type === 'table' || type === 'class' ? [{ name: 'id', type: 'bigint', pk: true, fk: false, nullable: false }] : [],
      tags: [],
      points: [],
      link: null,
      image: null,
    },
  }
}

function defaultLabel(type: string): string {
  return type.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function createEdge(source: string, target: string): DiagramEdge {
  return {
    id: newId('e'),
    source,
    target,
    sourceHandle: null,
    targetHandle: null,
    routing: 'orthogonal',
    label: '',
    layerId: 'connections',
    data: { arrowStart: false, arrowEnd: true, dashed: false, stroke: '#52525b', strokeWidth: 1.5 },
  }
}

export function healthOf(document: DiagramDocument, status: string | null, reviewedAt: string | null): DiagramHealth {
  let nodes = 0
  let connections = 0
  let layers = 0
  const connected = new Set<string>()
  const warnings: string[] = []
  let external = 0

  for (const page of document.pages) {
    layers += page.layers.length
    for (const node of page.nodes) {
      nodes += 1
      if (node.type === 'external' && !node.data.link) external += 1
    }
    for (const edge of page.edges) {
      connections += 1
      connected.add(edge.source)
      connected.add(edge.target)
    }
  }

  const unconnected = document.pages.flatMap((page) => page.nodes).filter((node) => nodes > 1 && !connected.has(node.id)).length
  if (unconnected > 0) warnings.push(`${unconnected} unconnected component${unconnected === 1 ? '' : 's'}`)
  if (external > 0) warnings.push(`${external} external service${external === 1 ? '' : 's'} without a documented dependency`)
  if (reviewedAt && Date.now() - new Date(reviewedAt).getTime() > 90 * 24 * 60 * 60 * 1000) {
    warnings.push('Diagram has not been reviewed in 90 days')
  }

  return { nodes, connections, layers, pages: document.pages.length, status, warnings }
}
