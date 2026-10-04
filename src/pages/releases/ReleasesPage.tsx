import { useQuery } from '@tanstack/react-query'
import { Plus, Tag } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { ChangelogView } from '@/components/releases/Changelog'
import { NewReleaseDialog } from '@/components/releases/ReleaseDialogs'
import { ReleaseStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api } from '@/lib/api'
import type { Release, Resource } from '@/lib/types'
import { formatDate, timeAgo } from '@/lib/utils'
import { useProject } from '@/pages/projects/ProjectLayout'

type Filter = 'all' | 'draft' | 'released'

function ReleasesTable({ projectId }: { projectId?: number }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('status') ?? 'all') as Filter
  const query = { project_id: projectId, status: filter === 'all' ? undefined : filter }
  const { data, error, refetch } = useQuery({
    queryKey: ['releases', query],
    queryFn: () => api.get<Resource<Release[]>>('/releases', query).then((r) => r.data),
  })

  return (
    <>
      <Toolbar>
        <Segmented
          value={filter}
          onChange={(value) =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current)
                if (value === 'all') next.delete('status')
                else next.set('status', value)
                return next
              },
              { replace: true },
            )
          }
          options={[
            { value: 'all', label: 'All' },
            { value: 'draft', label: 'Drafts' },
            { value: 'released', label: 'Released' },
          ]}
        />
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <SkeletonRows rows={5} />
        ) : data.length === 0 ? (
          <EmptyState icon={Tag} title="No releases yet" hint="Draft a release to collect finished tasks and fixed bugs into a changelog." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-28">Version</Th>
                <Th>Title</Th>
                {!projectId && <Th className="hidden md:table-cell">Project</Th>}
                <Th className="w-24">Status</Th>
                <Th className="w-20 text-right">Changes</Th>
                <Th className="w-32 text-right">Released</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((release) => (
                <Tr key={release.id} onClick={() => navigate(`/releases/${release.id}`)}>
                  <Td className="font-mono text-sm">v{release.version}</Td>
                  <Td className="max-w-0 truncate">{release.title ?? <span className="text-slate-400">Untitled</span>}</Td>
                  {!projectId && <Td className="hidden max-w-44 truncate text-slate-600 md:table-cell dark:text-slate-400">{release.project?.name}</Td>}
                  <Td>
                    <ReleaseStatusBadge status={release.status} />
                  </Td>
                  <Td className="text-right tabular-nums">{release.entries_count ?? 0}</Td>
                  <Td className="text-right text-xs whitespace-nowrap text-slate-500">{release.released_at ? formatDate(release.released_at, { month: 'short', day: 'numeric', year: 'numeric' }) : `Drafted ${timeAgo(release.created_at)}`}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  )
}

/** Client view: published releases with their shared changes, newest first. */
function WhatsNew({ projectId }: { projectId?: number }) {
  const { data, error, refetch } = useQuery({
    queryKey: ['releases', 'whats-new', projectId ?? 'all'],
    queryFn: () => api.get<Resource<Release[]>>('/releases', { project_id: projectId, with_entries: 1 }).then((r) => r.data),
  })

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (!data) return <SkeletonRows rows={4} />
  if (data.length === 0) return <EmptyState icon={Tag} title="Nothing released yet" hint="Release notes appear here as soon as the team ships an update." />

  return (
    <div className="space-y-4">
      {data.map((release) => (
        <Card key={release.id}>
          <CardBody className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Link to={`/releases/${release.id}`} className="font-mono text-sm font-semibold hover:underline">
                v{release.version}
              </Link>
              {release.title && <h2 className="font-semibold">{release.title}</h2>}
              <span className="text-xs text-slate-500">
                {!projectId && release.project ? `${release.project.name} · ` : ''}
                {formatDate(release.released_at, { month: 'long', day: 'numeric', year: 'numeric' })}
              </span>
            </div>
            {release.notes && <p className="text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-400">{release.notes}</p>}
            <ChangelogView entries={release.entries ?? []} />
          </CardBody>
        </Card>
      ))}
    </div>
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

export function ReleasesPage() {
  const { can, session } = useAuth()
  const [creating, setCreating] = useNewDialog()
  const external = Boolean(session?.is_external)

  return (
    <Page>
      <PageHeader
        title={external ? "What's new" : 'Releases'}
        meta={external ? 'Updates shipped to your projects.' : 'Versioned changelogs, the QA gate and what shipped where.'}
        actions={
          !external &&
          can('deployments.create') && (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus /> New release
            </Button>
          )
        }
      />
      {external ? <WhatsNew /> : <ReleasesTable />}
      {creating && !external && <NewReleaseDialog onClose={() => setCreating(false)} />}
    </Page>
  )
}

export function ProjectReleases() {
  const { project } = useProject()
  const { session } = useAuth()
  const [creating, setCreating] = useNewDialog()

  if (session?.is_external) return <WhatsNew projectId={project.id} />

  return (
    <>
      {project.abilities['deployments.create'] && (
        <div className="mb-3 flex justify-end">
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus /> New release
          </Button>
        </div>
      )}
      <ReleasesTable projectId={project.id} />
      {creating && <NewReleaseDialog projectId={project.id} onClose={() => setCreating(false)} />}
    </>
  )
}
