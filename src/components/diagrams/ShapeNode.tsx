import { Handle, NodeResizer, Position, type Node, type NodeProps } from '@xyflow/react'
import type { DiagramNode } from '@/lib/diagram/types'

export type ShapeFlowNode = Node<{ model: DiagramNode }, 'shape'>

export function ShapeNode({ data, selected }: NodeProps<ShapeFlowNode>) {
  const model = data.model
  const style = model.data.style
  const clip = clipPath(model.type)
  const showColumns = (model.type === 'table' || model.type === 'class' || model.type === 'enumeration') && model.data.columns.length > 0

  return (
    <div className="h-full w-full" style={{ transform: `rotate(${model.rotation}deg)`, opacity: style.opacity }}>
      <NodeResizer isVisible={selected && !model.locked} minWidth={48} minHeight={32} />
      <Handle type="target" position={Position.Top} id="top" className="!size-2 !bg-slate-400" />
      <Handle type="target" position={Position.Left} id="left" className="!size-2 !bg-slate-400" />
      <Handle type="source" position={Position.Right} id="right" className="!size-2 !bg-slate-400" />
      <Handle type="source" position={Position.Bottom} id="bottom" className="!size-2 !bg-slate-400" />
      <div
        className="flex h-full w-full flex-col overflow-hidden"
        style={{
          background: model.type === 'freehand' ? 'transparent' : style.fill,
          border: model.type === 'freehand' || model.type === 'frame' ? undefined : `${style.strokeWidth}px ${style.dashed ? 'dashed' : 'solid'} ${style.stroke}`,
          borderRadius: clip ? 0 : style.radius,
          clipPath: clip,
          boxShadow: style.shadow ? '0 1px 2px rgb(0 0 0 / 0.12)' : undefined,
          color: style.color,
          fontSize: style.fontSize,
          fontWeight: style.fontWeight,
          textAlign: style.align,
          fontFamily: style.fontFamily === 'mono' ? 'ui-monospace, monospace' : 'inherit',
          outline: model.type === 'frame' ? `1px dashed ${style.stroke}` : undefined,
        }}
      >
        {model.type === 'freehand' ? (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
            <polyline
              fill="none"
              stroke={style.stroke}
              strokeWidth={2}
              points={model.data.points.map((point) => `${point.x},${point.y}`).join(' ')}
            />
          </svg>
        ) : model.data.image ? (
          <img src={model.data.image} alt="" className="h-full w-full object-contain" />
        ) : (
          <>
            <div className="flex flex-1 items-center justify-center px-2 py-1 leading-tight">{model.data.label}</div>
            {showColumns && (
              <ul className="border-t border-slate-200 text-left text-[11px] leading-4 dark:border-slate-700">
                {model.data.columns.map((column) => (
                  <li key={column.name} className="flex justify-between gap-2 px-2">
                    <span>
                      {column.pk ? 'PK ' : ''}
                      {column.fk ? 'FK ' : ''}
                      {column.name}
                    </span>
                    <span className="text-slate-500">{column.type}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function clipPath(type: string): string | undefined {
  if (type === 'diamond' || type === 'decision') return 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)'
  if (type === 'triangle') return 'polygon(50% 0, 100% 100%, 0 100%)'
  if (type === 'hexagon') return 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)'
  if (type === 'parallelogram' || type === 'input') return 'polygon(12% 0, 100% 0, 88% 100%, 0 100%)'
  return undefined
}
