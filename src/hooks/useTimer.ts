import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { api, errorMessage } from '@/lib/api'
import type { TimerState } from '@/lib/types'

export const TIMER_KEY = ['timer'] as const

/** Keys whose data depends on the timer (task status, logged time). */
const RELATED = [['my-day'], ['dashboard'], ['tasks'], ['task'], ['time-entries']]

export function useTimer() {
  const { session } = useAuth()
  const queryClient = useQueryClient()
  const enabled = Boolean(session?.current_organization) && !session?.is_external

  const query = useQuery({
    queryKey: TIMER_KEY,
    queryFn: () => api.get<TimerState>('/timer'),
    enabled,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  })

  const mutation = useMutation({
    mutationFn: ({ action, body }: { action: 'start' | 'pause' | 'resume' | 'stop'; body?: Record<string, unknown> }) =>
      api.post<TimerState>(`/timer/${action}`, body),
    onSuccess: (state) => {
      queryClient.setQueryData(TIMER_KEY, state)
      for (const key of RELATED) void queryClient.invalidateQueries({ queryKey: key })
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return {
    state: query.data,
    running: query.data?.running ?? null,
    isLoading: query.isLoading,
    isPending: mutation.isPending,
    start: (payload: { task_id?: number; project_id?: number; description?: string }) => mutation.mutateAsync({ action: 'start', body: payload }),
    pause: () => mutation.mutateAsync({ action: 'pause' }),
    resume: () => mutation.mutateAsync({ action: 'resume' }),
    stop: () => mutation.mutateAsync({ action: 'stop' }),
  }
}

/** Seconds elapsed since an ISO timestamp, ticking every second. */
export function useElapsed(startedAt: string | null | undefined, base = 0): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!startedAt) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [startedAt])
  if (!startedAt) return base
  return Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000)) + base
}
