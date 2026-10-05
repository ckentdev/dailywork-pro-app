import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'

const EMAIL_TYPES = [
  { key: 'task_assigned', label: 'A task is assigned to me' },
  { key: 'mention', label: 'Someone @mentions me' },
  { key: 'project_member_added', label: "I'm added to a project" },
  { key: 'team_member_added', label: "I'm added to a team" },
  { key: 'issue_assigned', label: 'A bug is assigned to me' },
  { key: 'requirement_proposed', label: 'A requirement needs my approval' },
  { key: 'requirement_approved', label: 'A requirement I wrote is approved' },
  { key: 'requirement_rejected', label: 'Changes are requested on my requirement' },
  { key: 'deployment_failed', label: 'A deployment fails or is rolled back' },
  { key: 'release_published', label: 'A new release is published' },
]

export function NotificationSettings() {
  const { user } = useSession()
  const { refresh } = useAuth()
  const [email, setEmail] = useState(user.notification_preferences.email)
  const [types, setTypes] = useState<Record<string, boolean>>(() => Object.fromEntries(EMAIL_TYPES.map((t) => [t.key, user.notification_preferences.types?.[t.key] ?? true])))

  const save = useMutation({
    mutationFn: () => api.put('/me/notification-preferences', { email, types }),
    onSuccess: async () => {
      await refresh()
      toast.success('Notification preferences saved')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Card>
      <CardHeader title="Notifications" />
      <CardBody className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">In-app notifications are always on. A task assigned to you is also emailed, unless you turn that one off. The other emails follow the inbox switch.</p>
        <label className="flex items-start gap-2.5">
          <Checkbox checked={email} onCheckedChange={setEmail} className="mt-0.5" />
          <span>
            <span className="block font-medium">Email notifications</span>
            <span className="block text-xs text-slate-500">Sent to {user.email}</span>
          </span>
        </label>
        <ul className="ml-6 space-y-2">
          {EMAIL_TYPES.map((type) => {
            const always = type.key === 'task_assigned'
            const enabled = always || email
            return (
              <li key={type.key} className={enabled ? '' : 'pointer-events-none opacity-50'}>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={types[type.key]} disabled={!enabled} onCheckedChange={(checked) => setTypes((t) => ({ ...t, [type.key]: checked }))} />
                  {type.label}
                </label>
              </li>
            )
          })}
        </ul>
        <div className="flex justify-end">
          <Button variant="primary" size="sm" loading={save.isPending} onClick={() => save.mutate()}>
            Save preferences
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}
