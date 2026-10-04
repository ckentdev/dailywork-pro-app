import { type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { usePageMeta } from '@/lib/page-meta'

const UPDATED = '4 October 2026'

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy">
      <p>This policy describes how Dailywork at dailywork.pro handles information when you use the website and the workspace.</p>
      <Section title="Information you provide">
        <p>An account stores your name and email address. A password is stored only as a hash. If you sign in with Google or GitHub, Dailywork stores the provider and the account id that provider returns, and it does not keep the provider access token.</p>
        <p>The workspace stores the work your organization puts in it: projects, tasks, time entries, files, messages, proposals, contracts, quotations, invoices, and similar records. Organization administrators can see the members and activity of that organization.</p>
      </Section>
      <Section title="Information collected automatically">
        <p>A sign-in uses a necessary session cookie so you stay signed in, and a cookie that protects the form from cross-site requests. Your theme, bookmarks, and recent pages are stored in this browser. Dailywork does not use advertising cookies and does not sell personal information.</p>
      </Section>
      <Section title="How the information is used">
        <p>The information is used to run the workspace, authenticate you, show your organization its own work, and keep the service reliable. If an administrator configures an AI assistant, the text you send to that assistant is processed to produce the reply.</p>
      </Section>
      <Section title="Who else receives it">
        <p>Other people in your organization see the work they are allowed to see. Shared items can be shown to a client. Internal notes and private billing files stay inside the organization. Google or GitHub receives the sign-in request when you choose those options. A configured AI provider receives the assistant prompt. Hosting and email providers process data only to deliver the service.</p>
      </Section>
      <Section title="How long it is kept">
        <p>Workspace records stay while the organization keeps them. You can edit or delete records you are allowed to change. Closing an account or organization removes the access tied to it. Server logs used to operate the service are kept only as long as needed to diagnose problems.</p>
      </Section>
      <Section title="Your choices">
        <p>You can update your profile, turn off optional browser storage by clearing this site’s data, and ask an organization administrator to correct or delete records they control. A request about the public website can be sent to the operator of the workspace you belong to.</p>
      </Section>
      <Section title="Children">
        <p>Dailywork is a tool for work. It is not directed at children, and an account should be created by someone who can agree to the Terms of Service.</p>
      </Section>
    </LegalLayout>
  )
}

export function TermsPage() {
  return (
    <LegalLayout title="Terms of Service">
      <p>These terms cover use of the Dailywork website and workspace at dailywork.pro. Creating an organization or signing in means you agree to them.</p>
      <Section title="The service">
        <p>Dailywork is software for client delivery. An organization keeps projects, tasks, time, files, proposals, contracts, quotations, and invoices together. Features can change as the product improves.</p>
      </Section>
      <Section title="Accounts">
        <p>You are responsible for the activity under your account and for keeping the sign-in method private. The person who creates an organization is its owner and decides who is invited. Each member must use the workspace for that organization’s work.</p>
      </Section>
      <Section title="Your content">
        <p>You and your organization keep the rights to the content you add. You give Dailywork permission to host, display, and back up that content so the workspace can function. You are responsible for having the right to upload it.</p>
      </Section>
      <Section title="Quotations and bills">
        <p>The quotation calculator produces a price from the costs, overhead, risk, and margin you enter. The same inputs produce the same price. A person still decides the number that is sent to a client. Dailywork does not provide legal, tax, or accounting advice.</p>
      </Section>
      <Section title="Acceptable use">
        <p>Do not use Dailywork to break the law, to access another organization’s data, to send malware, or to interfere with the service. An administrator may suspend access that puts the service or other customers at risk.</p>
      </Section>
      <Section title="Availability">
        <p>The service is provided as it is available. Planned and unplanned interruptions can happen. Keep your own copies of records you cannot afford to lose.</p>
      </Section>
      <Section title="Ending use">
        <p>You can stop using Dailywork at any time. An organization owner can remove members. Dailywork can end access that violates these terms. Sections about your content and acceptable use still apply to activity that happened before access ended.</p>
      </Section>
    </LegalLayout>
  )
}

function LegalLayout({ title, children }: { title: string; children: ReactNode }) {
  const { session } = useAuth()
  const path = title === 'Privacy Policy' ? '/privacy' : '/terms'
  const description = path === '/privacy'
    ? 'How Dailywork at dailywork.pro handles account information, workspace records, cookies, and the choices you have.'
    : 'The terms for using the Dailywork website and workspace at dailywork.pro.'

  usePageMeta({ title: `${title} — Dailywork`, description, path })

  return (
    <div className="min-h-dvh bg-canvas text-text">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-5">
          <Link to="/" className="inline-flex shrink-0 items-center" aria-label="Dailywork">
            <img src="/brand/dailywork-logo.svg" alt="" className="h-7 w-auto dark:hidden" />
            <img src="/brand/dailywork-logo-dark.svg" alt="" className="hidden h-7 w-auto dark:block" />
          </Link>
          <nav className="flex items-center gap-4 text-sm text-text-muted">
            <Link to="/privacy" className="hover:text-text">Privacy</Link>
            <Link to="/terms" className="hover:text-text">Terms</Link>
            <Link to={session ? '/' : '/login'} className="font-medium text-text hover:underline">
              {session ? 'Workspace' : 'Sign in'}
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-headline-lg">{title}</h1>
        <p className="mt-2 text-sm text-text-muted">Updated {UPDATED}</p>
        <div className="mt-8 space-y-8 text-body-md leading-relaxed">{children}</div>
      </main>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-text">{title}</h2>
      <div className="space-y-3 text-text-muted">{children}</div>
    </section>
  )
}
