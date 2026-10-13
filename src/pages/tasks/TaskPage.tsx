import { useNavigate, useParams } from 'react-router-dom'
import { TaskDetail, useTask } from '@/components/tasks/TaskDetail'
import { Card } from '@/components/ui/card'
import { Page, PageHeader } from '@/components/ui/page'

export function TaskPage() {
  const { taskId } = useParams()
  const id = Number(taskId)
  const navigate = useNavigate()
  const { data: task } = useTask(id)

  return (
    <Page>
      <PageHeader
        className="mb-3"
        title={<span className="sr-only">{task ? `${task.key} ${task.title}` : 'Task'}</span>}
        breadcrumbs={[
          { label: 'Tasks', to: '/tasks' },
          ...(task?.project ? [{ label: task.project.name, to: `/projects/${task.project.id}/tasks` }] : []),
          ...(task?.parent ? [{ label: task.parent.key, to: `/tasks/${task.parent.id}` }] : []),
          { label: task?.key ?? '…' },
        ]}
      />
      <Card>
        <TaskDetail taskId={id} onDeleted={() => navigate(task?.project ? `/projects/${task.project.id}/tasks` : '/tasks')} />
      </Card>
    </Page>
  )
}
