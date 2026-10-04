import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { Card } from '@/components/ui/card'
import { ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Segmented } from '@/components/ui/menu'
import { api } from '@/lib/api'
import type { Activity, Resource } from '@/lib/types'
import { useProject } from './ProjectLayout'

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'task', label: 'Tasks' },
  { value: 'comment', label: 'Comments' },
  { value: 'project', label: 'Project' },
  { value: 'time', label: 'Time' },
] as const

type Filter = (typeof FILTERS)[number]['value']

export function ProjectActivity() {
  const { project } = useProject()
  const [event, setEvent] = useState<Filter>('')
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['project', project.id, 'activity', event],
    queryFn: () => api.get<Resource<Activity[]>>(`/projects/${project.id}/activity`, { event }).then((r) => r.data),
  })

  return (
    <>
      <div className="mb-3 flex items-center justify-between">
        <Segmented value={event} onChange={setEvent} options={FILTERS.map((f) => ({ value: f.value, label: f.label }))} />
        <span className="text-xs text-slate-500">Latest 100 events</span>
      </div>
      <Card>{error ? <ErrorState error={error} onRetry={() => void refetch()} /> : isLoading || !data ? <SkeletonRows rows={8} /> : <ActivityFeed items={data} showProject={false} />}</Card>
    </>
  )
}
