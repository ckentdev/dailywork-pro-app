import { LayoutGrid, List } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

export type StudioView = 'grid' | 'list'

const STORAGE_KEY = 'dailywork.studio-view'

export function useStudioView(): [StudioView, (view: StudioView) => void] {
  const [view, setView] = useState<StudioView>(() => (localStorage.getItem(STORAGE_KEY) === 'list' ? 'list' : 'grid'))
  return [view, (next) => {
    localStorage.setItem(STORAGE_KEY, next)
    setView(next)
  }]
}

export function StudioViewToggle({ value, onChange }: { value: StudioView; onChange: (view: StudioView) => void }) {
  const options = [
    { id: 'grid' as const, label: 'Grid view', icon: LayoutGrid },
    { id: 'list' as const, label: 'List view', icon: List },
  ]
  return (
    <div className="inline-flex h-control items-center rounded-md border border-border bg-surface p-0.5 max-md:h-control-mobile" role="radiogroup" aria-label="Layout">
      {options.map((option) => {
        const selected = value === option.id
        const Icon = option.icon
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.label}
            title={option.label}
            onClick={() => onChange(option.id)}
            className={cn(
              'inline-flex size-7 items-center justify-center rounded-sm max-md:size-9 [&_svg]:size-4',
              selected ? 'bg-primary-subtle text-primary' : 'text-text-muted hover:bg-surface-hover hover:text-text',
            )}
          >
            <Icon aria-hidden />
          </button>
        )
      })}
    </div>
  )
}

export function studioLayoutClass(view: StudioView) {
  return view === 'list'
    ? 'overflow-hidden rounded-lg border border-border bg-surface'
    : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
}
