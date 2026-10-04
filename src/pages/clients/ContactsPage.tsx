import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { ContactFormDialog } from '@/components/clients/ContactFormDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { SearchInput } from '@/components/ui/form'
import { DropdownMenu, MenuItem } from '@/components/ui/menu'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { useDebounce } from '@/hooks/useDebounce'
import { api, errorMessage } from '@/lib/api'
import type { Contact, Resource } from '@/lib/types'
import { ClientTabs } from './ClientsPage'

export function ContactsPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<Contact | null>(null)
  const canEdit = can('clients.edit')

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['contacts', debounced],
    queryFn: () => api.get<Resource<Contact[]>>('/contacts', { search: debounced }).then((r) => r.data),
  })

  const remove = useMutation({
    mutationFn: (contact: Contact) => api.delete(`/clients/${contact.client_id}/contacts/${contact.id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts'] })
      toast.success('Contact removed')
      setDeleting(null)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Page>
      <PageHeader
        title="Clients"
        actions={
          canEdit && (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus /> New contact
            </Button>
          )
        }
      />
      <ClientTabs />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search contacts…" className="w-64" />
      </Toolbar>
      <Card>
        {error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <SkeletonRows rows={8} />
        ) : data.length === 0 ? (
          <EmptyState icon={Users} title={search ? 'No contacts match' : 'No contacts yet'} hint="Contacts are the people you work with at each client." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Client</Th>
                <Th className="hidden md:table-cell">Email</Th>
                <Th className="hidden lg:table-cell">Phone</Th>
                <Th className="w-28" />
                {canEdit && <Th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {data.map((contact) => (
                <Tr key={contact.id}>
                  <Td>
                    <p className="font-medium">{contact.name}</p>
                    {contact.position && <p className="text-xs text-slate-500">{contact.position}</p>}
                  </Td>
                  <Td>
                    {contact.client ? (
                      <Link to={`/clients/${contact.client.id}`} className="hover:underline">
                        {contact.client.name}
                      </Link>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td className="hidden md:table-cell">
                    {contact.email ? (
                      <a href={`mailto:${contact.email}`} className="text-slate-600 hover:underline dark:text-slate-400">
                        {contact.email}
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </Td>
                  <Td className="hidden text-slate-600 lg:table-cell dark:text-slate-400">{contact.phone ?? '—'}</Td>
                  <Td>{contact.is_primary && <Badge>Primary</Badge>}</Td>
                  {canEdit && (
                    <Td>
                      <DropdownMenu
                        trigger={
                          <Button size="icon" aria-label="Contact actions">
                            <MoreHorizontal />
                          </Button>
                        }
                      >
                        <MenuItem icon={<Pencil />} onSelect={() => setEditing(contact)}>
                          Edit
                        </MenuItem>
                        <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(contact)}>
                          Remove
                        </MenuItem>
                      </DropdownMenu>
                    </Td>
                  )}
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <ContactFormDialog open={creating || Boolean(editing)} onOpenChange={(open) => {
          if (open) return
          setCreating(false)
          setEditing(null)
        }} contact={editing} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Remove contact?"
        description={`${deleting?.name} will be removed from ${deleting?.client?.name ?? 'the client'}.`}
        confirmLabel="Remove"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </Page>
  )
}
