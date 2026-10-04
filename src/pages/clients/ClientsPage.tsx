import { useQuery } from '@tanstack/react-query'
import { Building2, Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { CLIENT_STATUSES, ClientFormDialog } from '@/components/clients/ClientFormDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { SearchInput, Select } from '@/components/ui/form'
import { LinkTabs } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { useDebounce } from '@/hooks/useDebounce'
import { api } from '@/lib/api'
import type { Client, Resource, Tone } from '@/lib/types'

export const clientStatusTone: Record<string, Tone> = { lead: 'info', active: 'success', inactive: 'neutral', archived: 'neutral' }

export function ClientTabs() {
  return (
    <LinkTabs
      className="mb-4"
      tabs={[
        { to: '/clients', label: 'Clients', end: true },
        { to: '/clients/contacts', label: 'Contacts' },
      ]}
    />
  )
}

export function ClientsPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const status = params.get('status') ?? ''
  const creating = params.get('new') === '1'
  const debounced = useDebounce(search)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['clients', 'list', debounced, status],
    queryFn: () => api.get<Resource<Client[]>>('/clients', { search: debounced, status }).then((r) => r.data),
  })

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  return (
    <Page>
      <PageHeader
        title="Clients"
        actions={
          can('clients.create') && (
            <Button variant="primary" size="sm" onClick={() => set('new', '1')}>
              <Plus /> New client
            </Button>
          )
        }
      />
      <ClientTabs />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => set('search', v)} placeholder="Search clients…" className="w-64" />
        <Select value={status} onChange={(e) => set('status', e.target.value)} className="w-36" aria-label="Status">
          <option value="">All statuses</option>
          {CLIENT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={8} />
        ) : data.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={search || status ? 'No clients match' : 'No clients yet'}
            hint={search || status ? 'Try a different search.' : 'Add your first client to start organizing projects around them.'}
            action={
              !search &&
              !status &&
              can('clients.create') && (
                <Button size="sm" onClick={() => set('new', '1')}>
                  <Plus /> New client
                </Button>
              )
            }
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Client</Th>
                <Th className="hidden md:table-cell">Primary contact</Th>
                <Th className="w-24">Status</Th>
                <Th className="w-28 text-right">Active projects</Th>
                <Th className="hidden w-28 text-right sm:table-cell">Completed</Th>
                <Th className="hidden w-40 lg:table-cell">Waiting on client</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((client) => {
                const contact = client.primary_contact ?? client.contacts?.find((c) => c.is_primary) ?? client.contacts?.[0]
                return (
                  <Tr key={client.id} onClick={() => navigate(`/clients/${client.id}`)}>
                    <Td>
                      <p className="font-medium">{client.name}</p>
                      <p className="text-xs text-slate-500">{[client.industry, client.email].filter(Boolean).join(' · ') || '—'}</p>
                    </Td>
                    <Td className="hidden md:table-cell">
                      {contact ? (
                        <>
                          <p>{contact.name}</p>
                          <p className="text-xs text-slate-500">{contact.position ?? contact.email}</p>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </Td>
                    <Td>
                      <Badge tone={clientStatusTone[client.status] ?? 'neutral'}>{CLIENT_STATUSES.find((s) => s.value === client.status)?.label ?? client.status}</Badge>
                    </Td>
                    <Td className="text-right tabular-nums">{client.active_projects_count ?? 0}</Td>
                    <Td className="hidden text-right text-slate-500 tabular-nums sm:table-cell">{client.completed_projects_count ?? 0}</Td>
                    <Td className="hidden lg:table-cell">
                      {client.awaiting_projects_count ? <Badge tone="warning">{client.awaiting_projects_count} project(s)</Badge> : <span className="text-slate-400">—</span>}
                    </Td>
                  </Tr>
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <ClientFormDialog open={creating} onOpenChange={(open) => !open && set('new', null)} onSaved={(client) => navigate(`/clients/${client.id}`)} />
    </Page>
  )
}
