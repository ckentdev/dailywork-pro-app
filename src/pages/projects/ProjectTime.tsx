import { useQuery } from '@tanstack/react-query'
import { Clock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useUi } from '@/components/layout/ui-context'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, Stat } from '@/components/ui/card'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback'
import { Table, Td, Th, Tr } from '@/components/ui/page'
import { api } from '@/lib/api'
import { cn, formatDuration, formatMinutes } from '@/lib/utils'
import { useProject } from './ProjectLayout'

interface ProjectTimeData {
  total_seconds: number
  estimate_minutes: number
  by_user: { user: { id: number; name: string; initials: string }; seconds: number }[]
  by_task: { task: { id: number; key: string; title: string }; estimate_minutes: number | null; seconds: number }[]
}

export function ProjectTime() {
  const { project } = useProject()
  const { openTask, openLogTime } = useUi()
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['project', project.id, 'time'],
    queryFn: () => api.get<ProjectTimeData>(`/projects/${project.id}/time`),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const estimateSeconds = data.estimate_minutes * 60
  const usage = estimateSeconds ? Math.round((data.total_seconds / estimateSeconds) * 100) : null
  const maxUser = Math.max(...data.by_user.map((u) => u.seconds), 1)

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center gap-6 p-3">
        <Stat label="Logged" value={formatDuration(data.total_seconds)} />
        <Stat label="Estimated" value={formatMinutes(data.estimate_minutes)} />
        <Stat label="Of estimate" value={usage === null ? '—' : <span className={cn(usage > 100 && 'text-red-600')}>{usage}%</span>} hint={usage !== null && usage > 100 ? 'Over budget' : undefined} />
        <div className="ml-auto flex gap-2">
          <Button size="sm" asChild>
            <Link to={`/time/reports?project_id=${project.id}`}>Open report</Link>
          </Button>
          <Button size="sm" onClick={() => openLogTime({ project_id: project.id })}>
            <Clock /> Log time
          </Button>
        </div>
      </Card>

      {data.total_seconds === 0 ? (
        <Card>
          <EmptyState icon={Clock} title="No time logged yet" hint="Start a timer from any task, or log time manually." />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="By person" />
            <ul className="space-y-2.5 p-3">
              {data.by_user.map((row) => (
                <li key={row.user.id}>
                  <div className="mb-1 flex items-center gap-2 text-sm">
                    <Avatar name={row.user.name} initials={row.user.initials} size="xs" />
                    <span className="flex-1 truncate">{row.user.name}</span>
                    <span className="text-slate-600 tabular-nums dark:text-slate-400">{formatDuration(row.seconds)}</span>
                  </div>
                  <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-1 rounded-full bg-slate-500" style={{ width: `${(row.seconds / maxUser) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader title="By task" meta="estimate vs actual" />
            <Table>
              <thead>
                <tr>
                  <Th>Task</Th>
                  <Th className="w-24 text-right">Estimate</Th>
                  <Th className="w-24 text-right">Logged</Th>
                  <Th className="w-24 text-right">Variance</Th>
                </tr>
              </thead>
              <tbody>
                {data.by_task.map((row) => {
                  const variance = row.estimate_minutes ? row.seconds - row.estimate_minutes * 60 : null
                  return (
                    <Tr key={row.task.id} onClick={() => openTask(row.task.id)}>
                      <Td className="max-w-0">
                        <span className="mono-id mr-2 text-xs text-slate-500">{row.task.key}</span>
                        <span className="truncate">{row.task.title}</span>
                      </Td>
                      <Td className="text-right text-slate-500 tabular-nums">{formatMinutes(row.estimate_minutes)}</Td>
                      <Td className="text-right tabular-nums">{formatDuration(row.seconds)}</Td>
                      <Td className={cn('text-right tabular-nums', variance !== null && variance > 0 ? 'text-red-600' : 'text-slate-500')}>
                        {variance === null ? '—' : `${variance > 0 ? '+' : '−'}${formatDuration(Math.abs(variance))}`}
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </Table>
          </Card>
        </div>
      )}
    </div>
  )
}
