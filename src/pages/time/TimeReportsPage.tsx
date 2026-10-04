import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { BarChart3 } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Card, CardHeader, Stat } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/form'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th } from '@/components/ui/page'
import { useClientOptions, useMemberOptions, useProjectOptions } from '@/hooks/useData'
import { api } from '@/lib/api'
import { formatDuration, shiftDate, todayIso } from '@/lib/utils'
import { TimeTabs } from './TimeTrackerPage'

type Group = 'day' | 'project' | 'client' | 'task' | 'user'

interface Report {
  from: string
  to: string
  group: Group
  total_seconds: number
  billable_seconds: number
  rows: { key: string; label: string; seconds: number; billable_seconds: number; entries: number }[]
  days: { date: string; seconds: number }[]
}

const PRESETS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
] as const

export function TimeReportsPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const viewAll = can('time.view_all')
  const group = (params.get('group') as Group) ?? 'project'
  const to = params.get('to') ?? todayIso()
  const from = params.get('from') ?? shiftDate(to, -29)
  const projectId = params.get('project_id') ?? ''
  const clientId = params.get('client_id') ?? ''
  const userId = params.get('user_id') ?? (viewAll ? 'all' : 'me')
  const { data: projects = [] } = useProjectOptions()
  const { data: clients = [] } = useClientOptions()
  const { data: members = [] } = useMemberOptions()

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['time-report', group, from, to, projectId, clientId, userId],
    queryFn: () => api.get<Report>('/time-entries/report', { group, from, to, project_id: projectId, client_id: clientId, user_id: userId }),
    placeholderData: keepPreviousData,
  })

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true })
  }

  const max = Math.max(...(data?.days.map((d) => d.seconds) ?? [0]), 3600)
  const groupOptions: { value: Group; label: string }[] = [
    { value: 'project', label: 'Project' },
    { value: 'client', label: 'Client' },
    { value: 'task', label: 'Task' },
    { value: 'day', label: 'Day' },
    ...(viewAll ? [{ value: 'user' as const, label: 'Person' }] : []),
  ]

  return (
    <Page>
      <PageHeader title="Time" />
      <TimeTabs />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          value={PRESETS.find((p) => from === shiftDate(to, -(Number(p.value) - 1)) && to === todayIso())?.value ?? ('' as '7')}
          onChange={(value) => set({ from: shiftDate(todayIso(), -(Number(value) - 1)), to: null })}
          options={PRESETS.map((p) => ({ value: p.value, label: p.label }))}
        />
        <Input type="date" value={from} max={to} onChange={(e) => set({ from: e.target.value })} className="w-36" aria-label="From" />
        <Input type="date" value={to} min={from} onChange={(e) => set({ to: e.target.value })} className="w-36" aria-label="To" />
        <Select value={projectId} onChange={(e) => set({ project_id: e.target.value })} className="w-44" aria-label="Project">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </Select>
        {clients.length > 0 && (
          <Select value={clientId} onChange={(e) => set({ client_id: e.target.value })} className="w-40" aria-label="Client">
            <option value="">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
        {viewAll && (
          <Select value={userId} onChange={(e) => set({ user_id: e.target.value })} className="w-40" aria-label="Person">
            <option value="all">Everyone</option>
            <option value="me">Only me</option>
            {members
              .filter((m) => !m.role?.is_external)
              .map((m) => (
                <option key={m.id} value={m.user_id}>
                  {m.name}
                </option>
              ))}
          </Select>
        )}
      </div>

      {error ? (
        <Card>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Card>
      ) : isLoading || !data ? (
        <Card>
          <SkeletonRows rows={8} />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-3">
            <div className="flex flex-wrap gap-8">
              <Stat label="Total" value={formatDuration(data.total_seconds)} />
              <Stat label="Billable" value={formatDuration(data.billable_seconds)} hint={data.total_seconds ? `${Math.round((data.billable_seconds / data.total_seconds) * 100)}%` : undefined} />
              <Stat label="Daily average" value={formatDuration(data.days.length ? data.total_seconds / data.days.length : 0)} />
            </div>
            {data.days.length > 0 && (
              <div className="mt-4 flex h-28 items-end gap-px" role="img" aria-label="Hours per day">
                {data.days.map((day) => (
                  <div key={day.date} className="group relative flex h-full flex-1 items-end" title={`${day.date}: ${formatDuration(day.seconds)}`}>
                    <div className="w-full rounded-t-sm bg-slate-300 group-hover:bg-slate-500 dark:bg-slate-700" style={{ height: `${Math.max(day.seconds ? 3 : 0, (day.seconds / max) * 100)}%` }} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Breakdown" actions={<Segmented value={group} onChange={(value) => set({ group: value })} options={groupOptions} />} />
            {data.rows.length === 0 ? (
              <EmptyState icon={BarChart3} title="No time in this range" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>{groupOptions.find((g) => g.value === group)?.label}</Th>
                    <Th className="hidden w-48 md:table-cell" />
                    <Th className="w-20 text-right">Entries</Th>
                    <Th className="w-24 text-right">Billable</Th>
                    <Th className="w-24 text-right">Total</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.key}>
                      <Td className="max-w-0 truncate">{row.label}</Td>
                      <Td className="hidden md:table-cell">
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className="h-1.5 rounded-full bg-slate-500" style={{ width: `${data.total_seconds ? (row.seconds / data.total_seconds) * 100 : 0}%` }} />
                        </div>
                      </Td>
                      <Td className="text-right text-slate-500 tabular-nums">{row.entries}</Td>
                      <Td className="text-right text-slate-500 tabular-nums">{formatDuration(row.billable_seconds)}</Td>
                      <Td className="text-right font-medium tabular-nums">{formatDuration(row.seconds)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      )}
    </Page>
  )
}
