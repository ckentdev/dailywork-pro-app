export interface ShapeDef {
  type: string
  label: string
}

export interface ShapeCategory {
  category: string
  shapes: ShapeDef[]
}

export const SHAPE_LIBRARY: ShapeCategory[] = [
  {
    category: 'General',
    shapes: ['rectangle', 'rounded', 'circle', 'ellipse', 'triangle', 'diamond', 'hexagon', 'parallelogram', 'cylinder', 'document', 'cloud'].map(shape),
  },
  {
    category: 'Flowchart',
    shapes: ['start', 'process', 'decision', 'input', 'database', 'document', 'manual', 'subprocess', 'delay', 'connector'].map(shape),
  },
  {
    category: 'Software Architecture',
    shapes: ['application', 'service', 'api', 'server', 'database', 'cache', 'queue', 'worker', 'microservice', 'authentication', 'storage', 'external', 'load_balancer', 'gateway'].map(shape),
  },
  {
    category: 'Cloud',
    shapes: ['compute', 'database', 'storage', 'network', 'cdn', 'load_balancer', 'container', 'kubernetes', 'cloud', 'monitoring'].map(shape),
  },
  {
    category: 'UML',
    shapes: ['class', 'interface', 'actor', 'use_case', 'component', 'package', 'sequence', 'state', 'activity', 'object', 'enumeration'].map(shape),
  },
  {
    category: 'Network',
    shapes: ['router', 'switch', 'firewall', 'server', 'client', 'internet', 'vpn', 'wifi', 'network', 'subnet', 'gateway'].map(shape),
  },
  {
    category: 'Database',
    shapes: ['table', 'field', 'relationship', 'cylinder'].map((type) => (type === 'field' ? { type, label: 'Field' } : shape(type))),
  },
  {
    category: 'UI / UX',
    shapes: ['screen', 'mobile', 'browser', 'button', 'input', 'modal', 'navigation', 'component'].map(shape),
  },
  {
    category: 'Organization',
    shapes: ['person', 'team', 'department', 'manager', 'organization'].map(shape),
  },
]

function shape(type: string): ShapeDef {
  const labels: Record<string, string> = {
    rounded: 'Rounded Rectangle',
    start: 'Start / End',
    input: 'Input / Output',
    manual: 'Manual Process',
    external: 'External Service',
    load_balancer: 'Load Balancer',
    use_case: 'Use Case',
    mobile: 'Mobile Screen',
  }
  return { type, label: labels[type] ?? type.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) }
}

export const CREATE_ACTIONS = [
  { type: 'blank', label: 'Blank Diagram' },
  { type: 'flowchart', label: 'Flowchart' },
  { type: 'architecture', label: 'Architecture Diagram' },
  { type: 'erd', label: 'ER Diagram' },
  { type: 'uml', label: 'UML Diagram' },
  { type: 'network', label: 'Network Diagram' },
  { type: 'process', label: 'Process Flow' },
  { type: 'ui_flow', label: 'User Flow' },
  { type: 'mind_map', label: 'Mind Map' },
  { type: 'wireframe', label: 'Wireframe' },
  { type: 'organization', label: 'Organization Chart' },
  { type: 'timeline', label: 'Timeline' },
  { type: 'infrastructure', label: 'Infrastructure Diagram' },
] as const
