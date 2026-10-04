import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MessageSquare, Plus, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { ChatMessage, Conversation, Member, Resource } from '@/lib/types'
import { cn, timeAgo } from '@/lib/utils'

export function MessagesPage() {
  const { conversationId } = useParams()
  const selected = Number(conversationId) || null
  const { can } = useAuth()
  const [creating, setCreating] = useState(false)
  const { data, error, refetch } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => api.get<Resource<Conversation[]>>('/conversations').then((r) => r.data),
    refetchInterval: 5000,
  })

  return (
    <Page>
      <PageHeader
        title="Messages"
        meta="Direct, group and project conversations. New messages appear within a few seconds."
        actions={can('communication.send') && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus /> Conversation</Button>}
      />
      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <PageLoader />
      ) : (
        <div className="grid min-h-[28rem] gap-3 md:grid-cols-[16rem_minmax(0,1fr)]">
          <Card className="overflow-hidden">
            {data.length === 0 ? (
              <EmptyState icon={MessageSquare} title="No conversations" hint="Start one with a teammate or a project group." />
            ) : (
              <ul>
                {data.map((conversation) => (
                  <li key={conversation.id}>
                    <Link to={`/messages/${conversation.id}`} className={cn('block border-b border-slate-100 px-3 py-2.5 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900', selected === conversation.id && 'bg-slate-50 dark:bg-slate-900')}>
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{conversation.title || 'Conversation'}</span>
                        {conversation.unread && <span className="size-2 shrink-0 rounded-full bg-accent-500" />}
                      </span>
                      {conversation.latest && <span className="mt-0.5 block truncate text-xs text-slate-500">{conversation.latest.body}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          {selected ? <Thread conversationId={selected} /> : <Card><EmptyState title="Select a conversation" /></Card>}
        </div>
      )}
      {creating && <NewConversation onClose={() => setCreating(false)} />}
    </Page>
  )
}

function Thread({ conversationId }: { conversationId: number }) {
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const [body, setBody] = useState('')
  const { data, error, refetch } = useQuery({
    queryKey: ['messages', conversationId],
    queryFn: () => api.get<Resource<ChatMessage[]>>(`/conversations/${conversationId}/messages`).then((r) => r.data),
    refetchInterval: 5000,
  })

  useEffect(() => {
    void api.post(`/conversations/${conversationId}/read`).then(() => queryClient.invalidateQueries({ queryKey: ['conversations'] }))
  }, [conversationId, data?.length, queryClient])

  const send = useMutation({
    mutationFn: () => api.post(`/conversations/${conversationId}/messages`, { body: body.trim() }),
    onSuccess: () => {
      setBody('')
      void queryClient.invalidateQueries({ queryKey: ['messages', conversationId] })
      void queryClient.invalidateQueries({ queryKey: ['conversations'] })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (!data) return <PageLoader />

  return (
    <Card className="flex min-h-[28rem] flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {data.length === 0 && <p className="text-sm text-slate-500">No messages yet. Mention a task key such as TCC-12 and it links itself.</p>}
        {data.map((message) => (
          <div key={message.id} className={cn('max-w-[80%] rounded px-3 py-2 text-sm', message.mine ? 'ml-auto bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800')}>
            {!message.mine && <p className="mb-0.5 text-xs text-slate-500">{message.author?.name}</p>}
            <p className="whitespace-pre-wrap">{message.body}</p>
            {message.references.length > 0 && (
              <p className="mt-1 flex flex-wrap gap-2 text-xs">
                {message.references.map((reference) => (
                  <Link key={reference.id} to={`/tasks/${reference.id}`} className="underline">{reference.key}</Link>
                ))}
              </p>
            )}
            <p className={cn('mt-1 text-[11px]', message.mine ? 'text-slate-300 dark:text-slate-500' : 'text-slate-400')}>{timeAgo(message.created_at)}</p>
          </div>
        ))}
      </div>
      {can('communication.send') && (
        <form
          className="flex flex-col gap-2 border-t border-slate-200 p-2 dark:border-slate-800"
          onSubmit={(event) => {
            event.preventDefault()
            if (body.trim()) send.mutate()
          }}
        >
          <div className="flex gap-2">
            <Textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message…" className="min-h-0" />
            <Button type="submit" variant="primary" size="icon" aria-label="Send" disabled={!body.trim()} loading={send.isPending}><Send /></Button>
          </div>
        </form>
      )}
    </Card>
  )
}

function NewConversation({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [type, setType] = useState('direct')
  const [title, setTitle] = useState('')
  const [userId, setUserId] = useState('')
  const members = useQuery({
    queryKey: ['members', 'active'],
    queryFn: () => api.get<Resource<Member[]>>('/members', { status: 'active' }).then((r) => r.data),
  })
  const save = useMutation({
    mutationFn: () => api.post<Resource<Conversation>>('/conversations', { type, title: title || null, user_ids: [Number(userId)] }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['conversations'] })
      onClose()
      navigate(`/messages/${result.data.id}`)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="New conversation"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!userId} loading={save.isPending} onClick={() => save.mutate()}>Start</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Type">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="direct">Direct</option>
              <option value="group">Group</option>
              <option value="project">Project</option>
            </Select>
          )}
        </Field>
        {type !== 'direct' && <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>}
        <Field label="With" hint="People in this organization. You are included automatically.">
          {(id) => (
            <Select id={id} value={userId} onChange={(e) => setUserId(e.target.value)}>
              <option value="">Choose a person</option>
              {(members.data ?? []).map((member) => (
                <option key={member.user_id} value={member.user_id}>{member.name}</option>
              ))}
            </Select>
          )}
        </Field>
      </div>
    </Dialog>
  )
}
