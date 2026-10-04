import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Input, Select } from '@/components/ui/form'
import { Page, PageHeader, Pagination, Toolbar } from '@/components/ui/page'
import { useClientOptions, useMemberOptions, useProjectOptions } from '@/hooks/useData'
import { api } from '@/lib/api'
import type { Activity, Paginated } from '@/lib/types'

const TYPES = [
  { value: 'task', label: 'Tasks' },
  { value: 'comment', label: 'Comments' },
  { value: 'project', label: 'Projects' },
  { value: 'client', label: 'Clients' },
  { value: 'time', label: 'Time' },
  { value: 'member', label: 'People' },
]

export function ActivityPage() {
  const { can, session } = useAuth()
  const [params, setParams] = useSearchParams()
  const filters = {
    project_id: params.get('project_id') ?? '',
    client_id: params.get('client_id') ?? '',
    user_id: params.get('user_id') ?? '',
    type: params.get('type') ?? '',
    from: params.get('from') ?? '',
    to: params.get('to') ?? '',
  }
  const page = Number(params.get('page') ?? 1)
  const { data: projects = [] } = useProjectOptions()
  const { data: clients = [] } = useClientOptions()
  const { data: members = [] } = useMemberOptions()

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['activity', filters, page],
    queryFn: () => api.get<Paginated<Activity>>('/activity', { ...filters, page, per_page: 20 }),
    placeholderData: keepPreviousData,
  })

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }
  const hasFilters = Object.values(filters).some(Boolean)

  return (
    <Page>
      <PageHeader title="Activity" meta="Everything that happened across your projects" />
      <Toolbar>
        <Select value={filters.project_id} onChange={(e) => set('project_id', e.target.value)} className="w-48" aria-label="Project">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.code} · {p.name}
            </option>
          ))}
        </Select>
        {can('clients.view') && !session?.is_external && (
          <Select value={filters.client_id} onChange={(e) => set('client_id', e.target.value)} className="w-40" aria-label="Client">
            <option value="">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
        {members.length > 0 && (
          <Select value={filters.user_id} onChange={(e) => set('user_id', e.target.value)} className="w-40" aria-label="Person">
            <option value="">Everyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.user_id}>
                {m.name}
              </option>
            ))}
          </Select>
        )}
        <Select value={filters.type} onChange={(e) => set('type', e.target.value)} className="w-32" aria-label="Type">
          <option value="">All types</option>
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        <Input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} className="w-36" aria-label="From" />
        <Input type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} className="w-36" aria-label="To" />
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => setParams({}, { replace: true })}>
            Clear
          </Button>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={10} />
        ) : (
          <>
            <ActivityFeed items={data.data} emptyHint={hasFilters ? 'Try removing some filters.' : undefined} />
            <Pagination meta={data.meta} onPage={(p) => set('page', String(p))} />
          </>
        )}
      </Card>
    </Page>
  )
}
