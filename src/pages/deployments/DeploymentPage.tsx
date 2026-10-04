import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { invalidateDeployments, RollbackDialog } from '@/components/deployments/DeployDialog'
import { Attachments } from '@/components/files/Attachments'
import { ActorName } from '@/components/ui/avatar'
import { DeploymentStatusBadge, EnvironmentBadge, ReleaseStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { DefinitionList, Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { Deployment, Resource } from '@/lib/types'
import { formatDateTime, formatDuration } from '@/lib/utils'

export function DeploymentPage() {
  const { deploymentId } = useParams()
  const id = Number(deploymentId)
  const queryClient = useQueryClient()
  const [rollingBack, setRollingBack] = useState(false)

  const { data: deployment, isLoading, error, refetch } = useQuery({
    queryKey: ['deployments', 'detail', id],
    queryFn: () => api.get<Resource<Deployment>>(`/deployments/${id}`).then((r) => r.data),
  })

  const complete = useMutation({
    mutationFn: (status: 'successful' | 'failed') => api.post<Resource<Deployment>>(`/deployments/${id}/complete`, { status }),
    onSuccess: ({ data }) => {
      invalidateDeployments(queryClient)
      if (data.status === 'failed') toast.error(`Deployment of ${data.label} marked as failed`)
      else toast.success(`${data.label} is live on ${data.environment?.name}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !deployment) return <ErrorState error={error} onRetry={() => void refetch()} />

  return (
    <Page>
      <PageHeader
        breadcrumbs={[
          { label: 'Deployments', to: '/deployments' },
          ...(deployment.project ? [{ label: deployment.project.name, to: `/projects/${deployment.project.id}/deployments` }] : []),
          { label: `#${deployment.id}` },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{deployment.label}</span>
            <span className="text-slate-400">→</span>
            {deployment.environment?.name}
          </span>
        }
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <DeploymentStatusBadge status={deployment.status} />
            {deployment.rollback_of_id && <span className="text-amber-700 dark:text-amber-400">Rollback</span>}
            <span>{formatDateTime(deployment.started_at)}</span>
          </span>
        }
        actions={
          <>
            {deployment.abilities.complete && (
              <>
                <Button size="sm" variant="primary" loading={complete.isPending && complete.variables === 'successful'} onClick={() => complete.mutate('successful')}>
                  <CheckCircle2 /> Mark live
                </Button>
                <Button size="sm" loading={complete.isPending && complete.variables === 'failed'} onClick={() => complete.mutate('failed')}>
                  <XCircle /> Mark failed
                </Button>
              </>
            )}
            {deployment.abilities.rollback && (
              <Button size="sm" variant="ghost" onClick={() => setRollingBack(true)}>
                <RotateCcw /> Roll back
              </Button>
            )}
          </>
        }
      />

      <div className="space-y-4">
        <Attachments type="deployment" id={deployment.id} />
        <Card>
          <CardBody>
            <DefinitionList
              items={[
                { label: 'Environment', value: deployment.environment ? <EnvironmentBadge kind={deployment.environment.kind} name={deployment.environment.name} /> : '—' },
                {
                  label: 'Release',
                  value: deployment.release ? (
                    <Link to={`/releases/${deployment.release.id}`} className="inline-flex items-center gap-2 hover:underline">
                      <span className="font-mono">v{deployment.release.version}</span>
                      <ReleaseStatusBadge status={deployment.release.status} />
                    </Link>
                  ) : (
                    '—'
                  ),
                },
                ...(deployment.branch ? [{ label: 'Branch', value: <span className="font-mono text-xs">{deployment.branch}</span> }] : []),
                ...(deployment.commit_sha ? [{ label: 'Commit', value: <span className="font-mono text-xs">{deployment.commit_sha}</span> }] : []),
                { label: 'Recorded by', value: <ActorName actor={deployment.deployer} fallback="—" /> },
                { label: 'Started', value: formatDateTime(deployment.started_at) },
                ...(deployment.finished_at ? [{ label: 'Finished', value: `${formatDateTime(deployment.finished_at)}${deployment.duration_seconds !== null ? ` (${formatDuration(deployment.duration_seconds)})` : ''}` }] : []),
                ...(deployment.rollback_of_id ? [{ label: 'Rolled back', value: <Link to={`/deployments/${deployment.rollback_of_id}`} className="hover:underline">Deployment #{deployment.rollback_of_id}</Link> }] : []),
                ...(deployment.gate_override_reason ? [{ label: 'Shipped past QA because', value: <span className="text-amber-700 dark:text-amber-400">{deployment.gate_override_reason}</span> }] : []),
              ]}
            />
          </CardBody>
        </Card>
        {deployment.notes && (
          <Card>
            <CardBody>
              <h2 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Notes</h2>
              <p className="text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-300">{deployment.notes}</p>
            </CardBody>
          </Card>
        )}
      </div>

      {rollingBack && <RollbackDialog deployment={deployment} onClose={() => setRollingBack(false)} />}
    </Page>
  )
}
