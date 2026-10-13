import { ArrowLeft, Maximize2 } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useUi } from '@/components/layout/ui-context'
import { Drawer } from '@/components/ui/dialog'
import { TaskDetail, useTask } from './TaskDetail'

/** Task detail as a right-side sheet, driven by the `?task=` URL parameter. */
export function TaskDrawer({ taskId, onClose }: { taskId: number | null; onClose: () => void }) {
  const { data: task } = useTask(taskId)
  const { openTask } = useUi()
  const navigate = useNavigate()
  const location = useLocation()
  const parent = task?.id === taskId ? task?.parent : null
  const cameFromParent = parent && (location.state as { fromTask?: number } | null)?.fromTask === parent.id

  const backToParent = () => {
    if (!parent) return
    if (cameFromParent) navigate(-1)
    else openTask(parent.id)
  }

  return (
    <Drawer
      open={taskId !== null}
      onOpenChange={(open) => !open && onClose()}
      title={task ? `${task.key} ${task.title}` : 'Task'}
      header={
        taskId && (
          <div className="flex min-w-0 items-center gap-3">
            {parent && (
              <>
                <button
                  type="button"
                  onClick={backToParent}
                  title={`Back to ${parent.key} ${parent.title}`}
                  className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-text hover:bg-surface-hover"
                >
                  <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
                  <span className="shrink-0">Back to</span>
                  <span className="mono-id truncate">{parent.key}</span>
                </button>
                <span className="h-4 w-px shrink-0 bg-border" aria-hidden />
              </>
            )}
            <Link to={`/tasks/${taskId}`} className="inline-flex shrink-0 items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
              <Maximize2 className="size-3.5" /> Open full page
            </Link>
          </div>
        )
      }
    >
      {taskId && <TaskDetail taskId={taskId} onDeleted={onClose} />}
    </Drawer>
  )
}
