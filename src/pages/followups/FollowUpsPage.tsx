import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Phone, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, Textarea } from '@/components/ui/form'
import { Segmented } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { FollowUp, Resource } from '@/lib/types'
import { formatDate } from '@/lib/utils'

export function FollowUpsPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') === 'done' ? 'done' : 'open'
  const setStatus = (value: 'open' | 'done') => setParams(value === 'done' ? { status: 'done' } : {}, { replace: true })
  const [creating, setCreating] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['follow-ups', status],
    queryFn: () => api.get<Resource<FollowUp[]>>('/follow-ups', { status }).then((r) => r.data),
  })
  const done = useMutation({
    mutationFn: (id: number) => api.patch(`/follow-ups/${id}`, { status: 'done' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['follow-ups'] }),
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Page>
      <PageHeader title="Follow-ups" meta="Promises to clients that still need a reply" />
      <Toolbar>
        <Segmented value={status} onChange={setStatus} options={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Done' }]} />
        {can('communication.send') && (
          <Button size="sm" variant="primary" className="ml-auto" onClick={() => setCreating(true)}><Plus /> Follow-up</Button>
        )}
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows />
        ) : data.length === 0 ? (
          <EmptyState icon={Phone} title={status === 'open' ? 'No open follow-ups' : 'Nothing completed'} hint="Record what you told a client you would do." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Subject</Th>
                <Th>Client</Th>
                <Th>Due</Th>
                <Th>Owner</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {data.map((item) => (
                <Tr key={item.id}>
                  <Td>
                    <span className="font-medium">{item.subject}</span>
                    {item.notes && <span className="mt-0.5 block text-xs text-slate-500">{item.notes}</span>}
                    {item.task && <Link to={`/tasks/${item.task.id}`} className="text-xs underline">{item.task.key}</Link>}
                  </Td>
                  <Td>{item.client ? <Link to={`/clients/${item.client.id}`}>{item.client.name}</Link> : item.project?.name ?? '—'}</Td>
                  <Td>{item.due_at && overdue(item) ? <Badge tone="danger">{formatDate(item.due_at)}</Badge> : formatDate(item.due_at)}</Td>
                  <Td className="text-slate-500">{item.owner?.name ?? '—'}</Td>
                  <Td className="text-right">
                    {item.status === 'open' && can('communication.send') && (
                      <Button size="sm" onClick={() => done.mutate(item.id)}><Check /> Done</Button>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && <FollowUpDialog onClose={() => setCreating(false)} />}
    </Page>
  )
}

function FollowUpDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [subject, setSubject] = useState('')
  const [notes, setNotes] = useState('')
  const [due, setDue] = useState('')
  const save = useMutation({
    mutationFn: () => api.post('/follow-ups', { subject: subject.trim(), notes: notes || null, due_at: new Date(`${due}T17:00:00`).toISOString() }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['follow-ups'] })
      toast.success('Follow-up added')
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="New follow-up"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!subject.trim() || !due} loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Subject">{(id) => <Input id={id} value={subject} onChange={(e) => setSubject(e.target.value)} autoFocus />}</Field>
        <Field label="Due">{(id) => <Input id={id} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
        <Field label="Notes" optional>{(id) => <Textarea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </div>
    </Dialog>
  )
}

function overdue(item: FollowUp): boolean {
  return item.status === 'open' && !!item.due_at && new Date(item.due_at).getTime() < Date.now()
}
