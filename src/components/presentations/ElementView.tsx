import { DiagramEmbed } from '@/components/diagrams/DiagramEmbed'
import { backgroundOf, fillOf, styleOf, type Slide, type SlideElement } from '@/lib/presentation/model'
import type { ReactNode } from 'react'

export function ElementView({
  element,
  editing,
  onChange,
}: {
  element: SlideElement
  editing?: boolean
  onChange?: (content: string) => void
}) {
  const style = styleOf(element.style)
  const text = (
    <div
      className="h-full w-full overflow-hidden whitespace-pre-wrap outline-none"
      style={style}
      contentEditable={editing}
      suppressContentEditableWarning
      onBlur={(event) => onChange?.(event.currentTarget.textContent ?? '')}
    >
      {element.list === 'bullet' ? element.content.split('\n').map((line) => `• ${line}`).join('\n') : element.list === 'number' ? element.content.split('\n').map((line, index) => `${index + 1}. ${line}`).join('\n') : element.content}
    </div>
  )

  if (element.type === 'image' && element.src) {
    const radius = element.frame === 'circle' ? 9999 : element.frame === 'rounded' ? 24 : element.radius ?? 0
    return <img src={element.src} alt={element.name} className="h-full w-full object-cover" style={{ borderRadius: radius, transform: `scaleX(${element.flipX ? -1 : 1}) scaleY(${element.flipY ? -1 : 1})`, boxShadow: element.shadow ? '0 12px 30px rgba(15,23,42,0.18)' : undefined, border: element.stroke?.width ? `${element.stroke.width}px ${element.stroke.style} ${element.stroke.color}` : undefined }} />
  }

  if (element.type === 'shape') {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-hidden" style={{ background: fillOf(element.fill), borderRadius: element.shape === 'circle' ? 9999 : element.radius ?? (element.shape === 'rounded' ? 16 : 0), clipPath: clip(element.shape), border: element.stroke?.width ? `${element.stroke.width}px ${element.stroke.style} ${element.stroke.color}` : undefined, boxShadow: element.shadow ? '0 10px 24px rgba(15,23,42,0.16)' : undefined }}>
        {element.content ? text : null}
      </div>
    )
  }

  if (element.type === 'chart') return <Chart element={element} />
  if (element.type === 'table') return <TableBlock element={element} editing={editing} onChange={onChange} />
  if (element.type === 'progress') {
    const value = Math.max(0, Math.min(100, Number(element.content) || 0))
    return (
      <div className="flex h-full items-center gap-3">
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-blue-700" style={{ width: `${value}%` }} /></div>
        <span className="text-sm font-semibold">{value}%</span>
      </div>
    )
  }
  if (element.type === 'browser' || element.type === 'laptop' || element.type === 'phone') return <Device element={element} />
  if (element.type === 'code' || element.type === 'terminal') {
    return <pre className="h-full w-full overflow-auto rounded-md bg-slate-950 p-4" style={style}>{element.content}</pre>
  }
  if (element.type === 'api' || element.type === 'database') {
    return <pre className="h-full w-full overflow-auto rounded-md border border-slate-300 bg-white p-4" style={style}>{element.content}</pre>
  }
  if (element.type === 'diagram' && element.diagramId) {
    return <div className="h-full overflow-hidden rounded-md border border-slate-200 bg-white"><DiagramEmbed id={element.diagramId} /></div>
  }
  if (element.type === 'timeline' || element.type === 'comparison' || element.type === 'kpi' || element.type === 'icon' || element.type === 'text' || element.type === 'component') {
    return text
  }
  return text
}

function clip(shape?: string): string | undefined {
  if (shape === 'triangle') return 'polygon(50% 0, 100% 100%, 0 100%)'
  if (shape === 'diamond') return 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)'
  if (shape === 'hexagon') return 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)'
  if (shape === 'star') return 'polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)'
  if (shape === 'arrow') return 'polygon(0 30%, 70% 30%, 70% 0, 100% 50%, 70% 100%, 70% 70%, 0 70%)'
  if (shape === 'bubble' || shape === 'callout') return 'polygon(0 0, 100% 0, 100% 78%, 28% 78%, 8% 100%, 12% 78%, 0 78%)'
  return undefined
}

function Chart({ element }: { element: SlideElement }) {
  const chart = element.chart ?? { kind: 'bar', labels: ['A'], series: [{ name: 'Value', values: [1] }] }
  const values = chart.series[0]?.values ?? []
  const max = Math.max(1, ...values)
  if (chart.kind === 'pie' || chart.kind === 'donut') {
    const total = values.reduce((sum, value) => sum + value, 0) || 1
    let cursor = 0
    const stops = values.map((value, index) => {
      const start = cursor
      cursor += (value / total) * 360
      const colors = ['#1d4ed8', '#0f766e', '#b45309', '#be123c']
      return `${colors[index % colors.length]} ${start}deg ${cursor}deg`
    })
    return <div className="grid h-full place-items-center"><div className="size-40 rounded-full" style={{ background: `conic-gradient(${stops.join(',')})` }} /></div>
  }
  return (
    <svg viewBox="0 0 320 180" className="h-full w-full">
      {values.map((value, index) => {
        const width = 280 / Math.max(values.length, 1)
        const height = (value / max) * 130
        return <rect key={index} x={20 + index * width} y={150 - height} width={width * 0.7} height={height} fill="#1d4ed8" />
      })}
    </svg>
  )
}

function TableBlock({ element, editing, onChange }: { element: SlideElement; editing?: boolean; onChange?: (content: string) => void }) {
  const rows = element.table?.rows ?? [['Column', 'Value']]
  return (
    <table className="h-full w-full border-collapse text-left text-sm">
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {row.map((cell, cellIndex) => (
              <td key={cellIndex} className="border border-slate-300 px-2 py-1" style={{ fontWeight: element.table?.header && rowIndex === 0 ? 700 : 400, textAlign: element.table?.align }}>
                {editing ? <span contentEditable suppressContentEditableWarning onBlur={(event) => {
                  const next = rows.map((line, r) => line.map((value, c) => (r === rowIndex && c === cellIndex ? event.currentTarget.textContent ?? '' : value)))
                  onChange?.(JSON.stringify(next))
                }}>{cell}</span> : cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Device({ element }: { element: SlideElement }) {
  return (
    <div className={`flex h-full flex-col overflow-hidden bg-white ${element.type === 'phone' ? 'rounded-[28px] border-8 border-slate-900' : 'rounded-lg border border-slate-300'}`}>
      <div className="flex h-8 items-center gap-1 border-b border-slate-200 bg-slate-100 px-3 text-xs text-slate-500">
        <span className="size-2 rounded-full bg-red-400" />
        <span className="size-2 rounded-full bg-amber-400" />
        <span className="size-2 rounded-full bg-emerald-400" />
        <span className="ml-2">{element.type}</span>
      </div>
      <div className="grid flex-1 place-items-center p-4 text-center text-slate-700" style={styleOf(element.style)}>{element.content || 'Screenshot'}</div>
    </div>
  )
}

export function SlideSurface({ slide, children, className }: { slide: Slide; children?: ReactNode; className?: string }) {
  return (
    <div className={className} style={{ width: '100%', height: '100%', ...backgroundOf(slide.background) }}>
      {children}
    </div>
  )
}
