import { Plus } from 'lucide-react'
import { useAuth } from '@/auth/AuthProvider'
import { useUi } from '@/components/layout/ui-context'
import { TaskFilterBar, useTaskFilters, useTaskList } from '@/components/tasks/TaskFilters'
import { TaskTable } from '@/components/tasks/TaskList'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Page, PageHeader } from '@/components/ui/page'
import { useAiAgents, useClientOptions, useMemberOptions } from '@/hooks/useData'

export function TasksPage() {
  const { can, session } = useAuth()
  const { openNewTask } = useUi()
  const filterState = useTaskFilters()
  const { data: tasks, isLoading, error, refetch, isFetching } = useTaskList(filterState.filters, { limit: 300 })
  const { data: members = [] } = useMemberOptions()
  const { data: agents = [] } = useAiAgents()
  const { data: clients = [] } = useClientOptions()
  const internal = !session?.is_external

  const assignees = [
    ...members.filter((m) => !m.role?.is_external).map((m) => ({ value: `user:${m.user_id}`, label: m.name })),
    ...(internal ? agents.map((a) => ({ value: `ai_agent:${a.id}`, label: `${a.name} (AI)` })) : []),
  ]

  const title = filterState.filters.assignee === 'me' ? 'My tasks' : 'Tasks'

  return (
    <Page>
      <PageHeader
        title={title}
        meta={tasks ? `${tasks.length} task${tasks.length === 1 ? '' : 's'}${isFetching ? '…' : ''}` : undefined}
        actions={
          internal &&
          can('tasks.create') && (
            <Button variant="primary" size="sm" onClick={() => openNewTask()}>
              <Plus /> New task
            </Button>
          )
        }
      />
      <TaskFilterBar {...filterState} assignees={assignees} clients={internal ? clients : undefined} />
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !tasks ? (
          <SkeletonRows rows={10} />
        ) : (
          <TaskTable
            tasks={tasks}
            emptyTitle={filterState.active ? 'No tasks match these filters' : 'No open tasks'}
            emptyHint={filterState.active ? 'Try removing a filter or include done tasks.' : 'Tasks assigned to you and your projects appear here.'}
          />
        )}
      </Card>
      {tasks && tasks.length >= 300 && <p className="mt-2 text-xs text-slate-500">Showing the first 300 tasks. Narrow the filters to see more.</p>}
    </Page>
  )
}
