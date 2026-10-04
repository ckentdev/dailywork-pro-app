import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LifeBuoy, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { useProjectOptions } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import type { Resource, SupportTicket } from '@/lib/types'
import { formatDateTime, humanize } from '@/lib/utils'

export function TicketsPage({ projectId }: { projectId?: number }) {
  const { can } = useAuth()
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['tickets', projectId ?? 'all'],
    queryFn: () => api.get<Resource<SupportTicket[]>>('/support-tickets', projectId ? { project_id: projectId } : undefined).then((r) => r.data),
  })

  const body = (
    <>
      {projectId && can('support.create') && (
        <div className="mb-3 flex justify-end"><Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Ticket</Button></div>
      )}
      <Card>
        {error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows /> : data.length === 0 ? (
          <EmptyState icon={LifeBuoy} title="No tickets" />
        ) : (
          <Table>
            <thead><tr><Th>Ticket</Th><Th>Project</Th><Th>Priority</Th><Th>Status</Th><Th>Response due</Th></tr></thead>
            <tbody>
              {data.map((ticket) => (
                <Tr key={ticket.id}>
                  <Td>
                    <Link to={`/tickets/${ticket.id}`} className="font-medium hover:underline">{ticket.key}</Link>
                    <span className="mt-0.5 block text-xs text-slate-500">{ticket.subject}</span>
                  </Td>
                  <Td>{ticket.project?.name ?? '—'}</Td>
                  <Td>{humanize(ticket.priority)}</Td>
                  <Td><Badge tone={ticket.status === 'open' ? 'warning' : ticket.status === 'resolved' || ticket.status === 'closed' ? 'success' : 'info'}>{humanize(ticket.status)}</Badge></Td>
                  <Td>{ticket.sla_due_at && new Date(ticket.sla_due_at) < new Date() && !['resolved', 'closed'].includes(ticket.status) ? <Badge tone="danger">{formatDateTime(ticket.sla_due_at)}</Badge> : formatDateTime(ticket.sla_due_at)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && <TicketDialog projectId={projectId} onClose={() => setCreating(false)} />}
    </>
  )

  if (projectId) return body

  return (
    <Page>
      <PageHeader
        title="Tickets"
        meta="Support requests. Response time follows the project's active maintenance plan."
        actions={can('support.create') && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Ticket</Button>}
      />
      {body}
    </Page>
  )
}

function TicketDialog({ projectId, onClose }: { projectId?: number; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: projects = [] } = useProjectOptions(!projectId)
  const [project, setProject] = useState(projectId ? String(projectId) : '')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [priority, setPriority] = useState('medium')
  const save = useMutation({
    mutationFn: () => api.post('/support-tickets', { project_id: Number(project), subject: subject.trim(), body: body.trim(), priority }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tickets'] })
      toast.success('Ticket opened')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Open a ticket" footer={<Button variant="primary" disabled={!project || !subject.trim() || !body.trim() || save.isPending} onClick={() => save.mutate()}>Open</Button>}>
      <div className="space-y-3">
        {!projectId && (
          <Field label="Project">
            <Select value={project} onChange={(e) => setProject(e.target.value)}>
              <option value="">Choose a project</option>
              {projects.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Subject"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
        <Field label="Priority">
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
        </Field>
        <Field label="What happened"><Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} /></Field>
      </div>
    </Dialog>
  )
}
