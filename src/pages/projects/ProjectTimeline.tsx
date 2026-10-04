import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { api } from '@/lib/api'
import type { Resource, TimelineItem } from '@/lib/types'
import { formatDateTime } from '@/lib/utils'
import { useProject } from './ProjectLayout'

export function ProjectTimeline() {
  const { project } = useProject()
  const { data, error, refetch, isLoading } = useQuery({
    queryKey: ['timeline', project.id],
    queryFn: () => api.get<Resource<TimelineItem[]>>(`/projects/${project.id}/timeline`).then((r) => r.data),
  })

  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (isLoading || !data) return <SkeletonRows />
  if (data.length === 0) return <Card><EmptyState title="No timeline yet" hint="Releases, deploys, commits and meetings show up here as they happen." /></Card>

  return (
    <ol className="space-y-2">
      {data.map((item, index) => (
        <li key={`${item.kind}-${item.at}-${index}`} className="flex gap-3">
          <div className="w-36 shrink-0 pt-2 text-xs text-slate-500">{formatDateTime(item.at)}</div>
          <Card className="min-w-0 flex-1 px-3 py-2">
            <div className="flex items-center gap-2">
              <Badge>{item.kind}</Badge>
              {item.link ? <Link to={item.link} className="truncate font-medium hover:underline">{item.title}</Link> : <span className="truncate font-medium">{item.title}</span>}
            </div>
            {item.actor && <p className="mt-0.5 text-xs text-slate-500">{item.actor}</p>}
          </Card>
        </li>
      ))}
    </ol>
  )
}
