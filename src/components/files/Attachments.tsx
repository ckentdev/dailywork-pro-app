import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Paperclip } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardHeader } from '@/components/ui/card'
import { ApiError, api } from '@/lib/api'
import { uploadManagedFile } from '@/lib/file-upload'
import { formatBytes } from '@/lib/utils'
import type { ManagedFile } from './types'

const PRIVATE_TYPES = new Set(['invoice', 'contract', 'proposal'])

export function Attachments({ type, id, title = 'Attachments' }: { type: string; id: number; title?: string }) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const isPrivate = PRIVATE_TYPES.has(type)
  const { data, isLoading } = useQuery({
    queryKey: ['file-links', type, id],
    queryFn: () => api.get<{ data: ManagedFile[] }>('/files/links', { type, id }).then((r) => r.data),
  })

  async function onFile(file: File) {
    setProgress(0)
    try {
      await uploadManagedFile(file, {
        visibility: isPrivate ? 'private' : undefined,
        link: { type, id },
        onProgress: setProgress,
      })
      toast.success('File attached')
      void queryClient.invalidateQueries({ queryKey: ['file-links', type, id] })
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Upload failed')
    } finally {
      setProgress(null)
    }
  }

  const meta = [isPrivate ? 'Private' : null, data?.length ? String(data.length) : null].filter(Boolean).join(' · ')

  return (
    <Card>
      <CardHeader
        className="min-h-0 px-3 py-2"
        title={title}
        meta={meta || undefined}
        actions={(
          <>
            <input ref={input} type="file" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void onFile(file); event.target.value = '' }} />
            <Button size="sm" disabled={progress !== null} onClick={() => input.current?.click()}>
              <Paperclip /> {progress !== null ? `${progress}%` : 'Attach'}
            </Button>
          </>
        )}
      />
      {progress !== null && (
        <div className="h-0.5 bg-surface-hover">
          <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
      )}
      {isLoading ? (
        <p className="px-3 py-4 text-sm text-text-muted">Loading files…</p>
      ) : !data?.length ? (
        <p className="px-3 py-6 text-center text-sm text-text-muted">No files attached.</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.map((file) => (
            <li key={file.id}>
              <Link to={`/files/${file.id}`} className="flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-surface-hover">
                <FileText className="size-4 shrink-0 text-text-muted" />
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                {isPrivate && <span className="shrink-0 text-xs text-text-muted">Private</span>}
                <span className="shrink-0 text-xs text-text-muted tabular-nums">{formatBytes(file.size)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
