import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CommentThread } from '@/components/comments/CommentThread'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Field, Input, Select } from '@/components/ui/form'
import { Page, PageHeader, Table, Td, Th, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import { DOCUMENT_CATEGORIES } from '@/lib/constants'
import type { KnowledgeDocument, Resource } from '@/lib/types'
import { formatDateTime } from '@/lib/utils'

export function DocumentPage() {
  const { documentId } = useParams()
  const id = Number(documentId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirm, setConfirm] = useState(false)
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['document', id],
    queryFn: () => api.get<Resource<KnowledgeDocument>>(`/documents/${id}`).then((r) => r.data),
  })

  const download = useMutation({
    mutationFn: () => api.get<{ url: string }>(`/documents/${id}/download`),
    onSuccess: (result) => window.open(result.url, '_blank', 'noopener'),
    onError: (e) => toast.error(errorMessage(e)),
  })

  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.set('file', file)
      return api.post(`/documents/${id}/versions`, body)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['document', id] })
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
      toast.success('New version uploaded')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const save = useMutation({
    mutationFn: (patch: { title?: string; category?: string; visibility?: string }) => api.patch(`/documents/${id}`, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['document', id] })
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: () => api.delete(`/documents/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['documents'] })
      toast.success('Document deleted')
      navigate('/knowledge')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <Page><ErrorState error={error} onRetry={() => void refetch()} /></Page>

  const versions = data.versions ?? (data.current_version ? [data.current_version] : [])

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Knowledge', to: '/knowledge' }, ...(data.project ? [{ label: data.project.name, to: `/projects/${data.project.id}/files` }] : []), { label: data.title }]}
        title={data.title}
        meta={DOCUMENT_CATEGORIES.find((item) => item.value === data.category)?.label}
        actions={
          <>
            <Button size="sm" variant="primary" loading={download.isPending} onClick={() => download.mutate()}>
              <Download /> Download
            </Button>
            {data.abilities.delete && (
              <Button size="sm" onClick={() => setConfirm(true)}>
                <Trash2 /> Delete
              </Button>
            )}
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Versions" meta={`${versions.length} kept`} />
            <Table>
              <thead>
                <tr>
                  <Th>Version</Th>
                  <Th>File</Th>
                  <Th className="hidden sm:table-cell">Size</Th>
                  <Th className="text-right">Uploaded</Th>
                </tr>
              </thead>
              <tbody>
                {versions.map((version) => (
                  <Tr key={version.id}>
                    <Td>v{version.version}{data.current_version?.id === version.id && <Badge tone="success" className="ml-2">Current</Badge>}</Td>
                    <Td className="max-w-48 truncate">{version.name}</Td>
                    <Td className="hidden text-slate-500 sm:table-cell">{formatBytes(version.size)}</Td>
                    <Td className="text-right text-xs text-slate-500">{formatDateTime(version.uploaded_at)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            {data.abilities.edit && (
              <CardBody>
                <Field label="Upload a new version">
                  {(fieldId) => (
                    <Input
                      id={fieldId}
                      type="file"
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) upload.mutate(file)
                        e.target.value = ''
                      }}
                    />
                  )}
                </Field>
              </CardBody>
            )}
          </Card>
          <Card>
            <CardHeader title="Discussion" />
            <CardBody>
              <CommentThread type="documents" id={data.id} projectId={data.project?.id} />
            </CardBody>
          </Card>
        </div>
        {data.abilities.edit && (
          <Card>
            <CardHeader title="Details" />
            <CardBody className="space-y-3">
              <Field label="Title">{(fieldId) => <Input id={fieldId} defaultValue={data.title} key={data.title} onBlur={(e) => e.target.value !== data.title && save.mutate({ title: e.target.value })} />}</Field>
              <Field label="Category">
                {(fieldId) => (
                  <Select id={fieldId} value={data.category} onChange={(e) => save.mutate({ category: e.target.value })}>
                    {DOCUMENT_CATEGORIES.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </Select>
                )}
              </Field>
              {data.visibility && (
                <Field label="Visibility">
                  {(fieldId) => (
                    <Select id={fieldId} value={data.visibility} onChange={(e) => save.mutate({ visibility: e.target.value })}>
                      <option value="internal">Internal</option>
                      <option value="shared">Shared with client</option>
                    </Select>
                  )}
                </Field>
              )}
            </CardBody>
          </Card>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete ${data.title}?`}
        description="The file and its versions are removed. Comments stay in the activity history."
        confirmLabel="Delete document"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </Page>
  )
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
