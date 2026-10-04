import type { ReactNode } from 'react'
import { LinkTabs } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'

export const QUOTATION_TABS = [
  { to: '/billing/quote', label: 'Dashboard', end: true },
  { to: '/billing/quote/calculator', label: 'Calculator' },
  { to: '/billing/quote/assistant', label: 'AI Assistant', short: 'AI' },
  { to: '/billing/quote/lifecycle', label: 'Lifecycle' },
  { to: '/billing/quote/wiki', label: 'Wiki' },
  { to: '/billing/quote/saved', label: 'Saved calculations', short: 'Saved' },
  { to: '/billing/quote/settings', label: 'Settings' },
]

export function QuotationFrame({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  const crumbs = title === 'Quotation'
    ? [{ label: 'Billing', to: '/billing' }, { label: 'Quotation' }]
    : [{ label: 'Billing', to: '/billing' }, { label: 'Quotation', to: '/billing/quote' }, { label: title }]
  return (
    <Page className="py-3 md:py-4">
      <PageHeader breadcrumbs={crumbs} title={title} meta={meta} />
      <LinkTabs tabs={QUOTATION_TABS} className="mb-4" />
      {children}
    </Page>
  )
}
