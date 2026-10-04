import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'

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
