import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { MarkdownBody } from '@/components/diagrams/DiagramEmbed'
import { Button } from '@/components/ui/button'
import { Card, CardBody } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { Resource, WikiEntry } from '@/lib/types'
import { timeAgo } from '@/lib/utils'

export function WikiView() {
  return <EntryView kind="wiki" />
}

export function ArticleView() {
  return <EntryView kind="article" />
}

function EntryView({ kind }: { kind: 'wiki' | 'article' }) {
  const { pageId } = useParams()
  const id = Number(pageId)
  const path = kind === 'wiki' ? 'wiki' : 'articles'
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: [path, id],
    queryFn: () => api.get<Resource<WikiEntry>>(`/${path}/${id}`).then((r) => r.data),
  })

  const save = useMutation({
    mutationFn: (body: { title: string; body_markdown: string; visibility?: string }) => api.patch(`/${path}/${id}`, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [path, id] })
      void queryClient.invalidateQueries({ queryKey: [path] })
      setEditing(false)
      toast.success('Saved')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => api.delete(`/${path}/${id}`),
    onSuccess: () => {
      toast.success('Deleted')
      navigate(kind === 'wiki' ? '/knowledge?tab=wiki' : '/knowledge?tab=articles')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <Page><ErrorState error={error} onRetry={() => void refetch()} /></Page>

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Knowledge', to: kind === 'wiki' ? '/knowledge?tab=wiki' : '/knowledge?tab=articles' }, { label: data.title }]}
        title={data.title}
        meta={`Updated ${timeAgo(data.updated_at)}${data.creator ? ` · ${data.creator.name}` : ''}`}
        actions={
          data.abilities.edit && (
            <>
              <Button size="sm" onClick={() => setEditing((value) => !value)}>{editing ? 'Cancel' : 'Edit'}</Button>
              {data.abilities.delete && <Button size="sm" onClick={() => setConfirm(true)}>Delete</Button>}
            </>
          )
        }
      />
      <Card>
        <CardBody>
          {editing ? (
            <Editor entry={data} saving={save.isPending} onSave={(body) => save.mutate(body)} />
          ) : (
            <MarkdownBody source={data.body_markdown ?? ''} />
          )}
        </CardBody>
      </Card>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title={`Delete ${data.title}?`} description="The page is removed from the knowledge base." confirmLabel="Delete" loading={remove.isPending} onConfirm={() => remove.mutate()} />
    </Page>
  )
}

function Editor({ entry, saving, onSave }: { entry: WikiEntry; saving: boolean; onSave: (body: { title: string; body_markdown: string; visibility?: string }) => void }) {
  const [title, setTitle] = useState(entry.title)
  const [body, setBody] = useState(entry.body_markdown ?? '')
  const [visibility, setVisibility] = useState(entry.visibility ?? 'internal')

  return (
    <div className="space-y-3">
      <Field label="Title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      {entry.visibility && (
        <Field label="Visibility">
          {(id) => (
            <Select id={id} value={visibility} onChange={(e) => setVisibility(e.target.value as 'internal' | 'shared')}>
              <option value="internal">Internal</option>
              <option value="shared">Shared with client</option>
            </Select>
          )}
        </Field>
      )}
      <Field label="Body" hint="A line [[diagram:12]] embeds that diagram. [[diagram:12@3]] pins a version.">
        {(id) => <Textarea id={id} rows={14} value={body} onChange={(e) => setBody(e.target.value)} />}
      </Field>
      <Button size="sm" onClick={() => setBody((value) => `${value.trim()}\n[[diagram:]]\n`)}>Insert diagram</Button>
      <Button variant="primary" disabled={!title.trim() || !body.trim()} loading={saving} onClick={() => onSave({ title: title.trim(), body_markdown: body, visibility: entry.visibility ? visibility : undefined })}>
        Save
      </Button>
    </div>
  )
}
