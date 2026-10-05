import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/form'
import { api, errorMessage, setOrganizationId } from '@/lib/api'

export function CreateOrganizationDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { switchOrganization } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    setSaving(true)
    setError(undefined)
    try {
      const { data } = await api.post<{ data: { id: number; name: string } }>('/organizations', { name })
      await switchOrganization(data.id)
      toast.success(`${data.name} created`)
      onOpenChange(false)
      setName('')
      navigate('/')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create organization"
      description="A separate workspace with its own clients, projects, people and roles."
      size="sm"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={saving} disabled={!name.trim()} onClick={() => void submit()}>
            Create
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Field label="Organization name" error={error}>
          {(id) => <Input id={id} value={name} onChange={(event) => setName(event.target.value)} placeholder="Acme Software" autoFocus />}
        </Field>
      </form>
    </Dialog>
  )
}

export function RenameOrganizationDialog({ open, onOpenChange, name }: { open: boolean; onOpenChange: (open: boolean) => void; name: string }) {
  const { refresh } = useAuth()
  const [value, setValue] = useState(name)
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setValue(name)
    setError(undefined)
  }, [open, name])

  const submit = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await api.patch('/organization', { name: value.trim() })
      await refresh()
      toast.success('Organization renamed')
      onOpenChange(false)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Rename organization"
      description="This name is shown in the sidebar for everyone in the workspace."
      size="sm"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" loading={saving} disabled={!value.trim() || value.trim() === name} onClick={() => void submit()}>
            Save
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Field label="Organization name" error={error}>
          {(id) => <Input id={id} value={value} onChange={(event) => setValue(event.target.value)} autoFocus />}
        </Field>
      </form>
    </Dialog>
  )
}

export function DeleteOrganizationDialog({ open, onOpenChange, name }: { open: boolean; onOpenChange: (open: boolean) => void; name: string }) {
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setConfirm('')
    setError(undefined)
  }, [open])

  const submit = async () => {
    setSaving(true)
    setError(undefined)
    try {
      const result = await api.delete<{ data: { id: number | null } }>('/organization')
      setOrganizationId(result.data.id)
      await refresh()
      toast.success(`${name} deleted`)
      onOpenChange(false)
      navigate('/')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete organization"
      description={`This permanently deletes ${name}, including its projects, people, and files. Type the organization name to confirm.`}
      size="sm"
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="danger" loading={saving} disabled={confirm !== name} onClick={() => void submit()}>
            Delete
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <Field label="Organization name" error={error}>
          {(id) => <Input id={id} value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder={name} autoFocus />}
        </Field>
      </form>
    </Dialog>
  )
}
