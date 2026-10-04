import { useMutation } from '@tanstack/react-query'
import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { Field, Input, Select, TagInput } from '@/components/ui/form'
import { api, ApiError, errorMessage } from '@/lib/api'

const TIMEZONES: string[] = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['UTC']

export function ProfileSettings() {
  const { user } = useSession()
  const { refresh } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({
    first_name: user.first_name ?? '',
    last_name: user.last_name ?? '',
    username: user.username ?? '',
    phone: user.phone ?? '',
    position: user.position ?? '',
    timezone: user.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  })
  const [skills, setSkills] = useState({
    languages: user.skills?.languages ?? [],
    frameworks: user.skills?.frameworks ?? [],
    tools: user.skills?.tools ?? [],
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const save = useMutation({
    mutationFn: () => api.patch('/me', { ...form, username: form.username || null, phone: form.phone || null, position: form.position || null, skills }),
    onSuccess: async () => {
      setErrors({})
      await refresh()
      toast.success('Profile saved')
    },
    onError: (error) => {
      if (error instanceof ApiError && error.isValidation) setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])))
      else toast.error(errorMessage(error))
    },
  })

  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('avatar', file)
      return api.post('/me/avatar', body)
    },
    onSuccess: async () => {
      await refresh()
      toast.success('Photo updated')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Photo" />
        <CardBody className="flex items-center gap-4">
          <Avatar name={user.name} initials={user.initials} src={user.avatar_url} size="xl" />
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) upload.mutate(file)
                e.target.value = ''
              }}
            />
            <Button size="sm" onClick={() => fileRef.current?.click()} loading={upload.isPending}>
              <Upload /> Upload photo
            </Button>
            <p className="mt-1 text-xs text-slate-500">PNG, JPG or WebP, up to 2 MB.</p>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Personal details" />
        <CardBody>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault()
              save.mutate()
            }}
          >
            <Field label="First name" error={errors.first_name}>
              {(id) => <Input id={id} value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} />}
            </Field>
            <Field label="Last name" error={errors.last_name}>
              {(id) => <Input id={id} value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />}
            </Field>
            <Field label="Email" hint="Contact an administrator to change your sign-in email.">
              {(id) => <Input id={id} value={user.email} disabled />}
            </Field>
            <Field label="Username" optional hint="Used for @mentions." error={errors.username}>
              {(id) => <Input id={id} value={form.username} onChange={(e) => set({ username: e.target.value })} />}
            </Field>
            <Field label="Position" optional error={errors.position}>
              {(id) => <Input id={id} value={form.position} onChange={(e) => set({ position: e.target.value })} placeholder="Full-stack developer" />}
            </Field>
            <Field label="Phone" optional error={errors.phone}>
              {(id) => <Input id={id} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />}
            </Field>
            <Field label="Timezone" className="sm:col-span-2" error={errors.timezone}>
              {(id) => (
                <Select id={id} value={form.timezone} onChange={(e) => set({ timezone: e.target.value })}>
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz.replace(/_/g, ' ')}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <fieldset className="grid gap-3 border-t border-slate-100 pt-3 sm:col-span-2 dark:border-slate-800">
              <legend className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Skills</legend>
              <Field label="Languages" optional>
                <TagInput value={skills.languages} onChange={(languages) => setSkills((s) => ({ ...s, languages }))} placeholder="PHP, TypeScript" />
              </Field>
              <Field label="Frameworks" optional>
                <TagInput value={skills.frameworks} onChange={(frameworks) => setSkills((s) => ({ ...s, frameworks }))} placeholder="Laravel, React" />
              </Field>
              <Field label="Tools" optional>
                <TagInput value={skills.tools} onChange={(tools) => setSkills((s) => ({ ...s, tools }))} placeholder="Docker, Git" />
              </Field>
            </fieldset>
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit" variant="primary" size="sm" loading={save.isPending}>
                Save profile
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  )
}
