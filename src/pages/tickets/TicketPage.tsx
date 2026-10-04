import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Attachments } from '@/components/files/Attachments'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Select } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { Resource, SupportTicket, Task } from '@/lib/types'
import { formatDateTime, humanize } from '@/lib/utils'

const STATUSES = ['open', 'in_progress', 'waiting', 'resolved', 'closed']

export function TicketPage() {
  const { ticketId } = useParams()
  const id = Number(ticketId)
  const { can } = useAuth()
  const internal = !useSession().is_external
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => api.get<Resource<SupportTicket>>(`/support-tickets/${id}`).then((r) => r.data),
  })
  const update = useMutation({
    mutationFn: (status: string) => api.patch(`/support-tickets/${id}`, { status }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['ticket', id] }),
    onError: (e) => toast.error(errorMessage(e)),
  })
  const createTask = useMutation({
    mutationFn: () => api.post<Resource<Task>>(`/support-tickets/${id}/task`),
    onSuccess: (response) => {
      void queryClient.invalidateQueries({ queryKey: ['ticket', id] })
      toast.success('Task linked')
      navigate(`/tasks/${response.data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Tickets', to: '/tickets' }, { label: data.key }]}
        title={<span className="flex items-center gap-2">{data.key} {data.subject}</span>}
        meta={
          <span>
            {data.project && <Link to={`/projects/${data.project.id}`} className="underline">{data.project.name}</Link>}
            {data.sla_due_at && ` · Response due ${formatDateTime(data.sla_due_at)}`}
          </span>
        }
        actions={internal && can('tasks.create') ? <Button size="sm" disabled={createTask.isPending} onClick={() => createTask.mutate()}>{data.task ? 'Open task' : 'Create task'}</Button> : undefined}
      />
      <Card>
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{humanize(data.priority)}</Badge>
            {internal ? (
              <Select value={data.status} onChange={(e) => update.mutate(e.target.value)} className="w-40">
                {STATUSES.map((status) => <option key={status} value={status}>{humanize(status)}</option>)}
              </Select>
            ) : <Badge>{humanize(data.status)}</Badge>}
            {data.task && <Link to={`/tasks/${data.task.id}`} className="text-sm underline">{data.task.key}</Link>}
          </div>
          <p className="whitespace-pre-wrap text-sm">{data.body}</p>
        </CardBody>
      </Card>
      <Attachments type="support_ticket" id={data.id} />
    </Page>
  )
}
