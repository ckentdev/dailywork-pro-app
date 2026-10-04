import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { DiagramWorkspace } from '@/components/diagrams/DiagramWorkspace'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { api } from '@/lib/api'
import type { DiagramRecord } from '@/lib/diagram/types'
import type { Resource } from '@/lib/types'

export function DiagramEditorPage() {
  const { diagramId } = useParams()
  const id = Number(diagramId)
  const query = useQuery({
    queryKey: ['diagram', id],
    queryFn: () => api.get<Resource<DiagramRecord>>(`/diagrams/${id}`).then((r) => r.data),
  })
  const [local, setLocal] = useState<DiagramRecord | null>(null)

  useEffect(() => {
    if (query.data) setLocal(query.data)
  }, [query.data])

  useEffect(() => {
    if (!local?.abilities.edit) return
    const timer = window.setInterval(() => {
      void api.post(`/diagrams/${id}/presence`, { page_id: local.document?.pages[0]?.id ?? null }).catch(() => undefined)
    }, 15000)
    return () => window.clearInterval(timer)
  }, [id, local?.abilities.edit, local?.document?.pages])

  if (query.isLoading || !local) return <PageLoader />
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />

  return <DiagramWorkspace diagram={local} onChange={setLocal} />
}
