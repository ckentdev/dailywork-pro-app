import { Maximize2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Drawer } from '@/components/ui/dialog'
import { TaskDetail, useTask } from './TaskDetail'

/** Task detail as a right-side sheet, driven by the `?task=` URL parameter. */
export function TaskDrawer({ taskId, onClose }: { taskId: number | null; onClose: () => void }) {
  const { data: task } = useTask(taskId)

  return (
    <Drawer
      open={taskId !== null}
      onOpenChange={(open) => !open && onClose()}
      title={task ? `${task.key} ${task.title}` : 'Task'}
      header={
        taskId && (
          <Link to={`/tasks/${taskId}`} className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
            <Maximize2 className="size-3.5" /> Open full page
          </Link>
        )
      }
    >
      {taskId && <TaskDetail taskId={taskId} onDeleted={onClose} />}
    </Drawer>
  )
}
