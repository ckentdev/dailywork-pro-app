import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Lock, Reply } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useSession } from '@/auth/AuthProvider'
import { ActorAvatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { PageLoader } from '@/components/ui/feedback'
import { Textarea } from '@/components/ui/form'
import { useProjectMembers } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import type { Comment, Resource } from '@/lib/types'
import { cn, formatDateTime, timeAgo } from '@/lib/utils'

export type CommentableType = 'tasks' | 'requirements' | 'issues' | 'releases' | 'documents' | 'diagrams' | 'files' | 'presentations'

/** Query key prefix of the parent record (used to refresh its activity feed). */
const recordKey: Record<CommentableType, string> = { tasks: 'task', requirements: 'requirement', issues: 'issue', releases: 'release', documents: 'document', diagrams: 'diagram', files: 'file', presentations: 'presentation' }

interface ThreadTarget {
  type: CommentableType
  id: number
  projectId?: number | null
}

/** Highlights @username mentions. */
function renderBody(body: string): ReactNode[] {
  return body.split(/(@[a-zA-Z0-9_-]+)/g).map((part, index) =>
    part.startsWith('@') ? (
      <span key={index} className="font-medium text-accent-600 dark:text-accent-500">
        {part}
      </span>
    ) : (
      part
    ),
  )
}

export function CommentThread({ type, id, projectId, anchor = null }: ThreadTarget & { anchor?: Record<string, string> | null }) {
  const queryClient = useQueryClient()
  const target = { type, id, projectId }
  const { data: comments = [], isLoading } = useQuery({
    queryKey: ['comments', type, id],
    queryFn: () => api.get<Resource<Comment[]>>(`/${type}/${id}/comments`).then((r) => r.data),
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['comments', type, id] })
    void queryClient.invalidateQueries({ queryKey: [recordKey[type], id, 'activity'] })
  }

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-4">
      {comments.length === 0 && <p className="text-sm text-slate-400">No comments yet. Ask a question or share an update.</p>}
      {comments.map((comment) => (
        <CommentItem key={comment.id} comment={comment} target={target} onChange={refresh} />
      ))}
      <Composer target={target} onPosted={refresh} anchor={anchor} />
    </div>
  )
}

function CommentItem({ comment, target, onChange, isReply = false }: { comment: Comment; target: ThreadTarget; onChange: () => void; isReply?: boolean }) {
  const [replying, setReplying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(comment.body ?? '')

  const save = useMutation({
    mutationFn: () => api.patch(`/comments/${comment.id}`, { body }),
    onSuccess: () => {
      setEditing(false)
      onChange()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })
  const remove = useMutation({ mutationFn: () => api.delete(`/comments/${comment.id}`), onSuccess: onChange, onError: (e) => toast.error(errorMessage(e)) })
  const resolve = useMutation({ mutationFn: () => api.post(`/comments/${comment.id}/resolve`), onSuccess: onChange, onError: (e) => toast.error(errorMessage(e)) })

  return (
    <div className={cn('flex gap-2.5', isReply && 'mt-3')}>
      {comment.author ? <ActorAvatar actor={comment.author} size="sm" /> : <span className="size-6 rounded-full bg-slate-100" />}
      <div className="min-w-0 flex-1">
        <div className={cn('rounded border px-3 py-2', comment.visibility === 'internal' ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900' : 'border-sky-200 bg-sky-50/50 dark:border-sky-900/60 dark:bg-sky-950/20')}>
          <div className="mb-0.5 flex flex-wrap items-center gap-x-2 text-xs">
            <span className="font-medium text-slate-900 dark:text-slate-100">{comment.author?.name ?? 'Deleted user'}</span>
            <time className="text-slate-500" title={formatDateTime(comment.created_at)}>
              {timeAgo(comment.created_at)}
            </time>
            {comment.edited_at && <span className="text-slate-400">edited</span>}
            {comment.visibility === 'shared' ? <span className="text-sky-700 dark:text-sky-400">Visible to client</span> : null}
          </div>
          {comment.is_deleted ? (
            <p className="text-sm text-slate-400 italic">This comment was deleted.</p>
          ) : editing ? (
            <div className="space-y-2">
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} autoFocus />
              <div className="flex justify-end gap-2">
                <Button size="xs" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button size="xs" variant="primary" loading={save.isPending} disabled={!body.trim()} onClick={() => save.mutate()}>
                  Save
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-300">{renderBody(comment.body ?? '')}</p>
          )}
        </div>
        {!comment.is_deleted && !editing && (
          <div className="mt-1 flex gap-3 text-xs text-slate-500">
            {!isReply && (
              <button type="button" className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100" onClick={() => setReplying((v) => !v)}>
                <Reply className="size-3" /> Reply
              </button>
            )}
            {target.type === 'diagrams' && !isReply && (
              <button type="button" className="hover:text-slate-900 dark:hover:text-slate-100" onClick={() => resolve.mutate()}>
                {comment.resolved_at ? 'Reopen' : 'Resolve'}
              </button>
            )}
            {comment.can_edit && (
              <>
                <button type="button" className="hover:text-slate-900 dark:hover:text-slate-100" onClick={() => setEditing(true)}>
                  Edit
                </button>
                <button type="button" className="hover:text-red-600" onClick={() => remove.mutate()}>
                  Delete
                </button>
              </>
            )}
          </div>
        )}
        {comment.replies?.map((reply) => (
          <CommentItem key={reply.id} comment={reply} target={target} onChange={onChange} isReply />
        ))}
        {replying && (
          <div className="mt-3">
            <Composer
              target={target}
              parent={comment}
              onPosted={() => {
                setReplying(false)
                onChange()
              }}
              compact
            />
          </div>
        )}
      </div>
    </div>
  )
}

function Composer({ target, parent, onPosted, compact = false, anchor = null }: { target: ThreadTarget; parent?: Comment; onPosted: () => void; compact?: boolean; anchor?: Record<string, string> | null }) {
  const session = useSession()
  const internal = !session.is_external
  const [body, setBody] = useState('')
  const [shared, setShared] = useState(parent ? parent.visibility === 'shared' : false)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const { data: members = [] } = useProjectMembers(internal ? target.projectId : null)

  const mentionQuery = /(?:^|\s)@([a-zA-Z0-9_-]*)$/.exec(body)?.[1]
  const suggestions =
    mentionQuery !== undefined
      ? members
          .filter((m) => m.member?.type === 'user' && m.member.username)
          .filter((m) => m.member!.username!.toLowerCase().startsWith(mentionQuery.toLowerCase()) || m.member!.name.toLowerCase().includes(mentionQuery.toLowerCase()))
          .slice(0, 5)
      : []

  const post = useMutation({
    mutationFn: () => api.post(`/${target.type}/${target.id}/comments`, { body, parent_id: parent?.id, visibility: shared ? 'shared' : 'internal', anchor: parent ? null : anchor }),
    onSuccess: () => {
      setBody('')
      onPosted()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const insertMention = (username: string) => {
    setBody((value) => value.replace(/@([a-zA-Z0-9_-]*)$/, `@${username} `))
    textarea.current?.focus()
  }

  const parentInternal = parent?.visibility === 'internal'

  return (
    <div className="relative">
      <Textarea
        ref={textarea}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={compact ? 2 : 3}
        placeholder={parent ? 'Write a reply…' : internal ? 'Comment, or @mention a teammate…' : 'Write a comment…'}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && body.trim()) post.mutate()
        }}
      />
      {suggestions.length > 0 && (
        <ul className="absolute bottom-full left-0 z-10 mb-1 w-64 rounded-md border border-slate-200 bg-white p-1 shadow-md dark:border-slate-800 dark:bg-slate-900">
          {suggestions.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => insertMention(m.member!.username!)} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
                <ActorAvatar actor={m.member!} size="xs" />
                <span className="flex-1 truncate">{m.member!.name}</span>
                <span className="text-xs text-slate-400">@{m.member!.username}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        {internal ? (
          <label className={cn('flex items-center gap-1.5 text-xs', parentInternal ? 'text-slate-400' : 'text-slate-600 dark:text-slate-400')}>
            <input type="checkbox" checked={shared} disabled={parentInternal} onChange={(e) => setShared(e.target.checked)} className="accent-accent-600" />
            {shared ? (
              'Visible to client'
            ) : (
              <span className="flex items-center gap-1">
                <Lock className="size-3" /> Internal comment
              </span>
            )}
          </label>
        ) : (
          <span className="text-xs text-slate-500">Visible to the project team</span>
        )}
        <Button size="sm" variant="primary" disabled={!body.trim()} loading={post.isPending} onClick={() => post.mutate()}>
          {parent ? 'Reply' : 'Comment'}
        </Button>
      </div>
    </div>
  )
}
