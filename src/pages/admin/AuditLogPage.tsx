import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight, ScrollText } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ActorName } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Input, SearchInput, Select } from '@/components/ui/form'
import { Page, PageHeader, Pagination, Table, Td, Th, Toolbar } from '@/components/ui/page'
import { useMemberOptions } from '@/hooks/useData'
import { useDebounce } from '@/hooks/useDebounce'
import { api } from '@/lib/api'
import type { AuditLog, Paginated, Tone } from '@/lib/types'
import { formatDateTime } from '@/lib/utils'

const ACTIONS = [
  { value: 'auth', label: 'Sign-ins & security' },
  { value: 'member', label: 'Users' },
  { value: 'invitation', label: 'Invitations' },
  { value: 'role', label: 'Roles & permissions' },
  { value: 'team', label: 'Teams' },
  { value: 'project', label: 'Projects' },
  { value: 'organization', label: 'Organization' },
]

function toneOf(action: string): Tone {
  if (/(deleted|deactivated|revoked|failed|suspended)/.test(action)) return 'danger'
  if (/(role|permission|two_factor|password)/.test(action)) return 'warning'
  if (/(created|accepted|reactivated)/.test(action)) return 'success'
  return 'neutral'
}

export function AuditLogPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const debounced = useDebounce(search, 350)
  const [expanded, setExpanded] = useState<number | null>(null)
  const { data: members = [] } = useMemberOptions()
  const filters = { user_id: params.get('user_id') ?? '', action: params.get('action') ?? '', from: params.get('from') ?? '', to: params.get('to') ?? '' }
  const page = Number(params.get('page') ?? 1)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-logs', filters, debounced, page],
    queryFn: () => api.get<Paginated<AuditLog>>('/audit-logs', { ...filters, search: debounced, page, per_page: 20 }),
    placeholderData: keepPreviousData,
  })

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Administration', to: '/admin' }, { label: 'Audit log' }]}
        title="Audit log"
        meta="Security and administrative events. Entries cannot be edited or deleted."
      />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search descriptions…" className="w-60" />
        <Select value={filters.action} onChange={(e) => set('action', e.target.value)} className="w-44" aria-label="Event type">
          <option value="">All events</option>
          {ACTIONS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </Select>
        <Select value={filters.user_id} onChange={(e) => set('user_id', e.target.value)} className="w-44" aria-label="User">
          <option value="">Anyone</option>
          {members.map((m) => (
            <option key={m.id} value={m.user_id}>
              {m.name}
            </option>
          ))}
        </Select>
        <Input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} className="w-36" aria-label="From" />
        <Input type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} className="w-36" aria-label="To" />
        {(Object.values(filters).some(Boolean) || search) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('')
              setParams({}, { replace: true })
            }}
          >
            Clear
          </Button>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={10} />
        ) : data.data.length === 0 ? (
          <EmptyState icon={ScrollText} title="No events match" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th className="w-8" />
                  <Th className="w-40">When</Th>
                  <Th className="w-44">User</Th>
                  <Th className="w-48">Event</Th>
                  <Th>Description</Th>
                  <Th className="hidden w-32 lg:table-cell">IP address</Th>
                </tr>
              </thead>
              <tbody>
                {data.data.map((log) => (
                  <Fragment key={log.id}>
                    <tr className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/60" onClick={() => setExpanded(expanded === log.id ? null : log.id)}>
                      <Td className="text-slate-400">{expanded === log.id ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}</Td>
                      <Td className="text-xs whitespace-nowrap text-slate-500 tabular-nums">{formatDateTime(log.created_at)}</Td>
                      <Td className="max-w-44">
                        <ActorName actor={log.user} fallback="System" />
                      </Td>
                      <Td>
                        <Badge tone={toneOf(log.action)} className="font-mono">
                          {log.action}
                        </Badge>
                      </Td>
                      <Td className="max-w-0 truncate">{log.description}</Td>
                      <Td className="hidden font-mono text-xs text-slate-500 lg:table-cell">{log.ip_address ?? '—'}</Td>
                    </tr>
                    {expanded === log.id && (
                      <tr className="bg-slate-50 dark:bg-slate-900/60">
                        <td colSpan={6} className="border-b border-slate-100 px-11 py-3 text-xs dark:border-slate-800">
                          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[120px_1fr]">
                            <dt className="text-slate-500">Target</dt>
                            <dd>{log.target_type ? `${log.target_type} #${log.target_id}` : '—'}</dd>
                            <dt className="text-slate-500">User agent</dt>
                            <dd className="break-all">{log.user_agent ?? '—'}</dd>
                            <dt className="text-slate-500">Details</dt>
                            <dd>{log.meta && Object.keys(log.meta).length ? <pre className="overflow-x-auto font-mono whitespace-pre-wrap">{JSON.stringify(log.meta, null, 2)}</pre> : '—'}</dd>
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </Table>
            <Pagination meta={data.meta} onPage={(p) => set('page', String(p))} />
          </>
        )}
      </Card>
    </Page>
  )
}
