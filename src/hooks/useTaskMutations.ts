import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, errorMessage } from '@/lib/api'
import type { Resource, Task, TaskStatus } from '@/lib/types'

const RELATED = [['tasks'], ['project'], ['dashboard'], ['my-day'], ['timer']]

export function useTaskMutations() {
  const queryClient = useQueryClient()

  const refresh = (task?: Task) => {
    if (task) queryClient.setQueryData(['task', task.id], { data: task })
    for (const key of RELATED) void queryClient.invalidateQueries({ queryKey: key })
    if (task?.parent) void queryClient.invalidateQueries({ queryKey: ['task', task.parent.id] })
  }

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Record<string, unknown> }) => api.patch<Resource<Task>>(`/tasks/${id}`, patch).then((r) => r.data),
    onSuccess: (task) => refresh(task),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const changeStatus = useMutation({
    mutationFn: ({ id, status, blocked_reason, position }: { id: number; status: TaskStatus; blocked_reason?: string; position?: number }) =>
      api.patch<Resource<Task>>(`/tasks/${id}/status`, { status, blocked_reason, position }).then((r) => r.data),
    onSuccess: (task) => refresh(task),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (id: number) => api.delete(`/tasks/${id}`),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: ['task', id] })
      refresh()
      toast.success('Task deleted')
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return { update, changeStatus, remove, refresh }
}
