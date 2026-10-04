import { useQuery } from '@tanstack/react-query'
import { Clock, Pause, Play, Plus, Square } from 'lucide-react'
import { useState } from 'react'
import { useSession } from '@/auth/AuthProvider'
import { useUi } from '@/components/layout/ui-context'
import { TimeEntryList } from '@/components/time/TimeEntryList'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/form'
import { LinkTabs } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'
import { useProjectOptions } from '@/hooks/useData'
import { useElapsed, useTimer } from '@/hooks/useTimer'
import { api } from '@/lib/api'
import type { Resource, Task, TimeEntry } from '@/lib/types'
import { formatClock, formatDuration, shiftDate, todayIso } from '@/lib/utils'

export function TimeTabs() {
  return (
    <LinkTabs
      className="mb-4"
      tabs={[
        { to: '/time', label: 'Tracker', end: true },
        { to: '/time/timesheets', label: 'Timesheets' },
        { to: '/time/reports', label: 'Reports' },
      ]}
    />
  )
}

export function TimeTrackerPage() {
  const session = useSession()
  const { openLogTime } = useUi()
  const from = shiftDate(todayIso(), -6)

  const { data: entries, isLoading, error, refetch } = useQuery({
    queryKey: ['time-entries', 'mine', from],
    queryFn: () => api.get<Resource<TimeEntry[]>>('/time-entries', { from, to: todayIso(), user_id: 'me' }).then((r) => r.data),
  })

  return (
    <Page>
      <PageHeader
        title="Time"
        actions={
          <Button size="sm" onClick={() => openLogTime()}>
            <Plus /> Log time manually
          </Button>
        }
      />
      <TimeTabs />
      <TimerPanel />
      <Card className="mt-4">
        <CardHeader title="Last 7 days" meta={entries ? formatDuration(entries.reduce((sum, e) => sum + e.duration_seconds, 0)) : undefined} />
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !entries ? (
          <SkeletonRows rows={6} />
        ) : entries.length === 0 ? (
          <EmptyState icon={Clock} title="No time logged this week" hint="Start the timer above or from any task." />
        ) : (
          <TimeEntryList entries={entries} canEdit={(entry) => !entry.user || entry.user.id === session.user.id} />
        )}
      </Card>
    </Page>
  )
}

function TimerPanel() {
  const timer = useTimer()
  const { data: projects = [] } = useProjectOptions()
  const [projectId, setProjectId] = useState('')
  const [taskId, setTaskId] = useState('')
  const [description, setDescription] = useState('')
  const running = timer.running
  const elapsed = useElapsed(running?.started_at)

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks', 'timer-picker', projectId],
    queryFn: () => api.get<Resource<Task[]>>('/tasks', { project_id: projectId, include_done: 0, include_subtasks: 1, sort: 'recent', limit: 200 }).then((r) => r.data),
    enabled: Boolean(projectId),
  })

  if (running) {
    return (
      <Card className="flex flex-wrap items-center gap-4 border-emerald-200 p-4 dark:border-emerald-900/60">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {running.task ? (
              <>
                <span className="mono-id mr-1.5 text-slate-500">{running.task.key}</span>
                {running.task.title}
              </>
            ) : (
              (running.description ?? 'Untitled work')
            )}
          </p>
          <p className="truncate text-xs text-slate-500">{running.project ? `${running.project.code} · ${running.project.name}` : 'Internal'}</p>
        </div>
        <span className="font-mono text-2xl font-semibold tabular-nums">{formatClock(elapsed)}</span>
        <div className="flex gap-2">
          <Button onClick={() => void timer.pause()} loading={timer.isPending}>
            <Pause /> Pause
          </Button>
          <Button variant="primary" onClick={() => void timer.stop()} disabled={timer.isPending}>
            <Square /> Stop
          </Button>
        </div>
      </Card>
    )
  }

  const paused = timer.state?.paused && timer.state.last

  return (
    <Card className="p-3">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void timer
            .start({ project_id: projectId ? Number(projectId) : undefined, task_id: taskId ? Number(taskId) : undefined, description: description.trim() || undefined })
            .then(() => setDescription(''))
        }}
      >
        <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What are you working on?" className="min-w-48 flex-1" aria-label="Description" />
        <Select
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value)
            setTaskId('')
          }}
          className="w-48"
          aria-label="Project"
        >
          <option value="">No project</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </Select>
        <Select value={taskId} onChange={(e) => setTaskId(e.target.value)} className="w-56" disabled={!projectId} aria-label="Task">
          <option value="">No task</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.key} {t.title}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="primary" loading={timer.isPending} disabled={!projectId && !description.trim()}>
          <Play /> Start
        </Button>
      </form>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
        <span>Today: {formatDuration(timer.state?.today_seconds ?? 0)}</span>
        {paused && timer.state?.last && (
          <button type="button" className="font-medium text-accent-600 hover:underline" onClick={() => void timer.resume()}>
            Resume {timer.state.last.task?.key ?? timer.state.last.description ?? 'last timer'}
          </button>
        )}
      </div>
    </Card>
  )
}
