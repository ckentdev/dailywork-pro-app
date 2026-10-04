import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { StatusBadge, StatusDot } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/form'
import { DropdownMenu, MenuItem } from '@/components/ui/menu'
import { useTaskMutations } from '@/hooks/useTaskMutations'
import { TASK_STATUSES } from '@/lib/constants'
import type { Task, TaskStatus } from '@/lib/types'

/** Inline status change. Choosing "Blocked" asks for a reason first. */
export function TaskStatusMenu({ task, disabled }: { task: Pick<Task, 'id' | 'status' | 'key'>; disabled?: boolean }) {
  const { changeStatus } = useTaskMutations()
  const [blocking, setBlocking] = useState(false)
  const [reason, setReason] = useState('')

  if (disabled) return <StatusBadge status={task.status} />

  const choose = (status: TaskStatus) => {
    if (status === task.status) return
    if (status === 'blocked') {
      setReason('')
      setBlocking(true)
      return
    }
    changeStatus.mutate({ id: task.id, status })
  }

  return (
    <>
      <DropdownMenu
        align="start"
        trigger={
          <button type="button" className="inline-flex items-center gap-0.5 rounded-sm hover:opacity-80" onClick={(event) => event.stopPropagation()} aria-label={`Change status of ${task.key}`}>
            <StatusBadge status={task.status} />
            <ChevronDown className="size-3 text-slate-400" />
          </button>
        }
      >
        {TASK_STATUSES.map((status) => (
          <MenuItem key={status.value} onSelect={() => choose(status.value)} checked={status.value === task.status} icon={<StatusDot status={status.value} />}>
            {status.label}
          </MenuItem>
        ))}
      </DropdownMenu>
      <Dialog
        open={blocking}
        onOpenChange={setBlocking}
        title={`Block ${task.key}`}
        description="Say what's blocking it so the right person can unblock it."
        size="sm"
        footer={
          <>
            <Button onClick={() => setBlocking(false)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={!reason.trim()}
              loading={changeStatus.isPending}
              onClick={() => changeStatus.mutate({ id: task.id, status: 'blocked', blocked_reason: reason.trim() }, { onSuccess: () => setBlocking(false) })}
            >
              Mark blocked
            </Button>
          </>
        }
      >
        <Field label="Reason">{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Waiting for API credentials from client" autoFocus />}</Field>
      </Dialog>
    </>
  )
}
