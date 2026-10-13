import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AtSign, Bell, Briefcase, Camera, Clock, Code2, FolderKanban, Globe, Hand, Languages, Phone, ShieldCheck, User, Wrench, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { SESSION_KEY, useSession } from '@/auth/AuthProvider'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { ProjectStatusBadge } from '@/components/ui/badge'
import { Checkbox, Field, Input, Select, TagInput } from '@/components/ui/form'
import { api, ApiError, errorMessage } from '@/lib/api'
import { WEEKDAYS } from '@/lib/constants'
import type { Profile, Project, Resource, Session, WorkingDay } from '@/lib/types'
import { usePageDocumentTitle } from '@/lib/page-meta'
import { cn } from '@/lib/utils'

type StepKey = 'welcome' | 'profile' | 'photo' | 'skills' | 'hours' | 'notifications' | 'security' | 'workspace'

const ALL_STEPS: { key: StepKey; label: string; short: string; icon: LucideIcon; internalOnly?: boolean }[] = [
  { key: 'welcome', label: 'Welcome', short: 'Welcome', icon: Hand },
  { key: 'profile', label: 'Profile', short: 'Profile', icon: User },
  { key: 'photo', label: 'Photo', short: 'Photo', icon: Camera },
  { key: 'skills', label: 'Skills', short: 'Skills', icon: Code2, internalOnly: true },
  { key: 'hours', label: 'Working hours', short: 'Hours', icon: Clock, internalOnly: true },
  { key: 'notifications', label: 'Notifications', short: 'Alerts', icon: Bell },
  { key: 'security', label: 'Security', short: 'Security', icon: ShieldCheck },
  { key: 'workspace', label: 'Your work', short: 'Work', icon: FolderKanban },
]

function defaultHours(existing: Profile['working_hours']): Record<string, WorkingDay> {
  return Object.fromEntries(
    WEEKDAYS.map((day, index) => [day, existing?.[day] ?? { enabled: index < 5, start: index < 5 ? '09:00' : null, end: index < 5 ? '18:00' : null }]),
  )
}

export function OnboardingPage() {
  const session = useSession()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const user = session.user
  const steps = ALL_STEPS.filter((step) => !(step.internalOnly && session.is_external))
  const [index, setIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const [profile, setProfile] = useState({
    first_name: user.first_name ?? '',
    last_name: user.last_name ?? '',
    username: user.username ?? '',
    position: user.position ?? '',
    phone: user.phone ?? '',
  })
  const [skills, setSkills] = useState({ languages: user.skills?.languages ?? [], frameworks: user.skills?.frameworks ?? [], tools: user.skills?.tools ?? [] })
  const [timezone, setTimezone] = useState(user.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [hours, setHours] = useState(defaultHours(user.working_hours))
  const [emailNotifications, setEmailNotifications] = useState(user.notification_preferences.email)
  const fileRef = useRef<HTMLInputElement>(null)

  const step = steps[index]
  usePageDocumentTitle(step?.label ?? 'Welcome')

  const updateSession = (next: Profile) => queryClient.setQueryData<Session | null>(SESSION_KEY, (current) => (current ? { ...current, user: next } : current))

  const saveStep = async (): Promise<boolean> => {
    setErrors({})
    try {
      if (step.key === 'profile') {
        const { user: next } = await api.patch<{ user: Profile }>('/me', { ...profile, username: profile.username || null })
        updateSession(next)
      } else if (step.key === 'skills') {
        const { user: next } = await api.patch<{ user: Profile }>('/me', { skills })
        updateSession(next)
      } else if (step.key === 'hours') {
        const { user: next } = await api.patch<{ user: Profile }>('/me', { timezone, working_hours: hours })
        updateSession(next)
      } else if (step.key === 'notifications') {
        const { user: next } = await api.put<{ user: Profile }>('/me/notification-preferences', { email: emailNotifications, types: user.notification_preferences.types ?? {} })
        updateSession(next)
      }
      return true
    } catch (error) {
      if (error instanceof ApiError && error.isValidation) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([key, messages]) => [key.split('.')[0], messages[0]])))
      } else {
        toast.error(errorMessage(error))
      }
      return false
    }
  }

  const next = async () => {
    setSaving(true)
    const ok = await saveStep()
    setSaving(false)
    if (!ok) return
    if (index < steps.length - 1) {
      setIndex(index + 1)
      return
    }
    setSaving(true)
    try {
      const { user: done } = await api.post<{ user: Profile }>('/me/onboarding')
      updateSession(done)
      navigate(session.is_external ? '/' : '/my-day', { replace: true })
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const uploadAvatar = async (file: File) => {
    const body = new FormData()
    body.append('avatar', file)
    try {
      const { user: next } = await api.post<{ user: Profile }>('/me/avatar', body)
      updateSession(next)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex justify-center px-4 py-5">
        <span className="inline-flex items-center gap-2 font-semibold">
          <img src="/brand/dailywork-logo.svg" alt="Dailywork" className="h-7 w-auto dark:hidden" />
          <img src="/brand/dailywork-logo-dark.svg" alt="" className="hidden h-7 w-auto dark:block" />
        </span>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-8">
        <OnboardingStepper steps={steps} index={index} onSelect={setIndex} />

        <section className="mt-6 flex min-h-0 flex-1 flex-col rounded-lg border border-border bg-surface p-4 sm:min-h-[28rem] sm:p-6">
          <div className="flex-1 text-base leading-relaxed [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_label]:text-base">
          <StepMark icon={step.icon} />
          {step.key === 'welcome' && (
            <div className="mx-auto max-w-lg text-center">
              <h1 className="text-lg font-semibold">Welcome to {session.current_organization?.name}</h1>
              <p className="mt-2 text-slate-600 dark:text-slate-400">
                You've joined as <strong>{session.membership?.role.name}</strong>. A few quick steps set up your profile so teammates know who you are and when you're available.
              </p>
              <p className="mt-3 text-slate-600 dark:text-slate-400">You can change everything later in Settings.</p>
            </div>
          )}

          {step.key === 'profile' && (
            <div className="mx-auto max-w-lg space-y-3 text-left">
              <h1 className="text-center text-lg font-semibold">Your profile</h1>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="First name" error={errors.first_name}>
                  {(id) => <IconInput id={id} icon={User} value={profile.first_name} onChange={(e) => setProfile({ ...profile, first_name: e.target.value })} />}
                </Field>
                <Field label="Last name" error={errors.last_name}>
                  {(id) => <IconInput id={id} icon={User} value={profile.last_name} onChange={(e) => setProfile({ ...profile, last_name: e.target.value })} />}
                </Field>
                <Field label="Username" error={errors.username} hint="Used for @mentions in comments.">
                  {(id) => <IconInput id={id} icon={AtSign} value={profile.username} onChange={(e) => setProfile({ ...profile, username: e.target.value.toLowerCase() })} placeholder="kent" />}
                </Field>
                <Field label="Position" optional error={errors.position}>
                  {(id) => <IconInput id={id} icon={Briefcase} value={profile.position} onChange={(e) => setProfile({ ...profile, position: e.target.value })} placeholder="Full-stack developer" />}
                </Field>
                <Field label="Phone" optional error={errors.phone} className="sm:col-span-2">
                  {(id) => <IconInput id={id} icon={Phone} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />}
                </Field>
              </div>
            </div>
          )}

          {step.key === 'photo' && (
            <div className="mx-auto flex max-w-lg flex-col items-center space-y-4 text-center">
              <h1 className="text-lg font-semibold">Profile photo</h1>
              <div className="flex flex-col items-center gap-4 sm:flex-row sm:text-left">
                <Avatar name={user.name} initials={user.initials} src={user.avatar_url} size="xl" />
                <div className="space-y-1">
                  <Button onClick={() => fileRef.current?.click()}>{user.avatar_url ? 'Change photo' : 'Upload photo'}</Button>
                  <p className="text-base text-slate-500">JPG, PNG or WebP, up to 2 MB. Optional.</p>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (file) void uploadAvatar(file)
                    event.target.value = ''
                  }}
                />
              </div>
            </div>
          )}

          {step.key === 'skills' && (
            <div className="mx-auto max-w-lg space-y-3 text-left">
              <h1 className="text-center text-lg font-semibold">Skills</h1>
              <p className="text-center text-slate-500">Helps project leads assign the right work. Press Enter after each item.</p>
              <Field label="Languages">{() => <TagInput icon={Languages} value={skills.languages} onChange={(v) => setSkills({ ...skills, languages: v })} placeholder="PHP, TypeScript" />}</Field>
              <Field label="Frameworks">{() => <TagInput icon={Code2} value={skills.frameworks} onChange={(v) => setSkills({ ...skills, frameworks: v })} placeholder="Laravel, React" />}</Field>
              <Field label="Tools">{() => <TagInput icon={Wrench} value={skills.tools} onChange={(v) => setSkills({ ...skills, tools: v })} placeholder="Docker, Git" />}</Field>
            </div>
          )}

          {step.key === 'hours' && (
            <div className="space-y-3 text-left">
              <h1 className="text-center text-lg font-semibold">Working hours</h1>
              <Field label="Timezone" error={errors.timezone}>
                {(id) => (
                  <div className="relative">
                    <Globe className="pointer-events-none absolute top-1/2 left-3 z-10 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
                    <Select id={id} value={timezone} onChange={(e) => setTimezone(e.target.value)} className="pl-10">
                    {Intl.supportedValuesOf('timeZone').map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                    </Select>
                  </div>
                )}
              </Field>
              <WorkingHoursEditor value={hours} onChange={setHours} large />
              {errors.working_hours && <p className="text-xs text-red-600">{errors.working_hours}</p>}
            </div>
          )}

          {step.key === 'notifications' && (
            <div className="mx-auto max-w-lg space-y-3 text-center">
              <h1 className="text-lg font-semibold">Notifications</h1>
              <p className="text-slate-500">You'll always see notifications in Dailywork. Choose whether to also get them by email.</p>
              <label className="flex items-start gap-2.5 rounded border border-slate-200 p-3 text-left dark:border-slate-800">
                <Checkbox checked={emailNotifications} onCheckedChange={setEmailNotifications} className="mt-0.5" />
                <span>
                  <span className="block font-medium">Email me too</span>
                  <span className="text-slate-500">Assignments, mentions, review requests and blocked tasks.</span>
                </span>
              </label>
            </div>
          )}

          {step.key === 'security' && (
            <div className="mx-auto max-w-lg space-y-3 text-center">
              <h1 className="text-lg font-semibold">Secure your account</h1>
              {user.two_factor_enabled ? (
                <p className="flex items-center justify-center gap-2 text-emerald-700">
                  <ShieldCheck className="size-4" /> Two-factor authentication is on.
                </p>
              ) : (
                <>
                  <p className="text-slate-600 dark:text-slate-400">
                    We recommend turning on two-factor authentication. You'll need an authenticator app such as 1Password, Google Authenticator or Authy.
                  </p>
                  <p className="text-slate-500">
                    You can set it up any time in{' '}
                    <Link to="/settings/security" className="font-medium text-slate-900 underline dark:text-slate-100">
                      Settings → Security
                    </Link>
                    .
                  </p>
                </>
              )}
            </div>
          )}

          {step.key === 'workspace' && <WorkspaceStep />}
          </div>

          <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-4 py-4 sm:-mx-6 sm:px-6">
            <Button variant="ghost" className="min-h-10" onClick={() => setIndex(Math.max(0, index - 1))} disabled={index === 0}>
              Back
            </Button>
            <div className="flex gap-2">
              {['photo', 'skills', 'hours', 'security'].includes(step.key) && index < steps.length - 1 && (
                <Button variant="ghost" className="min-h-10" onClick={() => setIndex(index + 1)}>
                  Skip
                </Button>
              )}
              <Button variant="primary" className="min-h-10" loading={saving} onClick={() => void next()}>
                {index === steps.length - 1 ? 'Go to Dailywork' : 'Continue'}
              </Button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

function StepMark({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-subtle text-primary">
      <Icon className="size-7" strokeWidth={1.75} aria-hidden />
    </div>
  )
}

function IconInput({ icon: Icon, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { icon: LucideIcon }) {
  return (
    <div className="relative">
      <Icon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" aria-hidden />
      <Input {...props} className={cn('pl-10', className)} />
    </div>
  )
}

function OnboardingStepper({ steps, index, onSelect }: { steps: typeof ALL_STEPS; index: number; onSelect: (index: number) => void }) {
  const count = steps.length
  const inset = `${100 / (count * 2)}%`
  const span = count > 1 ? index / (count - 1) : 0
  const currentRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    currentRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [index])

  return (
    <nav aria-label="Setup steps">
      <div className="-mx-1 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <ol className="relative grid w-max min-w-full" style={{ gridTemplateColumns: `repeat(${count}, minmax(5.25rem, 1fr))` }}>
          <span aria-hidden className="absolute top-4 h-px bg-border" style={{ left: inset, right: inset }} />
          <span
            aria-hidden
            className="absolute top-4 h-px bg-primary transition-[width]"
            style={{ left: inset, width: `calc((100% - ${inset} - ${inset}) * ${span})` }}
          />
          {steps.map((item, i) => {
            const done = i < index
            const current = i === index
            return (
              <li key={item.key} className="relative flex justify-center">
                <button
                  ref={current ? currentRef : undefined}
                  type="button"
                  disabled={i > index}
                  aria-current={current ? 'step' : undefined}
                  onClick={() => done && onSelect(i)}
                  className={cn('flex w-full flex-col items-center', done ? 'cursor-pointer' : 'cursor-default')}
                >
                  <span
                    className={cn(
                      'relative z-10 flex size-8 items-center justify-center rounded-full border text-sm font-semibold',
                      done && 'border-primary bg-primary text-on-primary',
                      current && 'border-primary bg-surface text-primary shadow-[0_0_0_4px_var(--dw-accent-soft)]',
                      !done && !current && 'border-border bg-surface text-text-muted',
                    )}
                  >
                    <item.icon className="size-4" strokeWidth={done ? 2.25 : 1.8} aria-hidden />
                  </span>
                  <span className={cn('mt-2 w-full px-0.5 text-center text-sm leading-5 whitespace-nowrap sm:text-base', current ? 'font-semibold text-text' : 'text-text-muted')}>
                    {item.short}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
      <p className="mt-3 text-center text-lg font-medium sm:hidden">
        {steps[index].label}
        <span className="ml-2 font-normal text-text-muted">
          {index + 1} / {count}
        </span>
      </p>
    </nav>
  )
}

function WorkspaceStep() {
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ['projects', 'onboarding'],
    queryFn: () => api.get<Resource<Project[]>>('/projects').then((r) => r.data),
  })

  return (
    <div className="mx-auto max-w-lg space-y-3 text-center">
      <h1 className="text-lg font-semibold">Your projects</h1>
      {isLoading ? (
        <p className="text-slate-500">Loading…</p>
      ) : projects.length === 0 ? (
        <p className="text-slate-500">You're not on any projects yet. Your project lead will add you, and you'll get a notification when they do.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded border border-slate-200 text-left dark:divide-slate-800 dark:border-slate-800">
          {projects.map((project) => (
            <li key={project.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="min-w-0">
                <span className="mono-id mr-2">{project.code}</span>
                <span className="font-medium">{project.name}</span>
                {project.client && <span className="ml-2 text-slate-500">{project.client.name}</span>}
              </span>
              <ProjectStatusBadge status={project.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function WorkingHoursEditor({ value, onChange, large = false }: { value: Record<string, WorkingDay>; onChange: (value: Record<string, WorkingDay>) => void; large?: boolean }) {
  return (
    <div className="divide-y divide-slate-100 rounded border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
      {WEEKDAYS.map((day) => {
        const entry = value[day] ?? { enabled: false, start: null, end: null }
        const set = (patch: Partial<WorkingDay>) => onChange({ ...value, [day]: { ...entry, ...patch } })
        return (
          <div key={day} className={cn('flex gap-3 px-3 py-2', large ? 'flex-col sm:flex-row sm:items-center' : 'items-center')}>
            <label className={cn('flex items-center gap-2 capitalize', large ? 'w-full text-base sm:w-36' : 'w-36 text-sm')}>
              <Checkbox checked={entry.enabled} onCheckedChange={(enabled) => set({ enabled, start: entry.start ?? '09:00', end: entry.end ?? '18:00' })} />
              {day}
            </label>
            {entry.enabled ? (
              <div className={cn('flex min-w-0 items-center gap-2', large && 'w-full sm:w-auto')}>
                <Input type="time" value={entry.start ?? ''} onChange={(e) => set({ start: e.target.value })} className={cn(large ? 'min-w-0 flex-1 sm:w-32 sm:flex-none' : 'w-28')} aria-label={`${day} start`} />
                <span className="text-slate-400">–</span>
                <Input type="time" value={entry.end ?? ''} onChange={(e) => set({ end: e.target.value })} className={cn(large ? 'min-w-0 flex-1 sm:w-32 sm:flex-none' : 'w-28')} aria-label={`${day} end`} />
              </div>
            ) : (
              <span className={cn(large ? 'text-base' : 'text-sm', 'text-slate-400')}>Off</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
