import { Bot } from 'lucide-react'
import { AVAILABILITY } from '@/lib/constants'
import { useResolvedImage } from '@/lib/image-src'
import type { Actor, Availability } from '@/lib/types'
import { cn } from '@/lib/utils'

const sizes = {
  xs: 'size-5 text-[9px]',
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-xs',
  lg: 'size-12 text-sm',
  xl: 'size-16 text-base',
} as const

const palette = ['bg-sky-100 text-sky-800', 'bg-emerald-100 text-emerald-800', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-800', 'bg-violet-100 text-violet-800', 'bg-teal-100 text-teal-800', 'bg-slate-200 text-slate-800']

function colorFor(name: string): string {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return palette[hash % palette.length]
}

interface AvatarProps {
  name: string
  initials?: string
  src?: string | null
  isAgent?: boolean
  availability?: Availability | null
  size?: keyof typeof sizes
  className?: string
}

export function Avatar({ name, initials, src, isAgent = false, availability, size = 'sm', className }: AvatarProps) {
  const photo = useResolvedImage(src)
  const letters = initials ?? name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  const dot = availability ? AVAILABILITY.find((a) => a.value === availability)?.dot : null

  return (
    <span className={cn('relative inline-flex shrink-0', className)} title={name}>
      {photo.src ? (
        <img src={photo.src} alt={name} className={cn('rounded-full object-cover', sizes[size])} onError={photo.onError} />
      ) : isAgent ? (
        <span className={cn('inline-flex items-center justify-center rounded bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900', sizes[size])}>
          <Bot className="size-[60%]" aria-hidden />
        </span>
      ) : (
        <span className={cn('inline-flex items-center justify-center rounded-full font-semibold', colorFor(name), sizes[size])}>{letters}</span>
      )}
      {dot && <span className={cn('absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-white dark:ring-slate-900', dot)} />}
    </span>
  )
}

export function ActorAvatar({ actor, size = 'sm', showAvailability = false, className }: { actor: Actor; size?: AvatarProps['size']; showAvailability?: boolean; className?: string }) {
  return (
    <Avatar
      name={actor.name}
      initials={actor.initials}
      src={actor.avatar_url}
      isAgent={actor.type === 'ai_agent'}
      availability={showAvailability ? actor.availability : null}
      size={size}
      className={className}
    />
  )
}

export function AvatarStack({ actors, max = 4, size = 'sm' }: { actors: Actor[]; max?: number; size?: AvatarProps['size'] }) {
  const shown = actors.slice(0, max)
  const rest = actors.length - shown.length
  return (
    <div className="flex items-center -space-x-1.5">
      {shown.map((actor) => (
        <ActorAvatar key={`${actor.type}:${actor.id}`} actor={actor} size={size} className="rounded-full ring-2 ring-white dark:ring-slate-900" />
      ))}
      {rest > 0 && (
        <span className={cn('inline-flex items-center justify-center rounded-full bg-slate-100 font-medium text-slate-600 ring-2 ring-white dark:bg-slate-800 dark:ring-slate-900', sizes[size])}>
          +{rest}
        </span>
      )}
    </div>
  )
}

export function ActorName({ actor, fallback = 'Unassigned', size = 'xs' }: { actor: Actor | null | undefined; fallback?: string; size?: AvatarProps['size'] }) {
  if (!actor) return <span className="text-slate-400">{fallback}</span>
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <ActorAvatar actor={actor} size={size} />
      <span className="truncate">{actor.name}</span>
      {actor.type === 'ai_agent' && <span className="rounded-sm bg-slate-100 px-1 text-[10px] font-medium text-slate-500 uppercase dark:bg-slate-800">AI</span>}
    </span>
  )
}
