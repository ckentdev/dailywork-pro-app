import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, Globe, Mail, MoreHorizontal, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { ActivityFeed } from '@/components/activity/ActivityFeed'
import { ClientFiles } from '@/pages/files/FileManagerPage'
import { ClientFormDialog, CLIENT_STATUSES } from '@/components/clients/ClientFormDialog'
import { ContactFormDialog } from '@/components/clients/ContactFormDialog'
import { ProjectFormDialog } from '@/components/projects/ProjectFormDialog'
import { ProjectTable } from '@/components/projects/ProjectTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardBody, CardHeader, Stat } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/feedback'
import { DropdownMenu, MenuItem, MenuSeparator } from '@/components/ui/menu'
import { DefinitionList, Page, PageHeader } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { Activity, Client, Contact, Project, Tone } from '@/lib/types'
import { cn, formatDate } from '@/lib/utils'
import { clientStatusTone } from './ClientsPage'

interface TimelineStage {
  key: string
  label: string
  state: 'done' | 'current' | 'upcoming' | 'future'
  date: string | null
  note: string | null
}

interface ClientDetail {
  data: Client
  projects: Project[]
  attention: { tone: Tone; message: string; link: string }[]
  timeline: TimelineStage[]
  stats: { active_projects: number; completed_projects: number; open_tasks: number; pending_approvals: number }
  activity: Activity[]
}

export function ClientDetailPage() {
  const { clientId } = useParams()
  const id = Number(clientId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const [editing, setEditing] = useState(false)
  const [newProject, setNewProject] = useState(false)
  const [contactDialog, setContactDialog] = useState<{ contact: Contact | null } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['client', id],
    queryFn: () => api.get<ClientDetail>(`/clients/${id}`),
  })

  const removeContact = useMutation({
    mutationFn: (contact: Contact) => api.delete(`/clients/${id}/contacts/${contact.id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['client', id] })
      toast.success('Contact removed')
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const removeClient = useMutation({
    mutationFn: () => api.delete(`/clients/${id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clients'] })
      toast.success('Client deleted')
      navigate('/clients')
    },
    onError: (e) => {
      toast.error(errorMessage(e))
      setConfirmDelete(false)
    },
  })

  if (isLoading) return <PageLoader />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const client = data.data
  const canEdit = can('clients.edit')

  return (
    <Page>
      <PageHeader
        breadcrumbs={[{ label: 'Clients', to: '/clients' }, { label: client.name }]}
        title={
          <span className="flex items-center gap-2">
            {client.name}
            <Badge tone={clientStatusTone[client.status] ?? 'neutral'}>{CLIENT_STATUSES.find((s) => s.value === client.status)?.label ?? client.status}</Badge>
          </span>
        }
        meta={[client.company, client.industry].filter(Boolean).join(' · ') || undefined}
        actions={
          <>
            {can('projects.create') && (
              <Button size="sm" onClick={() => setNewProject(true)}>
                <Plus /> New project
              </Button>
            )}
            {canEdit && (
              <Button size="sm" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
            )}
            {can('clients.delete') && (
              <DropdownMenu
                trigger={
                  <Button size="icon" aria-label="More">
                    <MoreHorizontal />
                  </Button>
                }
              >
                <MenuItem icon={<Trash2 />} danger onSelect={() => setConfirmDelete(true)} disabled={data.projects.length > 0}>
                  Delete client{data.projects.length > 0 ? ' (has projects)' : ''}
                </MenuItem>
              </DropdownMenu>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-4">
            <Stat label="Active projects" value={data.stats.active_projects} />
            <Stat label="Completed" value={data.stats.completed_projects} />
            <Stat label="Open tasks" value={data.stats.open_tasks} />
            <Stat label="Pending approvals" value={data.stats.pending_approvals} />
          </Card>

          {data.attention.length > 0 && (
            <Card>
              <CardHeader title="Needs attention" />
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {data.attention.map((item, i) => (
                  <li key={i}>
                    <Link to={item.link} className="group flex items-center gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-900/60">
                      <span className={cn('size-2 rounded-full', item.tone === 'warning' ? 'bg-amber-500' : item.tone === 'danger' ? 'bg-red-500' : 'bg-sky-500')} />
                      <span className="flex-1">{item.message}</span>
                      <ArrowRight className="size-3.5 text-slate-300 group-hover:text-slate-600" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {can('files.view') && <ClientFiles clientId={client.id} />}
          <Card>
            <CardHeader title="Projects" meta={data.projects.length} />
            {data.projects.length === 0 ? (
              <EmptyState
                title="No projects yet"
                action={
                  can('projects.create') && (
                    <Button size="sm" onClick={() => setNewProject(true)}>
                      <Plus /> New project
                    </Button>
                  )
                }
              />
            ) : (
              <ProjectTable projects={data.projects} showClient={false} />
            )}
          </Card>

          <Card>
            <CardHeader title="Lifecycle" />
            <ol className="flex gap-0 overflow-x-auto px-3 py-4">
              {data.timeline.map((stage, index) => (
                <li key={stage.key} className="relative flex min-w-28 flex-1 flex-col items-center text-center">
                  {index > 0 && <span className={cn('absolute top-2 right-1/2 h-px w-full', stage.state === 'done' || stage.state === 'current' ? 'bg-slate-400' : 'bg-slate-200 dark:bg-slate-800')} />}
                  <span
                    className={cn(
                      'relative z-10 flex size-4 items-center justify-center rounded-full border',
                      stage.state === 'done' && 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900',
                      stage.state === 'current' && 'border-accent-600 bg-white ring-2 ring-accent-600/20 dark:bg-slate-900',
                      (stage.state === 'upcoming' || stage.state === 'future') && 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900',
                    )}
                  >
                    {stage.state === 'done' && <Check className="size-2.5" strokeWidth={3} />}
                    {stage.state === 'current' && <span className="size-1.5 rounded-full bg-accent-600" />}
                  </span>
                  <span className={cn('mt-1.5 text-xs font-medium', stage.state === 'future' && 'text-slate-400')}>{stage.label}</span>
                  <span className="text-[11px] text-slate-500">{stage.date ? formatDate(stage.date) : (stage.note ?? '')}</span>
                </li>
              ))}
            </ol>
          </Card>

          <Card>
            <CardHeader title="Activity" />
            <ActivityFeed items={data.activity} />
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <DefinitionList
                items={[
                  { label: 'Email', value: client.email ? <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1 hover:underline"><Mail className="size-3" />{client.email}</a> : '—' },
                  { label: 'Phone', value: client.phone ? <span className="inline-flex items-center gap-1"><Phone className="size-3" />{client.phone}</span> : '—' },
                  {
                    label: 'Website',
                    value: client.website ? (
                      <a href={client.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:underline">
                        <Globe className="size-3" />
                        {client.website.replace(/^https?:\/\//, '')}
                      </a>
                    ) : (
                      '—'
                    ),
                  },
                  { label: 'Address', value: client.address ?? '—' },
                  { label: 'Client since', value: formatDate(client.created_at, { month: 'short', day: 'numeric', year: 'numeric' }) },
                ]}
              />
              {client.notes && (
                <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="mb-1 text-xs font-medium text-slate-500">Internal notes</p>
                  <p className="text-sm whitespace-pre-wrap">{client.notes}</p>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Contacts"
              meta={client.contacts?.length}
              actions={
                canEdit && (
                  <Button size="xs" variant="ghost" onClick={() => setContactDialog({ contact: null })}>
                    <Plus /> Add
                  </Button>
                )
              }
            />
            {!client.contacts?.length ? (
              <p className="px-3 py-6 text-center text-sm text-slate-400">No contacts yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {client.contacts.map((contact) => (
                  <li key={contact.id} className="flex items-start gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-medium">
                        {contact.name}
                        {contact.is_primary && <Badge>Primary</Badge>}
                      </p>
                      <p className="truncate text-xs text-slate-500">{[contact.position, contact.email, contact.phone].filter(Boolean).join(' · ')}</p>
                    </div>
                    {canEdit && (
                      <DropdownMenu
                        trigger={
                          <Button size="icon" aria-label={`Actions for ${contact.name}`}>
                            <MoreHorizontal />
                          </Button>
                        }
                      >
                        <MenuItem icon={<Pencil />} onSelect={() => setContactDialog({ contact })}>
                          Edit
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem icon={<Trash2 />} danger onSelect={() => removeContact.mutate(contact)}>
                          Remove
                        </MenuItem>
                      </DropdownMenu>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <ClientFormDialog open={editing} onOpenChange={setEditing} client={client} />
      <ProjectFormDialog open={newProject} onOpenChange={setNewProject} clientId={client.id} onSaved={(project) => navigate(`/projects/${project.id}`)} />
      <ContactFormDialog open={Boolean(contactDialog)} onOpenChange={(open) => !open && setContactDialog(null)} contact={contactDialog?.contact} clientId={client.id} />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${client.name}?`}
        description="This permanently removes the client and its contacts. Clients with projects must be archived instead."
        confirmLabel="Delete client"
        confirmText={client.name}
        loading={removeClient.isPending}
        onConfirm={() => removeClient.mutate()}
      />
    </Page>
  )
}
