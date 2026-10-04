import { useQuery } from '@tanstack/react-query'
import { Bug, MessageSquare, Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { IssueFormDialog } from '@/components/issues/IssueFormDialog'
import { ActorName } from '@/components/ui/avatar'
import { IssueStatusBadge, SeverityBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { SearchInput, Select } from '@/components/ui/form'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api } from '@/lib/api'
import { ENVIRONMENTS, ISSUE_STATUSES, SEVERITIES } from '@/lib/constants'
import type { Issue, Resource } from '@/lib/types'
import { timeAgo } from '@/lib/utils'
import { useProject } from '@/pages/projects/ProjectLayout'

type View = 'open' | 'mine' | 'reported' | 'all'

const envShort: Record<string, string> = { production: 'Prod', staging: 'Staging', development: 'Dev' }

/** Bug list with URL-driven filters, shared by the global page and the project tab. */
function IssuesList({ projectId }: { projectId?: number }) {
  const { session } = useAuth()
  const internal = !session?.is_external
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') ?? 'open') as View
  const status = params.get('status') ?? ''
  const severity = params.get('severity') ?? ''
  const environment = params.get('environment') ?? ''
  const search = params.get('search') ?? ''
  const sort = params.get('sort') ?? 'severity'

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

  const query = {
    project_id: projectId,
    status: status || undefined,
    severity: severity || undefined,
    environment: environment || undefined,
    search: search || undefined,
    sort,
    assignee: view === 'mine' ? 'me' : undefined,
    reporter: view === 'reported' ? 'me' : undefined,
    include_resolved: view === 'all' || view === 'reported' ? 1 : undefined,
  }
  const { data: issues, isLoading, error, refetch } = useQuery({
    queryKey: ['issues', query],
    queryFn: () => api.get<Resource<Issue[]>>('/issues', query).then((r) => r.data),
  })

  const filtered = Boolean(status || severity || environment || search)

  return (
    <>
      <Toolbar>
        <Segmented
          value={view}
          onChange={(value) => setParam('view', value === 'open' ? null : value)}
          options={[
            { value: 'open', label: 'Open' },
            ...(internal ? [{ value: 'mine' as const, label: 'Assigned to me' }] : []),
            { value: 'reported', label: 'Reported by me' },
            { value: 'all', label: 'All' },
          ]}
        />
        <Select className="w-36" value={severity} onChange={(e) => setParam('severity', e.target.value || null)} aria-label="Severity">
          <option value="">Any severity</option>
          {SEVERITIES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select className="w-36" value={status} onChange={(e) => setParam('status', e.target.value || null)} aria-label="Status">
          <option value="">Any open status</option>
          {ISSUE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </Select>
        <Select className="w-40" value={environment} onChange={(e) => setParam('environment', e.target.value || null)} aria-label="Environment">
          <option value="">Any environment</option>
          {ENVIRONMENTS.map((env) => (
            <option key={env.value} value={env.value}>
              {env.label}
            </option>
          ))}
        </Select>
        <SearchInput className="w-56" value={search} onChange={(value) => setParam('search', value || null)} placeholder="Search bugs…" />
        <Select className="ml-auto w-36" value={sort} onChange={(e) => setParam('sort', e.target.value === 'severity' ? null : e.target.value)} aria-label="Sort">
          <option value="severity">Most severe</option>
          <option value="recent">Recently updated</option>
          <option value="oldest">Oldest first</option>
        </Select>
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !issues ? (
          <SkeletonRows rows={8} />
        ) : issues.length === 0 ? (
          <EmptyState icon={Bug} title={filtered ? 'No bugs match these filters' : 'No open bugs'} hint={filtered ? 'Try removing a filter.' : 'Bugs reported by the team, clients or failed test runs appear here.'} />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-28">Key</Th>
                <Th className="w-20">Severity</Th>
                <Th>Title</Th>
                {!projectId && <Th className="hidden lg:table-cell">Project</Th>}
                <Th className="w-32">Status</Th>
                <Th className="hidden w-16 md:table-cell">Env</Th>
                {internal && <Th className="hidden w-36 md:table-cell">Assignee</Th>}
                <Th className="hidden w-24 text-right xl:table-cell">Reported</Th>
              </tr>
            </thead>
            <tbody>
              {issues.map((issue) => (
                <Tr key={issue.id} onClick={() => navigate(`/issues/${issue.id}`)}>
                  <Td className="mono-id text-xs whitespace-nowrap text-slate-500">{issue.key}</Td>
                  <Td>
                    <SeverityBadge severity={issue.severity} />
                  </Td>
                  <Td className="max-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate">{issue.title}</span>
                      {issue.reopen_count > 0 && <span className="shrink-0 text-xs text-red-600">reopened ×{issue.reopen_count}</span>}
                      {Boolean(issue.comments_count) && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-xs text-slate-400">
                          <MessageSquare className="size-3" />
                          {issue.comments_count}
                        </span>
                      )}
                    </div>
                  </Td>
                  {!projectId && <Td className="hidden max-w-44 truncate text-slate-600 lg:table-cell dark:text-slate-400">{issue.project?.name}</Td>}
                  <Td>
                    <IssueStatusBadge status={issue.status} />
                  </Td>
                  <Td className="hidden text-xs text-slate-600 md:table-cell dark:text-slate-400">{envShort[issue.environment]}</Td>
                  {internal && (
                    <Td className="hidden max-w-36 md:table-cell">
                      <ActorName actor={issue.assignee} />
                    </Td>
                  )}
                  <Td className="hidden text-right text-xs whitespace-nowrap text-slate-500 xl:table-cell">{timeAgo(issue.created_at)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {issues && issues.length >= 500 && <p className="mt-2 text-xs text-slate-500">Showing the first 500 bugs. Narrow the filters to see more.</p>}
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

export function IssuesPage() {
  const { can } = useAuth()
  const [creating, setCreating] = useNewDialog()

  return (
    <Page>
      <PageHeader
        title="Issues"
        meta="Bugs and defects across your projects, most severe first."
        actions={
          can('issues.create') && (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus /> Report a bug
            </Button>
          )
        }
      />
      <IssuesList />
      <IssueFormDialog open={creating} onOpenChange={setCreating} />
    </Page>
  )
}

export function ProjectIssues() {
  const { project } = useProject()
  const [creating, setCreating] = useNewDialog()
  const defaults = { projectId: project.id }

  return (
    <>
      {project.abilities['issues.create'] && (
        <div className="mb-3 flex justify-end">
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> Report a bug
          </Button>
        </div>
      )}
      <IssuesList projectId={project.id} />
      <IssueFormDialog open={creating} onOpenChange={setCreating} defaults={defaults} />
    </>
  )
}
