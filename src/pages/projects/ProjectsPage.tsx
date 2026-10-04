import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { FolderKanban, Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { ProjectFormDialog } from '@/components/projects/ProjectFormDialog'
import { ProjectTable } from '@/components/projects/ProjectTable'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { SearchInput, Select } from '@/components/ui/form'
import { Page, PageHeader, Toolbar } from '@/components/ui/page'
import { useClientOptions } from '@/hooks/useData'
import { useDebounce } from '@/hooks/useDebounce'
import { api } from '@/lib/api'
import { PROJECT_STATUSES } from '@/lib/constants'
import type { Project, Resource } from '@/lib/types'

export function ProjectsPage() {
  const { can, session } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const status = params.get('status') ?? ''
  const clientId = params.get('client_id') ?? ''
  const debounced = useDebounce(search)
  const { data: clients = [] } = useClientOptions()

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['projects', 'list', debounced, status, clientId],
    queryFn: () => api.get<Resource<Project[]>>('/projects', { search: debounced, status, client_id: clientId }).then((r) => r.data),
    placeholderData: keepPreviousData,
  })

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const filtered = Boolean(search || status || clientId)

  return (
    <Page>
      <PageHeader
        title="Projects"
        meta={data ? `${data.length} ${status === 'live' ? 'live ' : ''}project${data.length === 1 ? '' : 's'}` : undefined}
        actions={
          can('projects.create') && (
            <Button variant="primary" size="sm" onClick={() => set('new', '1')}>
              <Plus /> New project
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => set('search', v)} placeholder="Search by name or code…" className="w-64" />
        <Select value={status} onChange={(e) => set('status', e.target.value)} className="w-40" aria-label="Status">
          <option value="">All (except archived)</option>
          <option value="live">Live (planning, active, on hold)</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        {can('clients.view') && !session?.is_external && (
          <Select value={clientId} onChange={(e) => set('client_id', e.target.value)} className="w-44" aria-label="Client">
            <option value="">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={8} />
        ) : data.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title={filtered ? 'No projects match' : 'No projects yet'}
            hint={filtered ? 'Try different filters.' : can('projects.create') ? 'Create a project for one of your clients.' : "You haven't been added to any projects yet."}
            action={
              !filtered &&
              can('projects.create') && (
                <Button size="sm" onClick={() => set('new', '1')}>
                  <Plus /> New project
                </Button>
              )
            }
          />
        ) : (
          <ProjectTable projects={data} showClient={!session?.is_external} />
        )}
      </Card>
      <ProjectFormDialog open={params.get('new') === '1'} onOpenChange={(open) => !open && set('new', null)} onSaved={(project) => navigate(`/projects/${project.id}`)} />
    </Page>
  )
}
