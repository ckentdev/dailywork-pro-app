import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { InlineAlert } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { api, ApiError, ensureCsrfCookie, errorMessage } from '@/lib/api'
import { usePageMeta } from '@/lib/page-meta'
import { AuthLayout } from './AuthLayout'

export function ForgotPasswordPage() {
  usePageMeta({
    title: 'Reset your password — Dailywork',
    description: 'Email yourself a link to choose a new Dailywork password. The link expires in 60 minutes.',
    path: '/forgot-password',
  })
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setLoading(true)
    setError(undefined)
    try {
      await ensureCsrfCookie()
      await api.post('/auth/forgot-password', { email })
      setSent(true)
    } catch (err) {
      // Don't reveal whether the address has an account.
      if (err instanceof ApiError && err.isValidation && err.errors.email?.[0]?.includes("can't find")) setSent(true)
      else setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a link to choose a new password."
      footer={
        <Link to="/login" className="font-medium text-text hover:underline">
          Back to sign in
        </Link>
      }
    >
      {sent ? (
        <InlineAlert tone="info">If an account exists for {email}, a reset link is on its way. The link expires in 60 minutes.</InlineAlert>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          {error && <InlineAlert tone="danger">{error}</InlineAlert>}
          <Field label="Email" required>{(id) => <Input id={id} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoFocus autoComplete="email" required placeholder="you@company.com" />}</Field>
          <Button type="submit" variant="primary" className="w-full justify-center" loading={loading} disabled={!email}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}

export function ResetPasswordPage() {
  usePageMeta({
    title: 'Choose a new password — Dailywork',
    description: 'Choose a new password for your Dailywork account.',
    path: '/reset-password',
    index: false,
  })
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') ?? ''
  const [email, setEmail] = useState(params.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    setLoading(true)
    setErrors({})
    try {
      await ensureCsrfCookie()
      await api.post('/auth/reset-password', { token, email, password, password_confirmation: confirmation })
      navigate('/login?reset=1', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.isValidation) setErrors(Object.fromEntries(Object.entries(err.errors).map(([key, messages]) => [key, messages[0]])))
      else setErrors({ form: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout title="Choose a new password">
      {!token ? (
        <InlineAlert tone="danger">This reset link is incomplete. Request a new one from the sign-in page.</InlineAlert>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
          <Field label="Email" required error={errors.email}>
            {(id) => <Input id={id} type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required placeholder="you@company.com" />}
          </Field>
          <Field label="New password" required error={errors.password}>
            {(id) => <Input id={id} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" autoFocus required placeholder="At least 8 characters" />}
          </Field>
          <Field label="Confirm password" required>
            {(id) => <Input id={id} type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" required placeholder="Repeat your password" />}
          </Field>
          <Button type="submit" variant="primary" className="w-full justify-center" loading={loading} disabled={!password || password !== confirmation}>
            Reset password
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
