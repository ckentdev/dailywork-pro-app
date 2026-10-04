import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthProvider'
import { Card, CardBody, CardHeader } from '@/components/ui/card'
import { EmptyState, ErrorState } from '@/components/ui/feedback'
import { Page, PageHeader } from '@/components/ui/page'
import { api } from '@/lib/api'
import type { CalendarItem, Conversation, Invoice, KnowledgeDocument, Resource, SupportTicket } from '@/lib/types'
import { formatDate } from '@/lib/utils'

/** Client home: shared documents, upcoming events and conversations. */
export function PortalPage() {
  const { session } = useAuth()
  const today = new Date()
  const from = today.toISOString().slice(0, 10)
  const later = new Date(today)
  later.setDate(later.getDate() + 30)
  const to = later.toISOString().slice(0, 10)

  const documents = useQuery({
    queryKey: ['documents', 'portal'],
    queryFn: () => api.get<Resource<KnowledgeDocument[]>>('/documents').then((r) => r.data),
  })
  const events = useQuery({
    queryKey: ['calendar', 'portal', from, to],
    queryFn: () => api.get<Resource<CalendarItem[]>>('/calendar', { from, to }).then((r) => r.data),
  })
  const conversations = useQuery({
    queryKey: ['conversations', 'portal'],
    queryFn: () => api.get<Resource<Conversation[]>>('/conversations').then((r) => r.data),
  })
  const invoices = useQuery({
    queryKey: ['invoices', 'portal'],
    queryFn: () => api.get<Resource<Invoice[]>>('/invoices').then((r) => r.data.filter((invoice) => ['sent', 'partially_paid', 'overdue'].includes(invoice.status))),
  })
  const tickets = useQuery({
    queryKey: ['tickets', 'portal'],
    queryFn: () => api.get<Resource<SupportTicket[]>>('/support-tickets').then((r) => r.data.filter((ticket) => !['resolved', 'closed'].includes(ticket.status))),
  })

  return (
    <Page>
      <PageHeader title={`Welcome${session?.user.name ? `, ${session.user.name.split(' ')[0]}` : ''}`} meta="Documents, dates and messages shared with you." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Documents" actions={<Link to="/knowledge" className="text-xs underline">All</Link>} />
          <CardBody>
            {documents.error ? <ErrorState error={documents.error} onRetry={() => void documents.refetch()} /> : (documents.data ?? []).length === 0 ? <EmptyState title="No shared files" /> : (
              <ul className="space-y-2">
                {(documents.data ?? []).slice(0, 6).map((document) => (
                  <li key={document.id}><Link to={`/knowledge/documents/${document.id}`} className="hover:underline">{document.title}</Link></li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Coming up" actions={<Link to="/calendar" className="text-xs underline">Calendar</Link>} />
          <CardBody>
            {events.error ? <ErrorState error={events.error} onRetry={() => void events.refetch()} /> : (events.data ?? []).length === 0 ? <EmptyState title="Nothing scheduled" /> : (
              <ul className="space-y-2">
                {(events.data ?? []).slice(0, 6).map((event) => (
                  <li key={event.id}><span className="text-xs text-slate-500">{formatDate(event.starts_at)}</span> {event.title}</li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Messages" actions={<Link to="/messages" className="text-xs underline">Open</Link>} />
          <CardBody>
            {conversations.error ? <ErrorState error={conversations.error} onRetry={() => void conversations.refetch()} /> : (conversations.data ?? []).length === 0 ? <EmptyState title="No conversations" /> : (
              <ul className="space-y-2">
                {(conversations.data ?? []).slice(0, 6).map((conversation) => (
                  <li key={conversation.id}><Link to={`/messages/${conversation.id}`} className="hover:underline">{conversation.title || 'Conversation'}</Link></li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Open invoices" actions={<Link to="/billing" className="text-xs underline">Billing</Link>} />
          <CardBody>
            {invoices.error ? <ErrorState error={invoices.error} onRetry={() => void invoices.refetch()} /> : (invoices.data ?? []).length === 0 ? <EmptyState title="No open invoices" /> : (
              <ul className="space-y-2">
                {(invoices.data ?? []).slice(0, 6).map((invoice) => (
                  <li key={invoice.id}><Link to={`/billing/invoices/${invoice.id}`} className="hover:underline">{invoice.key}</Link> <span className="text-xs text-slate-500">{invoice.status.replace('_', ' ')}</span></li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Open tickets" actions={<Link to="/tickets" className="text-xs underline">Tickets</Link>} />
          <CardBody>
            {tickets.error ? <ErrorState error={tickets.error} onRetry={() => void tickets.refetch()} /> : (tickets.data ?? []).length === 0 ? <EmptyState title="No open tickets" /> : (
              <ul className="space-y-2">
                {(tickets.data ?? []).slice(0, 6).map((ticket) => (
                  <li key={ticket.id}><Link to={`/tickets/${ticket.id}`} className="hover:underline">{ticket.key}</Link> <span className="text-xs text-slate-500">{ticket.subject}</span></li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
      <p className="mt-4 text-sm text-slate-500">Published release notes are on <Link to="/releases" className="underline">What's new</Link>.</p>
    </Page>
  )
}
