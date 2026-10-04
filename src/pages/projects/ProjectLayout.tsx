import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom'
import { Badge, ProjectStatusBadge } from '@/components/ui/badge'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Page, PageHeader } from '@/components/ui/page'
import { api } from '@/lib/api'
import type { Project, ProjectDetail } from '@/lib/types'
import { timeAgo } from '@/lib/utils'

const MENU_TITLES: Record<string, string> = {
  tasks: 'Tasks',
  board: 'Board',
  requirements: 'Requirements',
  timeline: 'Timeline',
  repository: 'Repository',
  modules: 'Modules',
  diagrams: 'Diagrams',
  releases: 'Releases',
  deployments: 'Deployments',
  issues: 'Issues',
  qa: 'QA & Testing',
  files: 'Files',
  docs: 'Docs',
  members: 'Members',
  calendar: 'Calendar',
  activity: 'Activity',
  time: 'Time',
  billing: 'Billing',
  tickets: 'Tickets',
}

export interface ProjectContext {
  detail: ProjectDetail
  project: Project
}

export function useProject(): ProjectContext {
  return useOutletContext<ProjectContext>()
}

export function useProjectDetail(projectId: number) {
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: () => api.get<ProjectDetail>(`/projects/${projectId}`),
  })
}

export function ProjectLayout() {
  const { projectId } = useParams()
  const id = Number(projectId)
  const location = useLocation()
  const { data, isLoading, error, refetch } = useProjectDetail(id)

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const project = data.data
  const section = location.pathname.replace(`/projects/${id}`, '').split('/').filter(Boolean)[0] ?? ''
  const menuTitle = MENU_TITLES[section] ?? 'Overview'

  return (
    <Page className="py-3 md:py-4">
      <PageHeader
        compact
        title={
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate">{menuTitle}</span>
            <ProjectStatusBadge status={project.status} />
            {project.awaiting_client_since && <Badge tone="warning">Waiting on client · {timeAgo(project.awaiting_client_since)}</Badge>}
          </span>
        }
      />

      {project.status === 'archived' && (
        <p className="mb-3 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          This project is archived. History is kept; restore it to continue work. <Link to="/projects?status=archived" className="underline">See archived projects</Link>
        </p>
      )}

      <Outlet context={{ detail: data, project } satisfies ProjectContext} />
    </Page>
  )
}
