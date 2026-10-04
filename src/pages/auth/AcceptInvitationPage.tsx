import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { InlineAlert, PageLoader } from '@/components/ui/feedback'
import { Field, Input } from '@/components/ui/form'
import { api, ApiError, ensureCsrfCookie, errorMessage, setOrganizationId } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { usePageMeta } from '@/lib/page-meta'
import { AuthLayout } from './AuthLayout'

interface InvitationPreview {
  email: string
  status: 'pending' | 'accepted' | 'expired' | 'revoked'
  organization: { id: number; name: string } | null
  inviter: string | null
  role: string | null
  teams: string[]
  projects: string[]
  expires_at: string
  account_exists: boolean
}

export function AcceptInvitationPage() {
  usePageMeta({
    title: 'Invitation — Dailywork',
    description: 'Accept an invitation to join an organization on Dailywork.',
    path: '/invitations',
    index: false,
  })
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const { session, refresh, logout } = useAuth()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  const { data: invitation, isLoading, error } = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api.get<{ data: InvitationPreview }>(`/invitations/token/${token}`).then((r) => r.data),
    retry: false,
  })

  if (isLoading) return <PageLoader />

  if (error || !invitation) {
    return (
      <AuthLayout title="Invitation not found">
        <InlineAlert tone="danger">{error instanceof ApiError && error.status === 404 ? 'This invitation link is invalid. Ask your administrator to send a new one.' : errorMessage(error)}</InlineAlert>
      </AuthLayout>
    )
  }

  const signedInAsOther = session && session.user.email.toLowerCase() !== invitation.email.toLowerCase()
  const signedInAsInvitee = session && !signedInAsOther
  const needsAccount = !session && !invitation.account_exists

  const accept = async () => {
    setLoading(true)
    setErrors({})
    try {
      await ensureCsrfCookie()
      const result = await api.post<{ data: { organization_id: number } }>(
        `/invitations/token/${token}/accept`,
        needsAccount ? { first_name: firstName, last_name: lastName, password, password_confirmation: confirmation } : {},
      )
      setOrganizationId(result.data.organization_id)
      await ensureCsrfCookie(true)
      await refresh()
      navigate('/onboarding', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.isValidation) setErrors(Object.fromEntries(Object.entries(err.errors).map(([key, messages]) => [key, messages[0]])))
      else setErrors({ form: errorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  const details = (
    <div className="mb-4 space-y-1 rounded border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-950">
      <p>
        <span className="text-slate-500">Role:</span> {invitation.role}
      </p>
      {invitation.teams.length > 0 && (
        <p>
          <span className="text-slate-500">Teams:</span> {invitation.teams.join(', ')}
        </p>
      )}
      {invitation.projects.length > 0 && (
        <p>
          <span className="text-slate-500">Projects:</span> {invitation.projects.join(', ')}
        </p>
      )}
      <p className="text-xs text-slate-500">Expires {formatDate(invitation.expires_at)}</p>
    </div>
  )

  return (
    <AuthLayout
      title={`Join ${invitation.organization?.name ?? 'the organization'}`}
      subtitle={invitation.inviter ? `${invitation.inviter} invited ${invitation.email}.` : `Invitation for ${invitation.email}.`}
    >
      {invitation.status !== 'pending' ? (
        <InlineAlert tone="danger">
          This invitation has {invitation.status === 'accepted' ? 'already been accepted' : `been ${invitation.status}`}.{' '}
          {invitation.status === 'accepted' ? <Link to="/login" className="underline">Sign in</Link> : 'Ask your administrator to send a new one.'}
        </InlineAlert>
      ) : signedInAsOther ? (
        <div className="space-y-3">
          <InlineAlert>
            You're signed in as {session.user.email}, but this invitation is for {invitation.email}.
          </InlineAlert>
          <Button className="w-full justify-center" onClick={() => void logout(`/invitations/${token}`)}>
            Sign out and continue
          </Button>
        </div>
      ) : !session && invitation.account_exists ? (
        <div className="space-y-3">
          {details}
          <InlineAlert tone="info">You already have a Dailywork account. Sign in to accept.</InlineAlert>
          <Button asChild variant="primary" className="w-full justify-center">
            <Link to={`/login?redirect=${encodeURIComponent(`/invitations/${token}`)}`}>Sign in to accept</Link>
          </Button>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void accept()
          }}
        >
          {details}
          {errors.form && <InlineAlert tone="danger">{errors.form}</InlineAlert>}
          {errors.token && <InlineAlert tone="danger">{errors.token}</InlineAlert>}
          {needsAccount && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="First name" error={errors.first_name}>
                  {(id) => <Input id={id} value={firstName} onChange={(event) => setFirstName(event.target.value)} autoFocus autoComplete="given-name" placeholder="Jordan" />}
                </Field>
                <Field label="Last name" error={errors.last_name}>
                  {(id) => <Input id={id} value={lastName} onChange={(event) => setLastName(event.target.value)} autoComplete="family-name" placeholder="Lee" />}
                </Field>
              </div>
              <Field label="Email">{(id) => <Input id={id} value={invitation.email} disabled />}</Field>
              <Field label="Password" error={errors.password}>
                {(id) => <Input id={id} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" placeholder="At least 8 characters" />}
              </Field>
              <Field label="Confirm password">
                {(id) => <Input id={id} type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" placeholder="Repeat your password" />}
              </Field>
            </>
          )}
          <Button type="submit" variant="primary" className="w-full justify-center" loading={loading} disabled={needsAccount && (!firstName || !lastName || !password || password !== confirmation)}>
            {signedInAsInvitee ? 'Accept invitation' : 'Create account and join'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
