import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Plus, Rocket, RotateCcw, Server } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { DeployDialog, RollbackDialog } from '@/components/deployments/DeployDialog'
import { ActorName } from '@/components/ui/avatar'
import { Badge, DeploymentStatusBadge, EnvironmentBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { DeployEnvironment, Deployment, EnvironmentKind, InfraServer, RepoDeployment, Resource } from '@/lib/types'
import { cn, formatDuration, timeAgo } from '@/lib/utils'
import { useProject } from '@/pages/projects/ProjectLayout'

function EnvironmentCard({ environment, showProject, canLinkServer, onDeploy, onRollback }: { environment: DeployEnvironment; showProject: boolean; canLinkServer?: boolean; onDeploy: () => void; onRollback: (deployment: Deployment) => void }) {
  const { current, latest } = environment
  const attention = latest && latest.id !== current?.id && ['failed', 'deploying', 'pending'].includes(latest.status) ? latest : null

  return (
    <Card className={cn(environment.kind === 'production' && 'border-slate-300 dark:border-slate-700')}>
      <CardBody className="space-y-3">
        <div className="flex items-center gap-2">
          <EnvironmentBadge kind={environment.kind} name={environment.name} />
          {showProject && <span className="truncate text-xs text-slate-500">{environment.project?.name}</span>}
          {environment.url && (
            <a href={environment.url} target="_blank" rel="noreferrer noopener" className="ml-auto text-slate-400 hover:text-slate-700" aria-label={`Open ${environment.name}`}>
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>
        {current ? (
          <Link to={`/deployments/${current.id}`} className="block">
            <p className="font-mono text-lg font-semibold">{current.label}</p>
            <p className="text-xs text-slate-500">
              {current.rollback_of_id ? 'Rolled back ' : 'Live since '}
              {timeAgo(current.finished_at ?? current.started_at)}
              {current.deployer ? ` · ${current.deployer.name}` : ''}
            </p>
          </Link>
        ) : (
          <p className="text-sm text-slate-400">Nothing live yet</p>
        )}
        {canLinkServer ? <ServerSelect environment={environment} /> : environment.server && <p className="text-xs text-slate-500">Runs on {environment.server.name}</p>}
        {attention && (
          <Link to={`/deployments/${attention.id}`} className="flex items-center gap-2 text-xs">
            <DeploymentStatusBadge status={attention.status} />
            <span className="truncate text-slate-600 dark:text-slate-400">
              {attention.label} {timeAgo(attention.started_at)}
            </span>
          </Link>
        )}
        <div className="flex gap-2">
          {environment.abilities.deploy && (
            <Button size="xs" onClick={onDeploy}>
              <Rocket /> Record deploy
            </Button>
          )}
          {current?.abilities.rollback && (
            <Button size="xs" variant="ghost" onClick={() => onRollback(current)}>
              <RotateCcw /> Roll back
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  )
}

function GithubDeployments({ projectId }: { projectId: number }) {
  const github = useQuery({
    queryKey: ['github', 'deployments', projectId],
    queryFn: () => api.get<{ data: RepoDeployment[]; linked: boolean }>('/github/deployments', { project_id: projectId }).then((response) => response),
    retry: false,
  })
  if (github.error || !github.data?.linked) return null

  return (
    <Card>
      <CardHeader
        title="GitHub deployments"
        meta="From the linked repository"
        actions={
          <Button size="xs" asChild>
            <Link to={`/projects/${projectId}/repository`}>Repository</Link>
          </Button>
        }
      />
      {github.data.data.length === 0 ? (
        <p className="px-4 py-4 text-sm text-slate-500">No GitHub deployments yet. Recorded environments above stay separate.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {github.data.data.map((deployment) => (
            <li key={deployment.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <Badge tone={deployment.status === 'success' ? 'success' : deployment.status === 'failure' || deployment.status === 'error' ? 'danger' : 'info'}>{deployment.status}</Badge>
              <span className="font-medium">{deployment.environment}</span>
              <span className="font-mono text-xs text-slate-500">{deployment.sha.slice(0, 7)}</span>
              <span className="flex-1" />
              {deployment.url && (
                <a href={deployment.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-slate-700" aria-label={`Open ${deployment.environment}`}>
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function DeploymentsOverview({ projectId, canManageEnvironments }: { projectId?: number; canManageEnvironments?: boolean }) {
  const navigate = useNavigate()
  const [deployTo, setDeployTo] = useState<number | null>(null)
  const [rollingBack, setRollingBack] = useState<Deployment | null>(null)
  const [addingEnvironment, setAddingEnvironment] = useState(false)

  const environments = useQuery({
    queryKey: ['environments', projectId ?? 'all'],
    queryFn: () => api.get<Resource<DeployEnvironment[]>>('/environments', { project_id: projectId }).then((r) => r.data),
  })
  const history = useQuery({
    queryKey: ['deployments', projectId ?? 'all'],
    queryFn: () => api.get<Resource<Deployment[]>>('/deployments', { project_id: projectId, limit: 50 }).then((r) => r.data),
  })

  return (
    <div className="space-y-4">
      {environments.error ? (
        <ErrorState error={environments.error} onRetry={() => void environments.refetch()} />
      ) : !environments.data ? (
        <SkeletonRows rows={3} />
      ) : environments.data.length === 0 ? (
        <Card>
          <EmptyState
            icon={Server}
            title="No environments yet"
            hint={projectId ? 'Add staging and production so the team can record what is live where.' : 'Open a project and add its staging and production environments.'}
            action={
              canManageEnvironments && (
                <Button size="sm" onClick={() => setAddingEnvironment(true)}>
                  <Plus /> Add environment
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {environments.data.map((environment) => (
              <EnvironmentCard key={environment.id} environment={environment} showProject={!projectId} canLinkServer={canManageEnvironments} onDeploy={() => setDeployTo(environment.id)} onRollback={setRollingBack} />
            ))}
          </div>
          {canManageEnvironments && (
            <Button size="xs" variant="ghost" className="mt-2" onClick={() => setAddingEnvironment(true)}>
              <Plus /> Add environment
            </Button>
          )}
        </div>
      )}

      {projectId && <GithubDeployments projectId={projectId} />}

      <Card>
        <CardHeader title="History" />
        {history.error ? (
          <ErrorState error={history.error} onRetry={() => void history.refetch()} />
        ) : !history.data ? (
          <SkeletonRows rows={5} />
        ) : history.data.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-slate-400">No deployments recorded yet.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-32">Environment</Th>
                {!projectId && <Th className="hidden md:table-cell">Project</Th>}
                <Th>Build</Th>
                <Th className="w-28">Status</Th>
                <Th className="hidden w-40 md:table-cell">By</Th>
                <Th className="hidden w-20 text-right lg:table-cell">Took</Th>
                <Th className="w-28 text-right">When</Th>
              </tr>
            </thead>
            <tbody>
              {history.data.map((deployment) => (
                <Tr key={deployment.id} onClick={() => navigate(`/deployments/${deployment.id}`)}>
                  <Td>{deployment.environment && <EnvironmentBadge kind={deployment.environment.kind} name={deployment.environment.name} />}</Td>
                  {!projectId && <Td className="hidden max-w-40 truncate text-slate-600 md:table-cell dark:text-slate-400">{deployment.project?.name}</Td>}
                  <Td className="max-w-0">
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-sm">{deployment.label}</span>
                      {deployment.rollback_of_id && <span className="text-xs text-amber-700 dark:text-amber-400">rollback</span>}
                      {deployment.notes && <span className="truncate text-xs text-slate-500">{deployment.notes}</span>}
                    </span>
                  </Td>
                  <Td>
                    <DeploymentStatusBadge status={deployment.status} />
                  </Td>
                  <Td className="hidden max-w-40 md:table-cell">
                    <ActorName actor={deployment.deployer} fallback="—" />
                  </Td>
                  <Td className="hidden text-right text-xs text-slate-500 tabular-nums lg:table-cell">{deployment.duration_seconds !== null ? formatDuration(deployment.duration_seconds) : '—'}</Td>
                  <Td className="text-right text-xs whitespace-nowrap text-slate-500">{timeAgo(deployment.started_at)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {deployTo !== null && <DeployDialog projectId={projectId} environmentId={deployTo} onClose={() => setDeployTo(null)} />}
      {rollingBack && <RollbackDialog deployment={rollingBack} onClose={() => setRollingBack(null)} />}
      {addingEnvironment && projectId && <EnvironmentDialog projectId={projectId} onClose={() => setAddingEnvironment(false)} />}
    </div>
  )
}

function ServerSelect({ environment }: { environment: DeployEnvironment }) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const servers = useQuery({
    queryKey: ['servers'],
    queryFn: () => api.get<Resource<InfraServer[]>>('/servers').then((r) => r.data),
    enabled: can('infrastructure.view'),
  })
  const save = useMutation({
    mutationFn: (serverId: string) => api.patch(`/environments/${environment.id}`, { server_id: serverId ? Number(serverId) : null }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['environments'] }),
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (!can('infrastructure.view')) return environment.server ? <p className="text-xs text-slate-500">Runs on {environment.server.name}</p> : null

  return (
    <Select aria-label="Server" value={environment.server?.id ?? ''} onChange={(e) => save.mutate(e.target.value)} disabled={save.isPending}>
      <option value="">No server</option>
      {(servers.data ?? []).map((server) => (
        <option key={server.id} value={server.id}>{server.name}</option>
      ))}
    </Select>
  )
}

function EnvironmentDialog({ projectId, onClose }: { projectId: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<EnvironmentKind>('staging')
  const [url, setUrl] = useState('')

  const save = useMutation({
    mutationFn: () => api.post('/environments', { project_id: projectId, name: name.trim(), kind, url: url.trim() || null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['environments'] })
      toast.success(`${name} added`)
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add environment"
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} loading={save.isPending} onClick={() => save.mutate()}>
            Add
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Staging" autoFocus />}</Field>
        <Field label="Kind" hint="Production deploys need the deploy permission and pass the QA gate.">
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as EnvironmentKind)}>
              <option value="development">Development</option>
              <option value="staging">Staging</option>
              <option value="production">Production</option>
            </Select>
          )}
        </Field>
        <Field label="URL" optional>
          {(id) => <Input id={id} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://staging.example.com" />}
        </Field>
      </div>
    </Dialog>
  )
}

export function DeploymentsPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const creating = params.get('new') === '1'
  const close = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('new')
        return next
      },
      { replace: true },
    )

  return (
    <Page>
      <PageHeader
        title="Deployments"
        meta="What is live in each environment, and every deploy and rollback."
        actions={
          (can('deployments.create') || can('deployments.deploy')) && (
            <Button variant="primary" size="sm" onClick={() => setParams({ new: '1' }, { replace: true })}>
              <Rocket /> Record deploy
            </Button>
          )
        }
      />
      <DeploymentsOverview />
      {creating && <DeployDialog onClose={close} />}
    </Page>
  )
}

export function ProjectDeployments() {
  const { project } = useProject()
  return <DeploymentsOverview projectId={project.id} canManageEnvironments={Boolean(project.abilities['projects.edit'])} />
}
