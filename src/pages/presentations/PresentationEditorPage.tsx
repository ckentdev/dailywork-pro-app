import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { CanvaButton } from '@/components/presentations/CanvaButton'
import { CanvaPreview } from '@/components/presentations/CanvaPreview'
import { ErrorState } from '@/components/ui/feedback'
import { api } from '@/lib/api'
import { usePageDocumentTitle } from '@/lib/page-meta'
import type { PresentationRecord } from '@/lib/presentation/model'
import type { Resource } from '@/lib/types'

export function PresentationEditorPage() {
  const { presentationId = '' } = useParams()
  const presentation = useQuery({
    queryKey: ['presentation', presentationId],
    queryFn: () => api.get<Resource<PresentationRecord>>(`/presentations/${presentationId}`).then((response) => response.data),
  })
  usePageDocumentTitle(presentation.data?.name ?? 'Canva')

  if (presentation.isLoading) return <p className="p-6 text-sm text-text-muted">Loading the Canva design...</p>
  if (presentation.isError || !presentation.data) return <ErrorState error={presentation.error} />

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] min-h-0 flex-col md:h-[calc(100dvh-3rem)]">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
        <Link to="/presentations/canva" className="text-xs text-text-muted">Canva</Link>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{presentation.data.name}</span>
        <CanvaButton presentationId={presentation.data.id} />
      </header>
      <CanvaPreview presentationId={presentation.data.id} designId={presentation.data.canva_design_id} onAttached={() => void presentation.refetch()} />
    </div>
  )
}
