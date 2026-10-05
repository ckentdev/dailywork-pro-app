import type { CSSProperties } from 'react'

export type SizePreset = '16:9' | '4:3' | 'a4-landscape' | 'a4-portrait' | 'custom'
export type ElementType =
  | 'text' | 'shape' | 'image' | 'chart' | 'table' | 'code' | 'terminal' | 'api' | 'database'
  | 'browser' | 'phone' | 'laptop' | 'diagram' | 'kpi' | 'progress' | 'timeline' | 'comparison' | 'icon' | 'component'

export interface TextStyle {
  fontFamily: string
  fontSize: number
  fontWeight: number
  italic: boolean
  underline: boolean
  strike: boolean
  color: string
  highlight: string | null
  align: 'left' | 'center' | 'right' | 'justify'
  lineHeight: number
  letterSpacing: number
  paragraphSpacing: number
  transform: 'none' | 'uppercase' | 'lowercase' | 'capitalize'
}

export interface Fill {
  type: 'solid' | 'linear' | 'radial' | 'transparent'
  color: string
  color2: string
  angle: number
  opacity: number
}

export interface SlideElement {
  id: string
  type: ElementType
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  zIndex: number
  locked: boolean
  hidden: boolean
  groupId: string | null
  componentId: string | null
  detached: boolean
  audience: 'client' | 'internal'
  content: string
  style: TextStyle
  animation: { type: 'none' | 'fade' | 'slide' | 'appear' | 'scale' | 'dissolve'; duration: number; delay: number; direction: 'up' | 'down' | 'left' | 'right' }
  shape?: string
  fill?: Fill
  stroke?: { color: string; width: number; style: 'solid' | 'dashed' | 'dotted' }
  radius?: number
  shadow?: boolean
  src?: string
  assetId?: number | null
  frame?: string
  flipX?: boolean
  flipY?: boolean
  crop?: { mode: string; x: number; y: number; width: number; height: number }
  chart?: { kind: string; labels: string[]; series: { name: string; values: number[] }[] }
  table?: { rows: string[][]; header: boolean; align: 'left' | 'center' | 'right' }
  diagramId?: number | null
  diagramRevision?: number | null
  list?: 'bullet' | 'number' | null
}

export interface SlideBackground {
  type: 'solid' | 'gradient' | 'image' | 'pattern' | 'transparent'
  color: string
  color2: string
  angle: number
  src: string | null
}

export interface Slide {
  id: string
  name: string
  hidden: boolean
  locked: boolean
  notes: string
  background: SlideBackground
  transition: { type: 'none' | 'fade' | 'slide' | 'push' | 'wipe'; applyToAll: boolean }
  elements: SlideElement[]
}

export interface PresentationTheme {
  name: string
  colors: { primary: string; secondary: string; accent: string; background: string; text: string; muted: string }
  fonts: { heading: string; body: string }
  styles: Record<string, Partial<TextStyle>>
  footer: string
  contact: string
  logoUrl: string | null
}

export interface PresentationDocument {
  version: number
  size: { preset: SizePreset; width: number; height: number }
  theme: PresentationTheme
  transition: { type: Slide['transition']['type']; applyToAll: boolean }
  slides: Slide[]
}

export interface PresentationRecord {
  id: number
  name: string
  description: string | null
  type: string
  status: string
  visibility?: string
  size: SizePreset
  require_approval?: boolean
  revision: number
  canva_design_id?: string | null
  project: { id: number; code: string; name: string } | null
  client: { id: number; name: string } | null
  team: { id: number; name: string } | null
  owner: { id: number; name: string } | null
  updated_by: { id: number; name: string } | null
  document?: PresentationDocument
  starred?: boolean
  abilities: { edit: boolean; comment: boolean; share: boolean; delete: boolean; approve: boolean }
  created_at: string
  updated_at: string
  versions?: { id: number; revision: number; label: string; note: string | null; created_at: string | null }[]
  shares?: { id: number; access: string; grantee: { type: string; id: number; name: string } | null }[]
  share_links?: { id: number; token: string; url: string; has_password: boolean; expires_at: string | null; allow_download: boolean; revoked_at: string | null }[]
  links?: { id: number; type: string; record_id: number; label: string | null; href: string | null }[]
}

export interface PresentationTemplate {
  id: number
  name: string
  description: string | null
  category: string
  type: string
  kind: string
  is_system: boolean
  document: PresentationDocument | null
}

export const SIZES: Record<SizePreset, { label: string; width: number; height: number }> = {
  '16:9': { label: '16:9 Widescreen', width: 1920, height: 1080 },
  '4:3': { label: '4:3 Standard', width: 1440, height: 1080 },
  'a4-landscape': { label: 'A4 Landscape', width: 1754, height: 1240 },
  'a4-portrait': { label: 'A4 Portrait', width: 1240, height: 1754 },
  custom: { label: 'Custom', width: 1920, height: 1080 },
}

export const STATUSES = ['draft', 'in_review', 'approved', 'client_ready', 'presented', 'archived'] as const

export const CREATE_CARDS = [
  ['blank', 'Blank Presentation'],
  ['client_proposal', 'Client Proposal'],
  ['project_update', 'Project Update'],
  ['project_overview', 'Project Overview'],
  ['software_demo', 'Software Demo'],
  ['technical', 'Technical Presentation'],
  ['kickoff', 'Project Kickoff'],
  ['completion', 'Project Completion'],
  ['training', 'Training Presentation'],
  ['business', 'Business Presentation'],
] as const

export const CATEGORIES = [
  ['business', 'Business'],
  ['client', 'Client'],
  ['project_management', 'Project Management'],
  ['software', 'Software Development'],
  ['technical', 'Technical'],
  ['proposal', 'Proposal'],
  ['sales', 'Sales'],
  ['training', 'Training'],
  ['portfolio', 'Portfolio'],
  ['reports', 'Reports'],
  ['education', 'Education'],
] as const

export const SHAPES = ['rectangle', 'rounded', 'circle', 'ellipse', 'triangle', 'diamond', 'hexagon', 'star', 'arrow', 'line', 'divider', 'bubble', 'callout'] as const

export const FONTS = ['Inter', 'Georgia', 'ui-monospace', 'Arial', 'Times New Roman']

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

export function textStyle(partial: Partial<TextStyle> = {}): TextStyle {
  return {
    fontFamily: 'Inter',
    fontSize: 20,
    fontWeight: 400,
    italic: false,
    underline: false,
    strike: false,
    color: '#0f172a',
    highlight: null,
    align: 'left',
    lineHeight: 1.3,
    letterSpacing: 0,
    paragraphSpacing: 0,
    transform: 'none',
    ...partial,
  }
}

export function element(type: ElementType, partial: Partial<SlideElement> = {}): SlideElement {
  const base: SlideElement = {
    id: uid('el'),
    type,
    name: partial.name ?? type,
    x: 120,
    y: 120,
    width: type === 'text' ? 640 : 360,
    height: type === 'text' ? 80 : 220,
    rotation: 0,
    opacity: 1,
    zIndex: 1,
    locked: false,
    hidden: false,
    groupId: null,
    componentId: null,
    detached: false,
    audience: 'client',
    content: '',
    style: textStyle(),
    animation: { type: 'none', duration: 400, delay: 0, direction: 'up' },
  }
  return { ...base, ...partial, style: textStyle({ ...base.style, ...partial.style }) }
}

export const LIBRARY: { group: string; items: { type: ElementType; label: string; patch?: Partial<SlideElement> }[] }[] = [
  {
    group: 'Text',
    items: [
      { type: 'text', label: 'Heading', patch: { name: 'Heading', content: 'Heading', height: 80, style: textStyle({ fontSize: 48, fontWeight: 700 }) } },
      { type: 'text', label: 'Subheading', patch: { name: 'Subheading', content: 'Subheading', style: textStyle({ fontSize: 28, fontWeight: 600 }) } },
      { type: 'text', label: 'Paragraph', patch: { name: 'Paragraph', content: 'Write the point in plain language.', height: 120 } },
      { type: 'text', label: 'Caption', patch: { name: 'Caption', content: 'Caption', height: 40, style: textStyle({ fontSize: 14, color: '#64748b' }) } },
      { type: 'text', label: 'Quote', patch: { name: 'Quote', content: 'A sentence worth repeating.', style: textStyle({ fontFamily: 'Georgia', fontSize: 28, italic: true }) } },
      { type: 'text', label: 'Bullet list', patch: { name: 'Bullets', content: 'First point\nSecond point\nThird point', list: 'bullet', height: 160 } },
      { type: 'text', label: 'Numbered list', patch: { name: 'Numbers', content: 'First point\nSecond point\nThird point', list: 'number', height: 160 } },
      { type: 'code', label: 'Code block', patch: { name: 'Code', content: 'function authenticate(user) {\n  return login(user);\n}', width: 720, height: 220, style: textStyle({ fontFamily: 'ui-monospace', fontSize: 16, color: '#e2e8f0' }) } },
    ],
  },
  {
    group: 'Shapes',
    items: SHAPES.map((shape) => ({
      type: 'shape' as const,
      label: shape.replace(/^\w/, (c) => c.toUpperCase()),
      patch: { name: shape, shape, content: '', height: shape === 'line' || shape === 'divider' ? 8 : 160, fill: { type: 'solid', color: '#e2e8f0', color2: '#ffffff', angle: 90, opacity: 1 }, radius: shape === 'rounded' ? 24 : 0 },
    })),
  },
  {
    group: 'Data',
    items: [
      { type: 'chart', label: 'Chart', patch: { name: 'Chart', chart: { kind: 'bar', labels: ['Done', 'Left'], series: [{ name: 'Progress', values: [80, 20] }] }, width: 640, height: 360 } },
      { type: 'table', label: 'Table', patch: { name: 'Table', width: 800, height: 240, table: { header: true, align: 'left', rows: [['Module', 'Status', 'Progress'], ['Accounting', 'Development', '80%'], ['CRM', 'QA', '65%']] } } },
      { type: 'kpi', label: 'KPI', patch: { name: 'KPI', content: '80%', width: 280, height: 160, style: textStyle({ fontSize: 48, fontWeight: 700, align: 'center' }) } },
      { type: 'progress', label: 'Progress', patch: { name: 'Progress', content: '80', width: 640, height: 48 } },
      { type: 'timeline', label: 'Timeline', patch: { name: 'Timeline', content: 'Discovery\nBuild\nLaunch', width: 900, height: 160 } },
      { type: 'comparison', label: 'Comparison', patch: { name: 'Comparison', content: 'Today\nManual reporting\n\nProposed\nOne shared system', width: 800, height: 280 } },
    ],
  },
  {
    group: 'Developer',
    items: [
      { type: 'browser', label: 'Browser mockup', patch: { name: 'Browser', content: 'Application UI', width: 860, height: 480 } },
      { type: 'phone', label: 'Mobile mockup', patch: { name: 'Phone', content: 'Mobile app', width: 280, height: 520 } },
      { type: 'laptop', label: 'Laptop mockup', patch: { name: 'Laptop', content: 'Product', width: 760, height: 460 } },
      { type: 'terminal', label: 'Terminal', patch: { name: 'Terminal', content: '$ php artisan migrate\nMigrated.', width: 720, height: 220, style: textStyle({ fontFamily: 'ui-monospace', color: '#e2e8f0', fontSize: 16 }) } },
      { type: 'api', label: 'API endpoint', patch: { name: 'API', content: 'POST /api/auth/login\n\nRequest\nResponse', width: 640, height: 240, style: textStyle({ fontFamily: 'ui-monospace', fontSize: 16 }) } },
      { type: 'database', label: 'Database', patch: { name: 'Database', content: 'users\nid\nname\nemail', width: 320, height: 240 } },
      { type: 'diagram', label: 'Diagram', patch: { name: 'Diagram', width: 720, height: 420 } },
      { type: 'icon', label: 'Icon', patch: { name: 'Icon', content: '★', width: 80, height: 80, style: textStyle({ fontSize: 40, align: 'center' }) } },
    ],
  },
]

export function styleOf(style: TextStyle): CSSProperties {
  return {
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    fontStyle: style.italic ? 'italic' : 'normal',
    textDecoration: [style.underline ? 'underline' : '', style.strike ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
    color: style.color,
    backgroundColor: style.highlight ?? 'transparent',
    textAlign: style.align,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    textTransform: style.transform === 'none' ? undefined : style.transform,
  }
}

export function backgroundOf(background: SlideBackground): CSSProperties {
  if (background.type === 'transparent') return { background: 'transparent' }
  if (background.type === 'gradient') return { background: `linear-gradient(${background.angle}deg, ${background.color}, ${background.color2})` }
  if (background.type === 'image' && background.src) return { backgroundImage: `url(${background.src})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  if (background.type === 'pattern') {
    return {
      backgroundColor: background.color,
      backgroundImage: 'radial-gradient(rgba(15,23,42,0.08) 1px, transparent 1px)',
      backgroundSize: '18px 18px',
    }
  }
  return { background: background.color }
}

export function fillOf(fill?: Fill): string | undefined {
  if (!fill || fill.type === 'transparent') return 'transparent'
  if (fill.type === 'linear') return `linear-gradient(${fill.angle}deg, ${fill.color}, ${fill.color2})`
  if (fill.type === 'radial') return `radial-gradient(circle, ${fill.color}, ${fill.color2})`
  return fill.color
}

export interface ReviewItem {
  level: 'ok' | 'warn'
  label: string
}

export function review(document: PresentationDocument): ReviewItem[] {
  const items: ReviewItem[] = []
  const sizes = new Set<number>()
  let overflow = false
  let off = false
  let tiny = false
  let dense = false
  let empty = false
  let missingTitle = false
  let contrast = false
  const texts: string[] = []

  document.slides.forEach((slide, index) => {
    if (slide.hidden) return
    if (slide.elements.filter((element) => !element.hidden).length === 0) empty = true
    const title = slide.elements.find((element) => element.type === 'text' && element.style.fontSize >= 28)
    if (!title) missingTitle = true
    let words = 0
    slide.elements.forEach((element) => {
      sizes.add(element.style.fontSize)
      words += element.content.split(/\s+/).filter(Boolean).length
      if (element.content) texts.push(element.content.trim())
      if (element.x < -4 || element.y < -4 || element.x + element.width > document.size.width + 4 || element.y + element.height > document.size.height + 4) off = true
      if (element.style.fontSize < 14 && element.type === 'text') tiny = true
      if (element.style.color.toLowerCase() === '#ffffff' && slide.background.color.toLowerCase() === '#ffffff') contrast = true
    })
    if (words > 80) dense = true
    if (index === 0 && !title) overflow = overflow
  })

  const duplicates = texts.filter((text, index) => text.length > 12 && texts.indexOf(text) !== index)
  items.push({ level: off || overflow ? 'warn' : 'ok', label: off ? 'An element sits outside the slide' : 'Layout' })
  items.push({ level: sizes.size > 6 ? 'warn' : 'ok', label: sizes.size > 6 ? 'Typography sizes are inconsistent' : 'Typography' })
  items.push({ level: dense ? 'warn' : 'ok', label: dense ? 'A slide has too much text' : 'Text length' })
  items.push({ level: tiny ? 'warn' : 'ok', label: tiny ? 'Some text is smaller than 14px' : 'Text size' })
  items.push({ level: contrast ? 'warn' : 'ok', label: contrast ? 'A slide has low contrast' : 'Contrast' })
  items.push({ level: missingTitle ? 'warn' : 'ok', label: missingTitle ? 'A slide is missing a title' : 'Titles' })
  items.push({ level: empty ? 'warn' : 'ok', label: empty ? 'A slide is empty' : 'No empty slides' })
  items.push({ level: duplicates.length ? 'warn' : 'ok', label: duplicates.length ? 'Duplicate text appears on more than one slide' : 'No duplicate text' })
  const branded = document.slides.some((slide) => slide.elements.some((element) => element.name === 'Footer' || element.name === 'Page number'))
  items.push({ level: branded || document.theme.footer ? 'ok' : 'warn', label: branded || document.theme.footer ? 'Branding' : 'Missing branding' })
  return items
}

export function clientReadiness(document: PresentationDocument, commentsOpen: number, status: string): ReviewItem[] {
  const base = review(document)
  return [
    { level: commentsOpen === 0 ? 'ok' : 'warn', label: commentsOpen === 0 ? 'No open comments' : 'Open comments remain' },
    { level: status === 'draft' ? 'warn' : 'ok', label: status === 'draft' ? 'Still a draft' : 'Status is past draft' },
    { level: document.slides.some((slide) => slide.notes.trim() !== '') ? 'warn' : 'ok', label: document.slides.some((slide) => slide.notes.trim() !== '') ? 'Speaker notes exist and stay off the client export' : 'No speaker notes' },
    { level: document.theme.contact || document.theme.footer ? 'ok' : 'warn', label: document.theme.contact || document.theme.footer ? 'Contact information included' : 'Add contact information' },
    ...base,
  ]
}
