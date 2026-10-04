import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/form'
import { api, applyFormErrors, errorMessage } from '@/lib/api'
import type { Client, Resource } from '@/lib/types'

const optionalUrl = z.union([z.literal(''), z.url('Enter a full URL, e.g. https://example.com')])
const optionalEmail = z.union([z.literal(''), z.email('Enter a valid email')])

const schema = z.object({
  name: z.string().trim().min(1, 'Client name is required').max(150),
  company: z.string().max(150),
  email: optionalEmail,
  phone: z.string().max(50),
  website: optionalUrl,
  industry: z.string().max(100),
  status: z.enum(['lead', 'active', 'inactive', 'archived']),
  address: z.string().max(1000),
  notes: z.string().max(5000),
  contact_name: z.string().max(150),
  contact_email: optionalEmail,
  contact_position: z.string().max(100),
})

type Values = z.infer<typeof schema>

export const CLIENT_STATUSES = [
  { value: 'lead', label: 'Lead' },
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'archived', label: 'Archived' },
] as const

function toValues(client?: Client | null): Values {
  return {
    name: client?.name ?? '',
    company: client?.company ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    website: client?.website ?? '',
    industry: client?.industry ?? '',
    status: (client?.status as Values['status']) ?? 'active',
    address: client?.address ?? '',
    notes: client?.notes ?? '',
    contact_name: '',
    contact_email: '',
    contact_position: '',
  }
}

const orNull = (value: string) => (value.trim() ? value.trim() : null)

export function ClientFormDialog({ open, onOpenChange, client, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; client?: Client | null; onSaved?: (client: Client) => void }) {
  const queryClient = useQueryClient()
  const editing = Boolean(client)
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({ mode: 'onTouched', resolver: zodResolver(schema), defaultValues: toValues(client) })
  const { errors } = formState

  useEffect(() => {
    if (open) reset(toValues(client))
  }, [open, client, reset])

  const mutation = useMutation({
    mutationFn: (values: Values) => {
      const body: Record<string, unknown> = {
        name: values.name.trim(),
        company: orNull(values.company),
        email: orNull(values.email),
        phone: orNull(values.phone),
        website: orNull(values.website),
        industry: orNull(values.industry),
        status: values.status,
        address: orNull(values.address),
        notes: orNull(values.notes),
      }
      if (!editing && values.contact_name.trim()) {
        body.contact = { name: values.contact_name.trim(), email: orNull(values.contact_email), position: orNull(values.contact_position) }
      }
      return editing ? api.patch<Resource<Client>>(`/clients/${client!.id}`, body) : api.post<Resource<Client>>('/clients', body)
    },
    onSuccess: ({ data }) => {
      void queryClient.invalidateQueries({ queryKey: ['clients'] })
      void queryClient.invalidateQueries({ queryKey: ['client', data.id] })
      toast.success(editing ? 'Client updated' : `${data.name} added`)
      onOpenChange(false)
      onSaved?.(data)
    },
    onError: (error) => {
      if (!applyFormErrors(error, setError)) toast.error(errorMessage(error))
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? `Edit ${client!.name}` : 'New client'}
      size="lg"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="client-form" loading={mutation.isPending}>
            {editing ? 'Save changes' : 'Create client'}
          </Button>
        </>
      }
    >
      <form id="client-form" onSubmit={handleSubmit((values) => mutation.mutate(values))} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Field label="Client name" error={errors.name?.message}>
          {(id) => <Input id={id} {...register('name')} autoFocus placeholder="Acme Corporation" />}
        </Field>
        <Field label="Company / legal name" optional error={errors.company?.message}>
          {(id) => <Input id={id} {...register('company')} />}
        </Field>
        <Field label="Email" optional error={errors.email?.message}>
          {(id) => <Input id={id} type="email" {...register('email')} placeholder="hello@acme.com" />}
        </Field>
        <Field label="Phone" optional error={errors.phone?.message}>
          {(id) => <Input id={id} {...register('phone')} />}
        </Field>
        <Field label="Website" optional error={errors.website?.message}>
          {(id) => <Input id={id} {...register('website')} placeholder="https://acme.com" />}
        </Field>
        <Field label="Industry" optional error={errors.industry?.message}>
          {(id) => <Input id={id} {...register('industry')} placeholder="Retail" />}
        </Field>
        <Field label="Status" error={errors.status?.message}>
          {(id) => (
            <Select id={id} {...register('status')}>
              {CLIENT_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Address" optional error={errors.address?.message}>
          {(id) => <Input id={id} {...register('address')} />}
        </Field>
        <Field label="Internal notes" optional className="sm:col-span-2" hint="Never shown to the client." error={errors.notes?.message}>
          {(id) => <Textarea id={id} {...register('notes')} rows={3} />}
        </Field>

        {!editing && (
          <fieldset className="grid gap-3 border-t border-slate-200 pt-3 sm:col-span-2 sm:grid-cols-3 dark:border-slate-800">
            <legend className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Primary contact (optional)</legend>
            <Field label="Name" error={errors.contact_name?.message}>
              {(id) => <Input id={id} {...register('contact_name')} />}
            </Field>
            <Field label="Email" error={errors.contact_email?.message}>
              {(id) => <Input id={id} type="email" {...register('contact_email')} />}
            </Field>
            <Field label="Position" error={errors.contact_position?.message}>
              {(id) => <Input id={id} {...register('contact_position')} placeholder="Product owner" />}
            </Field>
          </fieldset>
        )}
      </form>
    </Dialog>
  )
}
