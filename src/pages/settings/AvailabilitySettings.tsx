import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { WorkingHoursEditor } from '@/pages/auth/OnboardingPage'
import { api, errorMessage } from '@/lib/api'
import { AVAILABILITY, WEEKDAYS } from '@/lib/constants'
import type { Availability, WorkingDay } from '@/lib/types'
import { cn } from '@/lib/utils'

function defaultHours(): Record<string, WorkingDay> {
  return Object.fromEntries(WEEKDAYS.map((day, i) => [day, { enabled: i < 5, start: '09:00', end: '17:00' }]))
}

export function AvailabilitySettings() {
  const { user } = useSession()
  const { refresh } = useAuth()
  const [hours, setHours] = useState<Record<string, WorkingDay>>(() => ({ ...defaultHours(), ...(user.working_hours ?? {}) }))

  const update = useMutation({
    mutationFn: (patch: Record<string, unknown>) => api.patch('/me', patch),
    onSuccess: async () => {
      await refresh()
      toast.success('Saved')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const weeklyHours = Object.values(hours).reduce((sum, day) => {
    if (!day.enabled || !day.start || !day.end) return sum
    const [sh, sm] = day.start.split(':').map(Number)
    const [eh, em] = day.end.split(':').map(Number)
    return sum + Math.max(0, eh * 60 + em - (sh * 60 + sm)) / 60
  }, 0)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Current status" meta="shown next to your name" />
        <CardBody className="flex flex-wrap gap-2">
          {AVAILABILITY.map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={update.isPending}
              onClick={() => update.mutate({ availability: option.value satisfies Availability })}
              className={cn(
                'inline-flex h-8 items-center gap-2 rounded border px-3 text-sm',
                user.availability === option.value ? 'border-slate-900 bg-slate-50 font-medium dark:border-slate-100 dark:bg-slate-800' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60',
              )}
            >
              <span className={cn('size-2 rounded-full', option.dot)} />
              {option.label}
            </button>
          ))}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Working hours" meta={`${Math.round(weeklyHours * 10) / 10}h per week`} />
        <CardBody className="space-y-3">
          <WorkingHoursEditor value={hours} onChange={setHours} />
          <p className="text-xs text-slate-500">Teammates see these hours on your profile. Times are in your timezone ({user.timezone ?? 'not set'}).</p>
          <div className="flex justify-end">
            <Button variant="primary" size="sm" loading={update.isPending} onClick={() => update.mutate({ working_hours: hours })}>
              Save working hours
            </Button>
          </div>
        </CardBody>
      </Card>
    </div>
  )
}
