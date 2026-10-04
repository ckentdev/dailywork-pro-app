import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { InlineAlert } from '@/components/ui/feedback'
import { Checkbox, Field, Input } from '@/components/ui/form'
import { ApiError, applyFormErrors, errorMessage } from '@/lib/api'
import { usePageMeta } from '@/lib/page-meta'
import { AuthLayout } from './AuthLayout'
import { OAuthButtons, oauthErrorMessage } from './OAuthButtons'

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})

type Values = z.infer<typeof schema>

function safeRedirect(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/'
}

export function LoginPage() {
  usePageMeta({
    title: 'Sign in — Dailywork',
    description: "Sign in to Dailywork to open your organization's projects, tasks, time, and billing.",
    path: '/login',
  })
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const redirect = safeRedirect(params.get('redirect'))
  const [remember, setRemember] = useState(true)
  const [twoFactor, setTwoFactor] = useState(() => params.get('two_factor') === '1')
  const oauthError = oauthErrorMessage(params.get('oauth_error'), params.get('provider'))
  const [error, setError] = useState<string>()
  const { register, handleSubmit, setError: setFieldError, formState } = useForm<Values>({ mode: 'onTouched', resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async (values) => {
    setError(undefined)
    try {
      const result = await login(values.email, values.password, remember)
      if (result.twoFactor) setTwoFactor(true)
      else navigate(redirect, { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) setError('Too many sign-in attempts. Wait a minute and try again.')
      else if (!applyFormErrors(err, setFieldError)) setError(errorMessage(err))
    }
  })

  if (twoFactor) return <TwoFactorChallenge onDone={() => navigate(redirect, { replace: true })} />

  return (
    <AuthLayout
      title="Sign in to Dailywork"
      subtitle="Your clients, projects, tasks and time in one place."
      footer={
        <>
          New here? <Link to="/register" className="font-medium text-text hover:underline">Create an organization</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        {oauthError && <InlineAlert tone="danger">{oauthError}</InlineAlert>}
        {params.get('reset') && <InlineAlert tone="info">Your password was reset. Sign in with the new password.</InlineAlert>}
        <OAuthButtons redirect={redirect === '/' ? undefined : redirect} />
        <Field label="Email" required error={formState.errors.email?.message}>
          {(id) => <Input id={id} type="email" autoComplete="email" autoFocus required placeholder="you@company.com" {...register('email')} />}
        </Field>
        <Field label="Password" required error={formState.errors.password?.message}>
          {(id) => <Input id={id} type="password" autoComplete="current-password" required placeholder="Your password" {...register('password')} />}
        </Field>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm text-text-muted">
            <Checkbox checked={remember} onCheckedChange={setRemember} />
            Keep me signed in
          </label>
          <Link to="/forgot-password" className="text-sm text-text-muted hover:text-text hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" variant="primary" className="w-full justify-center" loading={formState.isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}

function TwoFactorChallenge({ onDone }: { onDone: () => void }) {
  const { completeTwoFactor } = useAuth()
  const [useRecovery, setUseRecovery] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setLoading(true)
    setError(undefined)
    try {
      await completeTwoFactor(useRecovery ? { recovery_code: code.trim() } : { code: code.replace(/\s/g, '') })
      onDone()
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Two-factor authentication" subtitle={useRecovery ? 'Enter one of your emergency recovery codes.' : 'Enter the 6-digit code from your authenticator app.'}>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        <Field label={useRecovery ? 'Recovery code' : 'Authentication code'} required>
          {(id) => (
            <Input
              id={id}
              value={code}
              required
              onChange={(event) => setCode(event.target.value)}
              inputMode={useRecovery ? 'text' : 'numeric'}
              autoComplete="one-time-code"
              autoFocus
              placeholder={useRecovery ? 'abcd-efgh' : '123456'}
              className="font-mono tracking-widest"
            />
          )}
        </Field>
        <Button type="submit" variant="primary" className="w-full justify-center" loading={loading} disabled={!code.trim()}>
          Verify
        </Button>
        <button
          type="button"
          className="w-full text-center text-sm text-text-muted hover:text-text hover:underline"
          onClick={() => {
            setUseRecovery((value) => !value)
            setCode('')
          }}
        >
          {useRecovery ? 'Use an authentication code' : 'Use a recovery code'}
        </button>
      </form>
    </AuthLayout>
  )
}
