import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { useClientOptions } from '@/hooks/useData'
import { api, ApiError, errorMessage } from '@/lib/api'
import type { Contact } from '@/lib/types'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  contact?: Contact | null
  /** Fixed client; when omitted the user picks one. */
  clientId?: number
}

export function ContactFormDialog(props: Props) {
  if (!props.open) return null
  return <ContactForm key={props.contact?.id ?? 'new'} {...props} />
}

function ContactForm({ open, onOpenChange, contact, clientId }: Props) {
  const queryClient = useQueryClient()
  const { data: clients = [] } = useClientOptions()
  const [form, setForm] = useState({
    client_id: String(contact?.client_id ?? clientId ?? ''),
    name: contact?.name ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    position: contact?.position ?? '',
    is_primary: contact?.is_primary ?? false,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const mutation = useMutation({
    mutationFn: () => {
      const body = { name: form.name.trim(), email: form.email || null, phone: form.phone || null, position: form.position || null, is_primary: form.is_primary }
      return contact ? api.patch(`/clients/${contact.client_id}/contacts/${contact.id}`, body) : api.post(`/clients/${form.client_id}/contacts`, body)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contacts'] })
      void queryClient.invalidateQueries({ queryKey: ['client'] })
      void queryClient.invalidateQueries({ queryKey: ['clients'] })
      toast.success(contact ? 'Contact updated' : 'Contact added')
      onOpenChange(false)
    },
    onError: (error) => {
      if (error instanceof ApiError && error.isValidation) setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])))
      else toast.error(errorMessage(error))
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'New contact'}
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={mutation.isPending} disabled={!form.name.trim() || !form.client_id} onClick={() => mutation.mutate()}>
            {contact ? 'Save' : 'Add contact'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {!clientId && !contact && (
          <Field label="Client" className="sm:col-span-2">
            {(id) => (
              <Select id={id} value={form.client_id} onChange={(e) => set({ client_id: e.target.value })}>
                <option value="">Select a client…</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Name" error={errors.name}>
          {(id) => <Input id={id} value={form.name} onChange={(e) => set({ name: e.target.value })} autoFocus />}
        </Field>
        <Field label="Position" optional error={errors.position}>
          {(id) => <Input id={id} value={form.position} onChange={(e) => set({ position: e.target.value })} placeholder="Product owner" />}
        </Field>
        <Field label="Email" optional error={errors.email}>
          {(id) => <Input id={id} type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />}
        </Field>
        <Field label="Phone" optional error={errors.phone}>
          {(id) => <Input id={id} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />}
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <Checkbox checked={form.is_primary} onCheckedChange={(is_primary) => set({ is_primary })} />
          Primary contact for this client
        </label>
      </div>
    </Dialog>
  )
}
