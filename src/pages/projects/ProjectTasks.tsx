import { Plus } from 'lucide-react'
import { useUi } from '@/components/layout/ui-context'
import { TaskFilterBar, useTaskFilters, useTaskList } from '@/components/tasks/TaskFilters'
import { TaskTable } from '@/components/tasks/TaskList'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { useProjectMembers } from '@/hooks/useData'
import { useProject } from './ProjectLayout'

export function ProjectTasks() {
  const { project, detail } = useProject()
  const { openNewTask } = useUi()
  const filterState = useTaskFilters()
  const { data: tasks, isLoading, error, refetch } = useTaskList(filterState.filters, { project_id: project.id, embed_subtasks: 1 })
  const { data: members = [] } = useProjectMembers(project.id)
  const assignees = members.filter((m) => m.member).map((m) => ({ value: `${m.member!.type}:${m.member!.id}`, label: m.member!.type === 'ai_agent' ? `${m.member!.name} (AI)` : m.member!.name }))
  const canCreate = Boolean(project.abilities['tasks.create'])

  return (
    <>
      <TaskFilterBar
        {...filterState}
        assignees={assignees}
        modules={detail.modules}
        actions={
          canCreate && (
            <Button variant="primary" size="sm" onClick={() => openNewTask({ project_id: project.id, module_id: filterState.filters.module_id ? Number(filterState.filters.module_id) : undefined })}>
              <Plus /> New task
            </Button>
          )
        }
      />
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !tasks ? (
          <SkeletonRows rows={8} />
        ) : (
          <TaskTable
            tasks={tasks}
            showProject={false}
            emptyTitle={filterState.active ? 'No tasks match these filters' : 'No open tasks in this project'}
            emptyAction={
              canCreate &&
              !filterState.active && (
                <Button size="sm" onClick={() => openNewTask({ project_id: project.id })}>
                  <Plus /> New task
                </Button>
              )
            }
          />
        )}
      </Card>
    </>
  )
}
