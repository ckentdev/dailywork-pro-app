import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Eye, EyeOff, FileCode, Key, KeyRound, Lock, Plus, Unlock } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { toast } from 'sonner'
import { Gate } from '@/auth/guards'
import { useAuth } from '@/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui/feedback'
import { Field, Input, SearchInput, Textarea } from '@/components/ui/form'
import { Page, PageHeader, Table, Td, Th, Toolbar, Tr } from '@/components/ui/page'
import { api, errorMessage } from '@/lib/api'
import type { Resource } from '@/lib/types'

type VaultKind = 'login' | 'api_key' | 'env'

interface VaultAccount {
  id: number
  kind: VaultKind
  name: string
  url: string | null
  username: string | null
  email: string | null
  has_password: boolean
  has_pin: boolean
  unlocked: boolean
  description: string | null
}

interface VaultSecret {
  username: string | null
  email: string | null
  password: string | null
}

interface AccountForm {
  name: string
  url: string
  username: string
  email: string
  password: string
  description: string
}

const emptyForm: AccountForm = { name: '', url: '', username: '', email: '', password: '', description: '' }

const KINDS = {
  login: {
    title: 'Credentials',
    icon: KeyRound,
    meta: 'Links, usernames, and passwords. A PIN on a row locks that row only, and the PIN is stored as a hash.',
    empty: 'Save a link, username, email, and password for a client tool or service.',
    secret: 'Password',
    newLabel: 'Account',
  },
  api_key: {
    title: 'API keys',
    icon: Key,
    meta: 'Keys for services this organization uses. A PIN on a row locks that key, and the PIN is stored as a hash.',
    empty: 'Save an API key. The key stays encrypted until you show it.',
    secret: 'Key',
    newLabel: 'API key',
  },
  env: {
    title: 'ENV files',
    icon: FileCode,
    meta: '.env files for an environment. A PIN on a row locks that file, and the PIN is stored as a hash.',
    empty: 'Save a .env file. The contents stay encrypted until you show them.',
    secret: 'Contents',
    newLabel: 'Env file',
  },
} as const

export function AccountsPage() {
  return <VaultPage kind="login" />
}

export function ApiKeysPage() {
  return <VaultPage kind="api_key" />
}

export function EnvFilesPage() {
  return <VaultPage kind="env" />
}

function VaultPage({ kind }: { kind: VaultKind }) {
  const copy = KINDS[kind]
  const { can } = useAuth()
  const manage = can('vault.manage')
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<VaultAccount | 'new' | null>(null)
  const [removing, setRemoving] = useState<VaultAccount | null>(null)
  const [pinTarget, setPinTarget] = useState<{ account: VaultAccount; mode: 'set' | 'change' | 'remove' | 'unlock' | 'reset' } | null>(null)
  const [shown, setShown] = useState<Record<number, string>>({})

  const accounts = useQuery({
    queryKey: ['vault', kind, search],
    queryFn: () => api.get<Resource<VaultAccount[]>>('/vault/accounts', { kind, search: search || undefined }).then((response) => response.data),
  })

  const refresh = () => {
    setShown({})
    return queryClient.invalidateQueries({ queryKey: ['vault', kind] })
  }

  const reveal = async (account: VaultAccount) => {
    if (shown[account.id] !== undefined) {
      setShown((current) => {
        const next = { ...current }
        delete next[account.id]
        return next
      })
      return
    }
    try {
      const secret = await api.post<Resource<VaultSecret>>(`/vault/accounts/${account.id}/secret`, {})
      setShown((current) => ({ ...current, [account.id]: secret.data.password ?? '' }))
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const copySecret = async (account: VaultAccount) => {
    try {
      const value = shown[account.id] ?? (await api.post<Resource<VaultSecret>>(`/vault/accounts/${account.id}/secret`, {})).data.password ?? ''
      await navigator.clipboard.writeText(value)
      toast.success(`${copy.secret} copied`)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  const lock = useMutation({
    mutationFn: (account: VaultAccount) => api.post(`/vault/accounts/${account.id}/lock`, {}),
    onSuccess: () => void refresh(),
    onError: (error) => toast.error(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (account: VaultAccount) => api.delete(`/vault/accounts/${account.id}`),
    onSuccess: () => {
      toast.success(`${copy.newLabel} removed`)
      setRemoving(null)
      void refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <Gate permissions={['vault.view']} internalOnly>
      <Page>
        <PageHeader
          title={copy.title}
          meta={copy.meta}
          breadcrumbs={[{ label: 'Accounts', to: '/library/accounts' }, { label: copy.title }]}
          actions={
            manage ? (
              <Button variant="primary" onClick={() => setEditing('new')}>
                <Plus /> {copy.newLabel}
              </Button>
            ) : undefined
          }
        />
        <Toolbar>
          <SearchInput value={search} onChange={setSearch} placeholder={`Search ${copy.title}`} className="w-64" />
        </Toolbar>
        <Card>
          {accounts.isError ? (
            <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />
          ) : accounts.isLoading || !accounts.data ? (
            <SkeletonRows />
          ) : accounts.data.length === 0 ? (
            <EmptyState icon={copy.icon} title={`No ${copy.title} yet`} hint={copy.empty} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Name</Th>
                  {kind !== 'env' && <Th>Link</Th>}
                  {kind === 'login' && <Th>Username</Th>}
                  {kind === 'login' && <Th>Email</Th>}
                  <Th>{copy.secret}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {accounts.data.map((account) => (
                  <Tr key={account.id}>
                    <Td>
                      <span className="font-medium">{account.name}</span>
                      {account.description && <span className="mt-0.5 block text-sm text-text-muted">{account.description}</span>}
                    </Td>
                    {kind !== 'env' && (
                      <Td>
                        {account.url ? (
                          <a href={account.url.startsWith('http') ? account.url : `https://${account.url}`} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            {account.url.replace(/^https?:\/\//, '')}
                          </a>
                        ) : (
                          '—'
                        )}
                      </Td>
                    )}
                    {kind === 'login' && <Td>{account.unlocked ? (account.username ?? '—') : 'Locked'}</Td>}
                    {kind === 'login' && <Td>{account.unlocked ? (account.email ?? '—') : 'Locked'}</Td>}
                    <Td>
                      {!account.unlocked ? (
                        'Locked'
                      ) : shown[account.id] !== undefined ? (
                        <span className="block max-w-xs whitespace-pre-wrap break-all font-mono text-sm">{shown[account.id] || '—'}</span>
                      ) : account.has_password ? (
                        '••••••••'
                      ) : (
                        '—'
                      )}
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        {account.has_pin && !account.unlocked && (
                          <Button size="sm" onClick={() => setPinTarget({ account, mode: 'unlock' })}>
                            <Unlock /> Unlock
                          </Button>
                        )}
                        {account.unlocked && account.has_password && (
                          <Button size="icon" aria-label={shown[account.id] !== undefined ? `Hide ${copy.secret.toLowerCase()}` : `Show ${copy.secret.toLowerCase()}`} onClick={() => void reveal(account)}>
                            {shown[account.id] !== undefined ? <EyeOff /> : <Eye />}
                          </Button>
                        )}
                        {account.unlocked && account.has_password && (
                          <Button size="icon" aria-label={`Copy ${copy.secret.toLowerCase()}`} onClick={() => void copySecret(account)}>
                            <Copy />
                          </Button>
                        )}
                        {account.has_pin && account.unlocked && (
                          <Button size="icon" aria-label="Lock row" onClick={() => lock.mutate(account)}>
                            <Lock />
                          </Button>
                        )}
                        {manage && account.unlocked && (
                          <Button size="sm" onClick={() => setPinTarget({ account, mode: account.has_pin ? 'change' : 'set' })}>
                            PIN
                          </Button>
                        )}
                        {manage && account.unlocked && (
                          <Button size="sm" onClick={() => setEditing(account)}>
                            Edit
                          </Button>
                        )}
                        {manage && account.unlocked && (
                          <Button size="sm" onClick={() => setRemoving(account)}>
                            Delete
                          </Button>
                        )}
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        {editing && (
          <AccountDialog
            kind={kind}
            account={editing === 'new' ? null : editing}
            onClose={() => setEditing(null)}
            onSaved={() => void refresh()}
          />
        )}
        {pinTarget && (
          <PinDialog
            kind={kind}
            account={pinTarget.account}
            mode={pinTarget.mode}
            onClose={() => setPinTarget(null)}
            onForgot={() => setPinTarget({ account: pinTarget.account, mode: 'reset' })}
            onSaved={() => void refresh()}
          />
        )}
        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(next) => !next && setRemoving(null)}
          title={removing ? `Remove ${removing.name}?` : `Remove ${copy.newLabel}`}
          description="This row is deleted from the organization."
          confirmLabel="Remove"
          loading={remove.isPending}
          onConfirm={() => removing && remove.mutate(removing)}
        />
      </Page>
    </Gate>
  )
}

function AccountDialog({ kind, account, onClose, onSaved }: { kind: VaultKind; account: VaultAccount | null; onClose: () => void; onSaved: () => void }) {
  const copy = KINDS[kind]
  const [form, setForm] = useState<AccountForm>(
    account
      ? { name: account.name, url: account.url ?? '', username: account.username ?? '', email: account.email ?? '', password: '', description: account.description ?? '' }
      : emptyForm,
  )
  const save = useMutation({
    mutationFn: () => {
      const body = {
        kind,
        name: form.name.trim(),
        url: kind === 'env' ? null : form.url.trim() || null,
        username: kind === 'login' ? form.username.trim() || null : null,
        email: kind === 'login' ? form.email.trim() || null : null,
        description: form.description.trim() || null,
        ...(account && form.password === '' ? {} : { password: form.password || null }),
      }
      return account ? api.patch(`/vault/accounts/${account.id}`, body) : api.post('/vault/accounts', body)
    },
    onSuccess: () => {
      toast.success(account ? `${copy.newLabel} updated` : `${copy.newLabel} saved`)
      onSaved()
      onClose()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const set = (key: keyof AccountForm) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((current) => ({ ...current, [key]: event.target.value }))

  return (
    <Dialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={account ? `Edit ${copy.newLabel}` : `New ${copy.newLabel}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} disabled={form.name.trim() === ''} onClick={() => save.mutate()}>
            Save
          </Button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <Field label="Name" required>
          {(id) => <Input id={id} value={form.name} onChange={set('name')} required autoFocus placeholder={kind === 'login' ? 'Client CMS' : kind === 'api_key' ? 'Maps API' : 'Production'} />}
        </Field>
        {kind !== 'env' && (
          <Field label="Link">
            {(id) => <Input id={id} value={form.url} onChange={set('url')} placeholder={kind === 'login' ? 'https://cms.example.com' : 'https://maps.example.com'} />}
          </Field>
        )}
        {kind === 'login' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Username">
              {(id) => <Input id={id} value={form.username} onChange={set('username')} autoComplete="off" placeholder="jordan" />}
            </Field>
            <Field label="Email">
              {(id) => <Input id={id} type="email" value={form.email} onChange={set('email')} autoComplete="off" placeholder="you@company.com" />}
            </Field>
          </div>
        )}
        <Field label={copy.secret} hint={account ? `Leave blank to keep the saved ${copy.secret.toLowerCase()}.` : undefined}>
          {(id) =>
            kind === 'env' ? (
              <Textarea id={id} value={form.password} onChange={set('password')} className="min-h-40 font-mono" placeholder={'APP_NAME=Dailywork\nAPP_KEY='} />
            ) : (
              <Input id={id} type="password" value={form.password} onChange={set('password')} autoComplete="new-password" placeholder={account ? '••••••••' : copy.secret} />
            )
          }
        </Field>
        <Field label="Description">
          {(id) => <Textarea id={id} value={form.description} onChange={set('description')} placeholder={kind === 'env' ? 'Which environment this file is for' : 'What this is for'} />}
        </Field>
      </form>
    </Dialog>
  )
}

function PinDialog({
  kind,
  account,
  mode,
  onClose,
  onForgot,
  onSaved,
}: {
  kind: VaultKind
  account: VaultAccount
  mode: 'set' | 'change' | 'remove' | 'unlock' | 'reset'
  onClose: () => void
  onForgot: () => void
  onSaved: () => void
}) {
  const copy = KINDS[kind]
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [password, setPassword] = useState('')
  const digits = (value: string) => value.replace(/\D/g, '').slice(0, 8)

  const save = useMutation({
    mutationFn: (intent: 'save' | 'remove' = 'save') => {
      if (mode === 'unlock') return api.post(`/vault/accounts/${account.id}/unlock`, { pin: current })
      if (mode === 'reset') return api.post(`/vault/accounts/${account.id}/pin/reset`, { password })
      if (intent === 'remove' || mode === 'remove') return api.patch(`/vault/accounts/${account.id}`, { remove_pin: true, current_pin: current })
      return api.patch(`/vault/accounts/${account.id}`, {
        pin: next,
        pin_confirmation: confirm,
        ...(mode === 'change' ? { current_pin: current } : {}),
      })
    },
    onSuccess: (_data, intent) => {
      const removed = intent === 'remove' || mode === 'remove' || mode === 'reset'
      toast.success(mode === 'unlock' ? `${account.name} unlocked` : removed ? 'PIN removed' : 'PIN saved')
      onSaved()
      onClose()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const title = mode === 'unlock' ? `Unlock ${account.name}` : mode === 'set' ? 'Add a PIN' : mode === 'change' ? 'Change PIN' : mode === 'remove' ? 'Remove PIN' : 'Reset PIN'
  const ready =
    mode === 'reset' ? password.length > 0 : mode === 'unlock' || mode === 'remove' ? current.length >= 4 : next.length >= 4 && next === confirm && (mode === 'set' || current.length >= 4)

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={
        mode === 'reset'
          ? `Enter your Dailywork password to remove the PIN on this ${copy.newLabel}.`
          : 'Use 4 to 8 digits. This PIN locks only this row, and it is stored as a hash.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {mode === 'unlock' && (
            <Button onClick={onForgot}>Forgot PIN</Button>
          )}
          {mode === 'change' && (
            <Button onClick={() => save.mutate('remove')} disabled={current.length < 4} loading={save.isPending}>
              Remove PIN
            </Button>
          )}
          <Button variant="primary" loading={save.isPending} disabled={!ready} onClick={() => save.mutate('save')}>
            {mode === 'unlock' ? 'Unlock' : mode === 'remove' || mode === 'reset' ? 'Remove PIN' : 'Save PIN'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {mode === 'reset' ? (
          <Field label="Dailywork password" required>
            {(id) => <Input id={id} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" autoFocus />}
          </Field>
        ) : (
          <>
            {mode !== 'set' && (
              <Field label={mode === 'unlock' ? 'PIN' : 'Current PIN'} required>
                {(id) => <Input id={id} type="password" inputMode="numeric" autoComplete="off" value={current} onChange={(event) => setCurrent(digits(event.target.value))} autoFocus />}
              </Field>
            )}
            {(mode === 'set' || mode === 'change') && (
              <>
                <Field label="New PIN" required>
                  {(id) => <Input id={id} type="password" inputMode="numeric" autoComplete="off" value={next} onChange={(event) => setNext(digits(event.target.value))} autoFocus={mode === 'set'} />}
                </Field>
                <Field label="Confirm PIN" required>
                  {(id) => <Input id={id} type="password" inputMode="numeric" autoComplete="off" value={confirm} onChange={(event) => setConfirm(digits(event.target.value))} />}
                </Field>
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
