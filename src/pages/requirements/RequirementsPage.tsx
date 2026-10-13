import { useQuery } from '@tanstack/react-query'
import { Bug, ListChecks, Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { RequirementFormDialog } from '@/components/requirements/RequirementFormDialog'
import { PriorityIcon, RequirementStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { SearchInput, Select } from '@/components/ui/form'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api } from '@/lib/api'
import { REQUIREMENT_STATUSES } from '@/lib/constants'
import type { Requirement, Resource } from '@/lib/types'
import { requirementPath } from '@/lib/requirement-path'
import { useProject } from '@/pages/projects/ProjectLayout'

type View = 'active' | 'awaiting' | 'all'

function Progress({ done, total }: { done: number; total: number }) {
  if (!total) return <span className="text-slate-400">—</span>
  return (
    <span className="flex items-center gap-2 text-xs text-slate-600 tabular-nums dark:text-slate-400">
      <span className="h-1 w-12 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <span className="block h-full bg-emerald-500" style={{ width: `${Math.round((done / total) * 100)}%` }} />
      </span>
      {done}/{total}
    </span>
  )
}

/** Requirement table with URL-driven filters, shared by the global page and the project tab. */
function RequirementsList({ projectId }: { projectId?: number }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = (params.get('awaiting') === 'me' ? 'awaiting' : (params.get('view') ?? 'active')) as View
  const status = params.get('status') ?? ''
  const search = params.get('search') ?? ''

  const setParam = (key: string, value: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )

  const setView = (value: View) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('awaiting')
        next.delete('view')
        if (value === 'awaiting') next.set('awaiting', 'me')
        if (value === 'all') next.set('view', 'all')
        return next
      },
      { replace: true },
    )

  const query = {
    project_id: projectId,
    search: search || undefined,
    awaiting: view === 'awaiting' ? 'me' : undefined,
    status: status || (view === 'active' ? 'draft,proposed,approved,in_development,testing' : undefined),
  }
  const { data: requirements, isLoading, error, refetch } = useQuery({
    queryKey: ['requirements', query],
    queryFn: () => api.get<Resource<Requirement[]>>('/requirements', query).then((r) => r.data),
  })

  return (
    <>
      <Toolbar>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'awaiting', label: 'Awaiting my approval' },
            { value: 'all', label: 'All' },
          ]}
        />
        <Select className="w-44" value={status} onChange={(e) => setParam('status', e.target.value || null)} aria-label="Status">
          <option value="">Any status</option>
          {REQUIREMENT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <SearchInput className="w-60" value={search} onChange={(value) => setParam('search', value || null)} placeholder="Search requirements…" />
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !requirements ? (
          <SkeletonRows rows={8} />
        ) : requirements.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title={view === 'awaiting' ? 'Nothing waiting for your approval' : 'No requirements found'}
            hint={view === 'awaiting' ? 'Requirements sent for approval on your projects show up here.' : 'Capture what the client needs, with acceptance criteria, before work starts.'}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-28">Key</Th>
                <Th>Title</Th>
                {!projectId && <Th className="hidden lg:table-cell">Project</Th>}
                <Th className="w-40">Status</Th>
                <Th className="hidden w-32 md:table-cell">Criteria</Th>
                <Th className="hidden w-32 md:table-cell">Tasks</Th>
                <Th className="hidden w-20 text-right xl:table-cell">Bugs</Th>
                <Th className="w-8" aria-label="Priority" />
              </tr>
            </thead>
            <tbody>
              {requirements.map((r) => (
                <Tr key={r.id} onClick={() => navigate(requirementPath(r.id, projectId ?? r.project?.id))}>
                  <Td className="mono-id text-xs whitespace-nowrap text-slate-500">{r.key}</Td>
                  <Td className="max-w-0">
                    <span className="block truncate">{r.title}</span>
                    {(r.module || r.linked_tasks_count) && (
                      <span className="text-xs text-slate-500">
                        {[r.module?.name, r.linked_tasks_count ? `${r.linked_tasks_count} linked` : null].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </Td>
                  {!projectId && <Td className="hidden max-w-44 truncate text-slate-600 lg:table-cell dark:text-slate-400">{r.project?.name}</Td>}
                  <Td>
                    <RequirementStatusBadge status={r.status} />
                  </Td>
                  <Td className="hidden md:table-cell">
                    <Progress done={r.criteria_met} total={r.acceptance_criteria.length} />
                  </Td>
                  <Td className="hidden md:table-cell">
                    <Progress done={r.tasks_done_count ?? 0} total={r.tasks_count ?? 0} />
                  </Td>
                  <Td className="hidden text-right text-xs xl:table-cell">
                    {r.open_issues_count ? (
                      <span className="inline-flex items-center gap-1 text-red-600">
                        <Bug className="size-3" />
                        {r.open_issues_count}
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </Td>
                  <Td>
                    <PriorityIcon priority={r.priority} />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  )
}

function useNewDialog() {
  const [params, setParams] = useSearchParams()
  const open = params.get('new') === '1'
  const setOpen = (value: boolean) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set('new', '1')
        else next.delete('new')
        return next
      },
      { replace: true },
    )
  return [open, setOpen] as const
}

export function RequirementsPage() {
  const { can } = useAuth()
  const [creating, setCreating] = useNewDialog()

  return (
    <Page>
      <PageHeader
        title="Requirements"
        meta="What clients need, agreed before work starts."
        actions={
          can('requirements.create') && (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus /> New requirement
            </Button>
          )
        }
      />
      <RequirementsList />
      <RequirementFormDialog open={creating} onOpenChange={setCreating} />
    </Page>
  )
}

export function ProjectRequirements() {
  const { project } = useProject()
  const [creating, setCreating] = useNewDialog()

  return (
    <>
      {project.abilities['requirements.create'] && (
        <div className="mb-3 flex justify-end">
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> New requirement
          </Button>
        </div>
      )}
      <RequirementsList projectId={project.id} />
      <RequirementFormDialog open={creating} onOpenChange={setCreating} projectId={project.id} />
    </>
  )
}
