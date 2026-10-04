import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Copy, Laptop, ShieldCheck, XCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { InlineAlert, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { api, ApiError, errorMessage } from '@/lib/api'
import { formatDateTime, timeAgo } from '@/lib/utils'

interface SessionRow {
  id: string
  ip_address: string | null
  user_agent: string | null
  last_active_at: string
  is_current: boolean
}

interface LoginRow {
  id: number
  ip_address: string | null
  user_agent: string | null
  succeeded: boolean
  created_at: string
}

function describeAgent(agent: string | null): string {
  if (!agent) return 'Unknown device'
  const browser = /Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : 'Browser'
  const os = /Windows/.test(agent) ? 'Windows' : /Mac OS X/.test(agent) ? 'macOS' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Linux/.test(agent) ? 'Linux' : ''
  return os ? `${browser} on ${os}` : browser
}

/** Runs an action that Fortify protects with recent password confirmation, prompting for the password if needed. */
function usePasswordConfirmation() {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const pending = useRef<(() => void) | null>(null)

  const confirm = useMutation({
    mutationFn: () => api.post('/auth/user/confirm-password', { password }),
    onSuccess: () => {
      setOpen(false)
      setPassword('')
      setError(null)
      pending.current?.()
      pending.current = null
    },
    onError: (e) => setError(errorMessage(e)),
  })

  const run = async (action: () => void) => {
    const status = await api.get<{ confirmed: boolean }>('/auth/user/confirmed-password-status')
    if (status.confirmed) return action()
    pending.current = action
    setOpen(true)
  }

  const dialog = (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title="Confirm your password"
      description="For your security, confirm your password to continue."
      size="sm"
      footer={
        <>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="primary" disabled={!password} loading={confirm.isPending} onClick={() => confirm.mutate()}>
            Confirm
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          confirm.mutate()
        }}
      >
        <Field label="Password" error={error ?? undefined}>
          {(id) => <Input id={id} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" />}
        </Field>
      </form>
    </Dialog>
  )

  return { run, dialog }
}

export function SecuritySettings() {
  return (
    <div className="space-y-4">
      <PasswordCard />
      <TwoFactorCard />
      <SessionsCard />
      <LoginHistoryCard />
    </div>
  )
}

function PasswordCard() {
  const [form, setForm] = useState({ current_password: '', password: '', password_confirmation: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useMutation({
    mutationFn: () => api.put('/auth/user/password', form),
    onSuccess: () => {
      setForm({ current_password: '', password: '', password_confirmation: '' })
      setErrors({})
      toast.success('Password changed')
    },
    onError: (error) => {
      if (error instanceof ApiError && error.isValidation) setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])))
      else toast.error(errorMessage(error))
    },
  })

  return (
    <Card>
      <CardHeader title="Password" />
      <CardBody>
        <form
          className="grid gap-3 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <Field label="Current password" error={errors.current_password}>
            {(id) => <Input id={id} type="password" autoComplete="current-password" value={form.current_password} onChange={(e) => setForm({ ...form, current_password: e.target.value })} />}
          </Field>
          <Field label="New password" error={errors.password}>
            {(id) => <Input id={id} type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />}
          </Field>
          <Field label="Confirm new password" error={errors.password_confirmation}>
            {(id) => <Input id={id} type="password" autoComplete="new-password" value={form.password_confirmation} onChange={(e) => setForm({ ...form, password_confirmation: e.target.value })} />}
          </Field>
          <div className="flex items-center justify-between sm:col-span-3">
            <p className="text-xs text-slate-500">At least 8 characters. Other sessions stay signed in; sign them out below if needed.</p>
            <Button type="submit" size="sm" variant="primary" disabled={!form.current_password || !form.password} loading={save.isPending}>
              Change password
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

function TwoFactorCard() {
  const { user } = useSession()
  const { refresh } = useAuth()
  const { run, dialog } = usePasswordConfirmation()
  const [setup, setSetup] = useState<{ svg: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [disabling, setDisabling] = useState(false)
  const [busy, setBusy] = useState(false)

  const guarded = (action: () => Promise<void>) =>
    void run(() => {
      setBusy(true)
      action()
        .catch((e) => toast.error(errorMessage(e)))
        .finally(() => setBusy(false))
    }).catch((e) => toast.error(errorMessage(e)))

  const startSetup = () =>
    guarded(async () => {
      await api.post('/auth/user/two-factor-authentication')
      const [qr, secret] = await Promise.all([api.get<{ svg: string }>('/auth/user/two-factor-qr-code'), api.get<{ secretKey: string }>('/auth/user/two-factor-secret-key')])
      setSetup({ svg: qr.svg, secret: secret.secretKey })
    })

  const confirmSetup = useMutation({
    mutationFn: () => api.post('/auth/user/confirmed-two-factor-authentication', { code: code.replace(/\s/g, '') }),
    onSuccess: async () => {
      setSetup(null)
      setCode('')
      setRecoveryCodes(await api.get<string[]>('/auth/user/two-factor-recovery-codes'))
      await refresh()
      toast.success('Two-factor authentication is on')
    },
    onError: (e) => setCodeError(errorMessage(e)),
  })

  const showCodes = () => guarded(async () => setRecoveryCodes(await api.get<string[]>('/auth/user/two-factor-recovery-codes')))
  const regenerate = () =>
    guarded(async () => {
      await api.post('/auth/user/two-factor-recovery-codes')
      setRecoveryCodes(await api.get<string[]>('/auth/user/two-factor-recovery-codes'))
      toast.success('New recovery codes generated. The old ones no longer work.')
    })
  const disable = () =>
    guarded(async () => {
      await api.delete('/auth/user/two-factor-authentication')
      setDisabling(false)
      setRecoveryCodes(null)
      await refresh()
      toast.success('Two-factor authentication turned off')
    })

  return (
    <Card>
      <CardHeader title="Two-factor authentication" actions={user.two_factor_enabled ? <Badge tone="success" dot>On</Badge> : <Badge>Off</Badge>} />
      <CardBody className="space-y-3">
        {!user.two_factor_enabled && !setup && (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">Require a code from an authenticator app (1Password, Google Authenticator, Authy…) when you sign in.</p>
            <Button size="sm" variant="primary" onClick={startSetup} loading={busy}>
              <ShieldCheck /> Enable
            </Button>
          </div>
        )}

        {setup && (
          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            <div className="rounded border border-slate-200 bg-white p-2 dark:border-slate-800 [&_svg]:size-40" dangerouslySetInnerHTML={{ __html: setup.svg }} aria-label="Two-factor QR code" />
            <div className="space-y-3">
              <p className="text-sm">Scan the QR code with your authenticator app, then enter the 6-digit code it shows.</p>
              <p className="text-xs text-slate-500">
                Can't scan? Enter this key manually: <code className="rounded bg-slate-100 px-1 font-mono dark:bg-slate-800">{setup.secret}</code>
              </p>
              <form
                className="flex items-start gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  setCodeError(null)
                  confirmSetup.mutate()
                }}
              >
                <Field error={codeError ?? undefined}>
                  {(id) => <Input id={id} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" placeholder="123 456" className="w-32 font-mono" autoFocus aria-label="Authentication code" />}
                </Field>
                <Button type="submit" variant="primary" disabled={code.replace(/\s/g, '').length < 6} loading={confirmSetup.isPending}>
                  Confirm
                </Button>
                <Button onClick={() => guarded(async () => {
                  await api.delete('/auth/user/two-factor-authentication')
                  setSetup(null)
                })}>
                  Cancel
                </Button>
              </form>
            </div>
          </div>
        )}

        {user.two_factor_enabled && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600 dark:text-slate-400">You'll be asked for a code each time you sign in on a new session.</p>
            <div className="flex gap-2">
              <Button size="sm" onClick={showCodes} loading={busy && !recoveryCodes}>
                Recovery codes
              </Button>
              <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setDisabling(true)}>
                Turn off
              </Button>
            </div>
          </div>
        )}

        {recoveryCodes && (
          <div className="space-y-2">
            <InlineAlert>Store these codes somewhere safe. Each code can be used once to sign in if you lose your device.</InlineAlert>
            <div className="grid grid-cols-2 gap-1 rounded border border-slate-200 bg-slate-50 p-3 font-mono text-sm dark:border-slate-800 dark:bg-slate-900">
              {recoveryCodes.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  void navigator.clipboard.writeText(recoveryCodes.join('\n'))
                  toast.success('Copied')
                }}
              >
                <Copy /> Copy
              </Button>
              <Button size="sm" onClick={regenerate} loading={busy}>
                Generate new codes
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setRecoveryCodes(null)}>
                Hide
              </Button>
            </div>
          </div>
        )}
      </CardBody>
      {dialog}
      <ConfirmDialog
        open={disabling}
        onOpenChange={setDisabling}
        title="Turn off two-factor authentication?"
        description="Your account will only be protected by your password."
        confirmLabel="Turn off"
        loading={busy}
        onConfirm={disable}
      />
    </Card>
  )
}

function SessionsCard() {
  const queryClient = useQueryClient()
  const { data: sessions, isLoading } = useQuery({
    queryKey: ['me', 'sessions'],
    queryFn: () => api.get<{ data: SessionRow[] }>('/me/sessions').then((r) => r.data),
  })
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['me', 'sessions'] })

  const revoke = useMutation({
    mutationFn: (id: string) => api.delete(`/me/sessions/${id}`),
    onSuccess: () => {
      refresh()
      toast.success('Session signed out')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const revokeOthers = useMutation({
    mutationFn: () => api.delete('/me/sessions'),
    onSuccess: () => {
      refresh()
      toast.success('Signed out of all other sessions')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const others = sessions?.filter((s) => !s.is_current).length ?? 0

  return (
    <Card>
      <CardHeader
        title="Active sessions"
        actions={
          others > 0 && (
            <Button size="xs" onClick={() => revokeOthers.mutate()} loading={revokeOthers.isPending}>
              Sign out other sessions
            </Button>
          )
        }
      />
      {isLoading || !sessions ? (
        <SkeletonRows rows={2} />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <Laptop className="size-4 text-slate-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  {describeAgent(s.user_agent)}
                  {s.is_current && (
                    <Badge tone="success" className="ml-2">
                      This device
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {s.ip_address ?? 'Unknown IP'} · active {timeAgo(s.last_active_at)}
                </p>
              </div>
              {!s.is_current && (
                <Button size="xs" variant="ghost" onClick={() => revoke.mutate(s.id)} disabled={revoke.isPending}>
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function LoginHistoryCard() {
  const { data, isLoading } = useQuery({
    queryKey: ['me', 'login-history'],
    queryFn: () => api.get<{ data: LoginRow[] }>('/me/login-history').then((r) => r.data),
  })

  return (
    <Card>
      <CardHeader title="Sign-in history" meta="last 50 attempts" />
      {isLoading || !data ? (
        <SkeletonRows rows={3} />
      ) : data.length === 0 ? (
        <p className="px-3 py-4 text-sm text-slate-400">No sign-ins recorded yet.</p>
      ) : (
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/70">
          {data.map((row) => (
            <li key={row.id} className="flex items-center gap-3 px-3 py-2">
              {row.succeeded ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : <XCircle className="size-3.5 text-red-600" />}
              <span className="flex-1 text-sm">
                {row.succeeded ? 'Signed in' : 'Failed attempt'} · {describeAgent(row.user_agent)}
              </span>
              <span className="hidden font-mono text-xs text-slate-500 sm:inline">{row.ip_address}</span>
              <span className="w-32 text-right text-xs text-slate-500">{formatDateTime(row.created_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
