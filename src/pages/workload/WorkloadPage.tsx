import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/form'
import { Segmented, Tooltip } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api } from '@/lib/api'
import { AVAILABILITY } from '@/lib/constants'
import type { WorkloadRow } from '@/lib/types'
import { cn } from '@/lib/utils'

export function WorkloadPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [params, setParams] = useSearchParams()
  const requested = params.get('view')
  const view = requested === 'overloaded' || requested === 'available' ? requested : 'all'
  const setView = (value: 'all' | 'overloaded' | 'available') => setParams(value === 'all' ? {} : { view: value }, { replace: true })
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['workload'],
    queryFn: () => api.get<{ capacity_hours: number; data: WorkloadRow[] }>('/workload'),
  })

  const rows = (data?.data ?? [])
    .filter((row) => !search || row.user.name.toLowerCase().includes(search.toLowerCase()) || row.role.toLowerCase().includes(search.toLowerCase()))
    .filter((row) => (view === 'overloaded' ? row.is_overloaded : view === 'available' ? !row.is_overloaded && row.remaining_hours < row.capacity_hours * 0.5 : true))
    .sort((a, b) => b.remaining_hours / (b.capacity_hours || 1) - a.remaining_hours / (a.capacity_hours || 1))
  const overloaded = data?.data.filter((r) => r.is_overloaded).length ?? 0

  return (
    <Page>
      <PageHeader
        title="Workload"
        meta={data ? `Capacity ${data.capacity_hours}h per person per week · remaining estimated work vs capacity` : undefined}
        actions={overloaded > 0 && <Badge tone="danger">{overloaded} overloaded</Badge>}
      />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search people or roles…" className="w-64" />
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'all', label: 'Everyone' },
            { value: 'overloaded', label: 'Overloaded' },
            { value: 'available', label: 'Has capacity' },
          ]}
        />
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={8} />
        ) : rows.length === 0 ? (
          <EmptyState icon={Users} title="Nobody matches" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Person</Th>
                <Th className="w-64">Load (remaining / capacity)</Th>
                <Th className="w-20 text-right">Open</Th>
                <Th className="hidden w-24 text-right md:table-cell">In progress</Th>
                <Th className="w-20 text-right">Overdue</Th>
                <Th className="hidden w-20 text-right md:table-cell">Blocked</Th>
                <Th className="hidden w-28 text-right lg:table-cell">Done this week</Th>
                <Th className="hidden w-28 text-right lg:table-cell">Logged this week</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const pct = row.capacity_hours ? Math.round((row.remaining_hours / row.capacity_hours) * 100) : 0
                const availability = AVAILABILITY.find((a) => a.value === row.user.availability)
                return (
                  <Tr key={row.user.id} onClick={() => navigate(`/people/${row.user.id}`)}>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Avatar name={row.user.name} initials={row.user.initials} src={row.user.avatar_url} availability={row.user.availability} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{row.user.name}</p>
                          <p className="truncate text-xs text-slate-500">
                            {[row.user.position ?? row.role, row.department].filter(Boolean).join(' · ')}
                            {availability && row.user.availability !== 'available' && ` · ${availability.label}`}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <Tooltip content={`${row.remaining_hours}h remaining estimated work of ${row.capacity_hours}h capacity (${row.estimated_hours}h total estimated)`}>
                        <div className="flex items-center gap-2">
                          <div className="relative h-1.5 flex-1 rounded-full bg-slate-100 dark:bg-slate-800">
                            <div className={cn('h-1.5 rounded-full', row.is_overloaded ? 'bg-red-500' : pct > 75 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, pct)}%` }} />
                          </div>
                          <span className={cn('w-20 text-right text-xs tabular-nums', row.is_overloaded && 'font-medium text-red-600')}>
                            {row.is_overloaded && <AlertTriangle className="mr-1 inline size-3" />}
                            {row.remaining_hours}h / {row.capacity_hours}h
                          </span>
                        </div>
                      </Tooltip>
                    </Td>
                    <Td className="text-right tabular-nums">{row.assigned}</Td>
                    <Td className="hidden text-right tabular-nums md:table-cell">{row.in_progress}</Td>
                    <Td className={cn('text-right tabular-nums', row.overdue ? 'font-medium text-red-600' : 'text-slate-400')}>{row.overdue}</Td>
                    <Td className={cn('hidden text-right tabular-nums md:table-cell', row.blocked ? 'text-red-600' : 'text-slate-400')}>{row.blocked}</Td>
                    <Td className="hidden text-right tabular-nums lg:table-cell">{row.completed_this_week}</Td>
                    <Td className="hidden text-right tabular-nums lg:table-cell">{row.logged_hours_week}h</Td>
                  </Tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </Page>
  )
}
