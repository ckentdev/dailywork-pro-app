import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { useUi } from '@/components/layout/ui-context'
import { TaskRows } from '@/components/tasks/TaskList'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ErrorState, Skeleton, SkeletonRows } from '@/components/ui/feedback'
import { Tooltip } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'
import { api } from '@/lib/api'
import type { Dashboard, HealthIndicator, HealthState, Project, Tone } from '@/lib/types'
import { cn, formatDuration, greeting, timeAgo } from '@/lib/utils'

const toneDot: Record<Tone, string> = {
  danger: 'bg-danger',
  warning: 'bg-warning',
  info: 'bg-primary',
  success: 'bg-primary',
  neutral: 'bg-text-muted',
}

const TODAY_TABS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'due_today', label: 'Due today' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'high_priority', label: 'High priority' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'for_review', label: 'For review' },
  { key: 'client_review', label: 'Client review' },
] as const

const panelHeader = 'min-h-0 px-3 py-2'
const quietLink = 'text-xs text-text-muted hover:text-text'

export function DashboardPage() {
  const { session, can } = useAuth()
  const { openNewTask } = useUi()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get<Dashboard>('/dashboard'),
    refetchInterval: 120_000,
  })

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        title={data ? `${greeting()}, ${data.greeting_name}` : greeting()}
        meta={today}
        actions={
          !session?.is_external &&
          can('tasks.create') && (
            <Button variant="primary" size="sm" onClick={() => openNewTask()}>
              <Plus /> New task
            </Button>
          )
        }
      />

      {error ? (
        <Card>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Card>
      ) : isLoading || !data ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-3">
          <TodayCard data={data} />
          <div className="grid gap-3 lg:grid-cols-3">
          <div className="flex flex-col gap-3 lg:col-span-2">
            <AttentionCard data={data} />
            <ProjectsCard projects={data.projects} className="grow" />
          </div>
          <div className="flex flex-col gap-3 self-start">
            {data.time && <TimeCard time={data.time} myDay={data.my_day} />}
            <WaitingCard waiting={data.waiting} />
            {data.client_attention.length > 0 && <ClientAttentionCard items={data.client_attention} />}
            <Card>
              <CardHeader
                className={panelHeader}
                title="Activity"
                actions={
                  <Link to="/activity" className={quietLink}>
                    View all
                  </Link>
                }
              />
              <ActivityFeed items={data.recent_activity.slice(0, 6)} />
            </Card>
          </div>
          </div>
        </div>
      )}
    </Page>
  )
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <Card className="p-3">
          <Skeleton className="mb-3 h-10 w-full" />
          <SkeletonRows rows={5} />
        </Card>
        <Card className="p-3">
          <SkeletonRows rows={4} />
        </Card>
      </div>
      <div className="space-y-3">
        <Card className="h-36 p-3">
          <Skeleton className="h-full" />
        </Card>
        <Card className="h-28 p-3">
          <Skeleton className="h-full" />
        </Card>
      </div>
    </div>
  )
}

function AttentionCard({ data }: { data: Dashboard }) {
  const [open, setOpen] = useState(false)
  if (data.attention.length === 0) return null
  const hidden = data.attention.length > 4
  const items = open || !hidden ? data.attention : data.attention.slice(0, 4)
  return (
    <Card>
      <CardHeader
        className={panelHeader}
        title="Needs attention"
        meta={data.attention.length}
        actions={
          hidden && (
            <button type="button" className={quietLink} onClick={() => setOpen((value) => !value)}>
              {open ? 'Show less' : 'Show all'}
            </button>
          )
        }
      />
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <li key={item.key}>
            <Link to={item.link} className="flex items-center gap-2.5 px-3 py-2 hover:bg-surface-hover">
              <span className={cn('size-1.5 shrink-0 rounded-full', toneDot[item.tone])} />
              <span className="min-w-0 flex-1 truncate">{item.message}</span>
              <ArrowRight className="size-3.5 shrink-0 text-text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function TodayCard({ data }: { data: Dashboard }) {
  const [params, setParams] = useSearchParams()
  const card = useRef<HTMLDivElement>(null)
  const requested = params.get('work')
  const urlTab = TODAY_TABS.find((tab) => tab.key === requested)?.key
  const fallback = TODAY_TABS.find((tab) => data.today[tab.key].length > 0)?.key ?? 'due_today'
  const active = urlTab ?? fallback
  const tasks = data.today[active]
  const activeLabel = TODAY_TABS.find((tab) => tab.key === active)?.label ?? 'My work'

  useEffect(() => {
    if (urlTab) card.current?.scrollIntoView({ block: 'nearest' })
  }, [urlTab])

  const select = (value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.set('work', value)
        return next
      },
      { replace: true },
    )

  return (
    <div ref={card}>
    <Card>
      <div className="flex flex-wrap gap-1.5 border-b border-border p-2" role="tablist" aria-label="My work">
        {TODAY_TABS.map((tab) => {
          const count = data.today[tab.key].length
          const selected = active === tab.key
          const urgent = (tab.key === 'overdue' || tab.key === 'blocked') && count > 0
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => select(tab.key)}
              className={cn(
                'inline-flex h-control items-center gap-1.5 rounded-md px-2.5 text-label-md transition-colors',
                selected ? 'bg-primary-subtle text-primary' : 'text-text hover:bg-surface-hover',
              )}
            >
              <span className={cn('text-xs font-semibold tabular-nums', !selected && count === 0 && 'text-text-muted', urgent && !selected && 'text-danger')}>{count}</span>
              <span className={selected ? 'font-medium' : 'text-text-muted'}>{tab.label}</span>
            </button>
          )
        })}
      </div>
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <h2 className="text-headline-md">{activeLabel}</h2>
        <Link to="/tasks?assignee=me" className={quietLink}>
          All my tasks
        </Link>
      </div>
      <TaskRows tasks={tasks} empty={`No ${activeLabel.toLowerCase()} tasks`} />
    </Card>
    </div>
  )
}

function ProjectsCard({ projects, className }: { projects: Project[]; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader
        className={panelHeader}
        title="Active projects"
        meta={projects.length}
        actions={
          <Link to="/projects" className={quietLink}>
            All projects
          </Link>
        }
      />
      {projects.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-text-muted">You're not on any active projects.</p>
      ) : (
        <>
        <div className="hidden grid-cols-[3rem_minmax(0,1fr)_13rem_8rem] gap-3 border-b border-border px-3 py-1.5 text-xs text-text-muted sm:grid">
          <span className="sr-only">Code</span>
          <span>Project</span>
          <span>Health</span>
          <span>Progress</span>
        </div>
        <ul className="divide-y divide-border">
          {projects.map((project) => {
            return (
              <li key={project.id}>
                <Link to={`/projects/${project.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-surface-hover sm:grid sm:grid-cols-[3rem_minmax(0,1fr)_13rem_8rem]">
                  <span className="mono-id w-12 shrink-0 text-xs text-text-muted">{project.code}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{project.name}</p>
                    <p className="truncate text-xs text-text-muted">{project.client?.name ?? 'Internal'}</p>
                  </div>
                  <ProjectMeters project={project} />
                </Link>
              </li>
            )
          })}
        </ul>
        </>
      )}
    </Card>
  )
}

const healthRank: Record<HealthState, number> = { danger: 3, warning: 2, neutral: 1, good: 0 }

const healthFill: Record<HealthState, string> = {
  good: 'bg-primary',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-border',
}

const healthText: Record<HealthState, string> = {
  good: 'text-text-muted',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-text-muted',
}

function ProjectMeters({ project }: { project: Project }) {
  const stats = project.stats
  const total = stats?.tasks_total ?? 0
  const done = stats?.tasks_done ?? 0
  const progress = total > 0 ? Math.round((done / total) * 100) : 0
  const health = project.health ?? []
  const worst = health.reduce<HealthIndicator | null>((current, item) => (!current || healthRank[item.state] > healthRank[current.state] ? item : current), null)
  const summary = !worst || worst.state === 'good' ? 'Healthy' : worst.value

  return (
    <>
      <div className="hidden min-w-0 items-center gap-2 sm:flex">
        {health.length > 0 && (
          <div className="flex h-1.5 min-w-0 flex-1 gap-0.5" role="img" aria-label={`Health: ${summary}`}>
            {health.map((item) => (
              <Tooltip key={item.key} content={`${item.label}: ${item.value}${item.detail ? `. ${item.detail}` : ''}`}>
                <span className={cn('h-full min-w-1 flex-1 rounded-full', healthFill[item.state])} />
              </Tooltip>
            ))}
          </div>
        )}
        <span className={cn('w-24 shrink-0 truncate text-xs', worst ? healthText[worst.state] : 'text-text-muted')} title={summary}>
          {health.length > 0 ? summary : '—'}
        </span>
      </div>
      <div className="hidden min-w-0 items-center gap-2 sm:flex">
        <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-border" role="img" aria-label={total > 0 ? `${done} of ${total} tasks done` : 'No tasks yet'}>
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
        <span className="w-8 shrink-0 text-right text-xs text-text-muted tabular-nums">{total > 0 ? `${progress}%` : '—'}</span>
      </div>
    </>
  )
}

function TimeCard({ time, myDay }: { time: NonNullable<Dashboard['time']>; myDay: Dashboard['my_day'] }) {
  const max = Math.max(...time.days.map((day) => day.seconds), 3600)
  const todayKey = new Date().toLocaleDateString('en-CA')
  return (
    <Card>
      <CardHeader
        className={panelHeader}
        title="Time"
        actions={
          <Link to="/time" className={quietLink}>
            Open
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 px-3 pt-3">
        <div>
          <p className="text-xs text-text-muted">Today</p>
          <p className="text-base font-semibold tabular-nums">{formatDuration(time.today_seconds)}</p>
        </div>
        <div>
          <p className="text-xs text-text-muted">This week</p>
          <p className="text-base font-semibold tabular-nums">{formatDuration(time.week_seconds)}</p>
        </div>
      </div>
      <div className="flex h-12 items-end gap-1 px-3 pt-3">
        {time.days.map((day) => {
          const label = new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' })
          const isToday = day.date === todayKey
          return (
            <div key={day.date} className="flex flex-1 flex-col items-center gap-1" title={`${day.date}: ${formatDuration(day.seconds)}`}>
              <div className="flex h-7 w-full items-end">
                <div className={cn('w-full rounded-sm', isToday ? 'bg-primary' : 'bg-border')} style={{ height: `${Math.max(8, (day.seconds / max) * 100)}%` }} />
              </div>
              <span className={cn('text-[10px]', isToday ? 'font-medium text-text' : 'text-text-muted')}>{label}</span>
            </div>
          )
        })}
      </div>
      {myDay && (
        <Link to="/my-day" className="mt-3 flex items-center justify-between border-t border-border px-3 py-2 text-sm hover:bg-surface-hover">
          <span>My Daily Progress</span>
          <span className="text-xs text-text-muted tabular-nums">{myDay.planned === 0 ? 'Not planned' : `${myDay.done}/${myDay.planned} done`}</span>
        </Link>
      )}
    </Card>
  )
}

function WaitingCard({ waiting }: { waiting: Dashboard['waiting'] }) {
  const rows = [
    { key: 'for_review', label: 'Code review', count: waiting.for_review },
    { key: 'qa_testing', label: 'QA testing', count: waiting.qa_testing },
    { key: 'client_review', label: 'Client review', count: waiting.client_review },
    { key: 'blocked', label: 'Blocked', count: waiting.blocked },
  ]
  return (
    <Card>
      <CardHeader className={panelHeader} title="Waiting on" />
      <div className="grid grid-cols-2">
        {rows.map((row) => (
          <Link key={row.key} to={`/tasks?status=${row.key}`} className="px-3 py-2.5 hover:bg-surface-hover">
            <p className={cn('font-medium tabular-nums', row.count === 0 ? 'text-text-muted' : row.key === 'blocked' ? 'text-danger' : 'text-text')}>{row.count}</p>
            <p className="mt-1 text-sm text-text-muted">{row.label}</p>
          </Link>
        ))}
      </div>
    </Card>
  )
}

function ClientAttentionCard({ items }: { items: Dashboard['client_attention'] }) {
  return (
    <Card>
      <CardHeader className={panelHeader} title="Clients" meta={items.length} />
      <ul className="divide-y divide-border">
        {items.map((item, index) => (
          <li key={`${item.kind}-${index}`}>
            <Link to={item.link} className="block px-3 py-2 hover:bg-surface-hover">
              <p className="text-sm">{item.message}</p>
              <p className="text-xs text-text-muted">
                {item.client}
                {item.since && ` · ${timeAgo(item.since)}`}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
