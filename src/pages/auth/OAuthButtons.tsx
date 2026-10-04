import type { ReactNode } from 'react'

const PROVIDERS = {
  google: 'Google',
  github: 'GitHub',
} as const

export function oauthErrorMessage(code: string | null, provider: string | null): string | null {
  const name = provider && provider in PROVIDERS ? PROVIDERS[provider as keyof typeof PROVIDERS] : 'That provider'
  if (code === 'unconfigured') return `${name} sign-in is not configured yet. Use email and password, or add the API credentials.`
  if (code === 'cancelled') return 'Sign-in was cancelled. You can try again.'
  if (code === 'unverified') return `${name} did not confirm that email address.`
  if (code === 'email') return `${name} did not share an email address, so Dailywork could not sign you in.`
  if (code === 'failed') return 'Sign-in could not be completed. Try again.'
  return null
}

export function OAuthButtons({ redirect }: { redirect?: string }) {
  const next = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? `?redirect=${encodeURIComponent(redirect)}` : ''

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <ProviderLink href={`/auth/google/redirect${next}`} icon={<GoogleIcon />}>
          Continue with Google
        </ProviderLink>
        <ProviderLink href={`/auth/github/redirect${next}`} icon={<GitHubIcon />}>
          Continue with GitHub
        </ProviderLink>
      </div>
      <div className="flex items-center gap-3 text-xs text-text-muted">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  )
}

function ProviderLink({ href, icon, children }: { href: string; icon: ReactNode; children: string }) {
  return (
    <a
      href={href}
      className="inline-flex h-control w-full items-center justify-center gap-2 rounded-md border border-border bg-surface px-3 text-label-md text-text transition-colors hover:bg-surface-hover max-md:h-control-mobile"
    >
      {icon}
      {children}
    </a>
  )
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 18 18" className="size-4" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.02-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.98 10.72A5.4 5.4 0 0 1 3.7 9c0-.6.1-1.18.28-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3.02-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.02 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true" fill="currentColor">
      <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.7 7.7 0 0 1 8 3.87c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  )
}
