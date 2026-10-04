import { Pause, Play, Square, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/menu'
import { useElapsed, useTimer } from '@/hooks/useTimer'
import { cn, formatClock, formatDuration } from '@/lib/utils'
import { useUi } from './ui-context'

/** Compact running-timer control in the top bar. */
export function TimerWidget({ className }: { className?: string }) {
  const { state, running, pause, resume, stop, isPending } = useTimer()
  const { openTask } = useUi()
  const elapsed = useElapsed(running?.started_at)

  if (!state) return null

  if (running) {
    const label = running.task ? `${running.task.key} ${running.task.title}` : (running.description ?? running.project?.name ?? 'Untitled timer')
    return (
      <div className={cn('flex h-control items-center gap-1 rounded-md border border-border bg-surface-hover pr-1 pl-2.5 text-text', className)}>
        <span className="relative mr-0.5 flex size-2 shrink-0" aria-hidden>
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-text opacity-40" />
          <span className="relative inline-flex size-2 rounded-full bg-text" />
        </span>
        <button type="button" onClick={() => running.task && openTask(running.task.id)} className="hidden max-w-40 truncate text-left text-sm font-medium hover:underline xl:block" title={label}>
          {label}
        </button>
        <span className="font-mono text-sm font-medium tabular-nums">{formatClock(elapsed)}</span>
        <Tooltip content="Pause">
          <Button size="icon" variant="ghost" onClick={() => void pause()} disabled={isPending} aria-label="Pause timer">
            <Pause />
          </Button>
        </Tooltip>
        <Tooltip content="Stop">
          <Button size="icon" variant="ghost" onClick={() => void stop()} disabled={isPending} aria-label="Stop timer">
            <Square />
          </Button>
        </Tooltip>
      </div>
    )
  }

  return (
    <div className={cn('flex h-control items-center rounded-md border border-border bg-surface', className)}>
      <Link to="/time" className="flex h-full items-center gap-2 px-2.5 text-sm hover:bg-surface-hover" title="Time logged today">
        <Timer className="size-4 text-text-muted" aria-hidden />
        <span className="font-medium tabular-nums">{formatDuration(state.today_seconds)}</span>
        <span className="text-text-muted">today</span>
      </Link>
      {state.last && (
        <Tooltip content={`Resume ${state.last.task?.key ?? state.last.description ?? 'last timer'}`}>
          <Button size="icon" variant="ghost" onClick={() => void resume()} disabled={isPending} aria-label="Resume timer" className="mr-0.5">
            <Play />
          </Button>
        </Tooltip>
      )}
    </div>
  )
}
