import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { InlineAlert } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { api, applyFormErrors, ensureCsrfCookie, errorMessage } from '@/lib/api'
import { usePageMeta } from '@/lib/page-meta'
import { AuthLayout } from './AuthLayout'
import { OAuthButtons } from './OAuthButtons'

const schema = z
  .object({
    first_name: z.string().trim().min(1, 'Required').max(100),
    last_name: z.string().trim().min(1, 'Required').max(100),
    email: z.string().trim().email('Enter a valid email address'),
    organization_name: z.string().trim().min(2, 'Enter your company or team name').max(120),
    password: z.string().min(8, 'Use at least 8 characters'),
    password_confirmation: z.string(),
  })
  .refine((values) => values.password === values.password_confirmation, { path: ['password_confirmation'], message: 'Passwords do not match' })

type Values = z.infer<typeof schema>

export function RegisterPage() {
  usePageMeta({
    title: 'Create an organization — Dailywork',
    description: 'Create a Dailywork organization for your team. Projects, tasks, time, proposals, contracts, quotations, and invoices stay in one workspace.',
    path: '/register',
  })
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string>()
  const { register, handleSubmit, setError: setFieldError, formState } = useForm<Values>({ mode: 'onTouched', resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async (values) => {
    setError(undefined)
    try {
      await ensureCsrfCookie(true)
      await api.post('/auth/register', values)
      await ensureCsrfCookie(true)
      await refresh()
      navigate('/onboarding', { replace: true })
    } catch (err) {
      if (!applyFormErrors(err, setFieldError)) setError(errorMessage(err))
    }
  })

  return (
    <AuthLayout
      title="Create your organization"
      subtitle="You'll be the owner. Invite your team after setup."
      footer={
        <>
          Already have an account? <Link to="/login" className="font-medium text-text hover:underline">Sign in</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
        <OAuthButtons />
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" required error={formState.errors.first_name?.message}>
            {(id) => <Input id={id} autoComplete="given-name" autoFocus required placeholder="Jordan" {...register('first_name')} />}
          </Field>
          <Field label="Last name" required error={formState.errors.last_name?.message}>
            {(id) => <Input id={id} autoComplete="family-name" required placeholder="Lee" {...register('last_name')} />}
          </Field>
        </div>
        <Field label="Work email" required error={formState.errors.email?.message}>
          {(id) => <Input id={id} type="email" autoComplete="email" required placeholder="you@company.com" {...register('email')} />}
        </Field>
        <Field label="Organization name" required error={formState.errors.organization_name?.message} hint="Your company, agency or team.">
          {(id) => <Input id={id} autoComplete="organization" required placeholder="Northwind Co." {...register('organization_name')} />}
        </Field>
        <Field label="Password" required error={formState.errors.password?.message}>
          {(id) => <Input id={id} type="password" autoComplete="new-password" required placeholder="At least 8 characters" {...register('password')} />}
        </Field>
        <Field label="Confirm password" required error={formState.errors.password_confirmation?.message}>
          {(id) => <Input id={id} type="password" autoComplete="new-password" required placeholder="Repeat your password" {...register('password_confirmation')} />}
        </Field>
        <p className="text-sm text-text-muted">
          By creating an organization, you agree to the <Link to="/terms" className="font-medium text-text hover:underline">Terms of Service</Link> and <Link to="/privacy" className="font-medium text-text hover:underline">Privacy Policy</Link>.
        </p>
        <Button type="submit" variant="primary" className="w-full justify-center" loading={formState.isSubmitting}>
          Create organization
        </Button>
      </form>
    </AuthLayout>
  )
}
