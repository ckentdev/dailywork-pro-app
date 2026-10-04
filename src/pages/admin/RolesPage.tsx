import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Lock, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { Fragment, useState } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/auth/AuthProvider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { ErrorState, PageLoader } from '@/components/ui/feedback'
import { Checkbox, Field, Input, Select } from '@/components/ui/form'
import { DropdownMenu, MenuItem, Tooltip } from '@/components/ui/menu'
import { Page, PageHeader } from '@/components/ui/page'
import { useRoles } from '@/hooks/useData'
import { api, errorMessage } from '@/lib/api'
import type { PermissionGroup, Resource, Role } from '@/lib/types'
import { cn, humanize } from '@/lib/utils'

export function RolesPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canManage = can('roles.manage')
  const { data: roles, isLoading, error, refetch } = useRoles()
  const { data: groups } = useQuery({
    queryKey: ['permissions'],
    queryFn: () => api.get<Resource<PermissionGroup[]>>('/permissions').then((r) => r.data),
    staleTime: Infinity,
  })
  const [draft, setDraft] = useState<Record<number, string[]>>({})
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<Role | null>(null)

  const save = useMutation({
    mutationFn: async () => {
      for (const [roleId, permissions] of Object.entries(draft)) await api.patch(`/roles/${roleId}`, { permissions })
    },
    onSuccess: () => {
      toast.success('Permissions saved')
      setDraft({})
      void queryClient.invalidateQueries({ queryKey: ['roles'] })
      void queryClient.invalidateQueries({ queryKey: ['session'] })
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const remove = useMutation({
    mutationFn: (role: Role) => api.delete(`/roles/${role.id}`),
    onSuccess: () => {
      toast.success('Role deleted')
      setDeleting(null)
      void queryClient.invalidateQueries({ queryKey: ['roles'] })
    },
    onError: (e) => {
      toast.error(errorMessage(e))
      setDeleting(null)
    },
  })

  if (isLoading || !groups) return <PageLoader />
  if (error || !roles) return <ErrorState error={error} onRetry={() => void refetch()} />

  const permissionsOf = (role: Role) => draft[role.id] ?? role.permissions ?? []
  const editable = (role: Role) => canManage && role.slug !== 'owner'
  const toggle = (role: Role, key: string) => {
    const current = permissionsOf(role)
    const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key]
    setDraft((d) => ({ ...d, [role.id]: next }))
  }
  const toggleGroup = (role: Role, keys: string[], on: boolean) => {
    const current = new Set(permissionsOf(role))
    for (const key of keys) {
      if (on) current.add(key)
      else current.delete(key)
    }
    setDraft((d) => ({ ...d, [role.id]: [...current] }))
  }
  const dirtyCount = Object.keys(draft).length

  return (
    <Page className="max-w-none">
      <PageHeader
        breadcrumbs={[{ label: 'Administration', to: '/admin' }, { label: 'Roles & permissions' }]}
        title="Roles & permissions"
        meta="Organization roles. Project roles and access levels further limit what someone can do inside each project."
        actions={
          canManage && (
            <Button variant="primary" size="sm" onClick={() => setCreating(true)}>
              <Plus /> New role
            </Button>
          )
        }
      />
      <Card className="overflow-hidden">
        <div className="max-h-[calc(100dvh-220px)] overflow-auto scrollbar-thin">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900">
              <tr>
                <th className="sticky left-0 z-20 min-w-64 border-b border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-900">Permission</th>
                {roles.map((role) => (
                  <th key={role.id} className={cn('min-w-28 border-b border-l border-slate-200 px-2 py-2 text-left align-bottom dark:border-slate-800', draft[role.id] && 'bg-amber-50 dark:bg-amber-950/30')}>
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <p className="text-xs font-semibold">{role.name}</p>
                        <p className="text-[11px] font-normal text-slate-500">
                          {role.users_count ?? 0} user{role.users_count === 1 ? '' : 's'}
                        </p>
                        <div className="mt-1 flex gap-1">
                          {role.is_system && (
                            <Tooltip content={role.slug === 'owner' ? 'The Owner role always has every permission.' : 'Built-in role: permissions can be changed, but it cannot be renamed or deleted.'}>
                              <span>
                                <Badge>{role.slug === 'owner' ? <Lock className="size-3" /> : 'System'}</Badge>
                              </span>
                            </Tooltip>
                          )}
                          {role.is_external && <Badge tone="info">External</Badge>}
                        </div>
                      </div>
                      {canManage && !role.is_system && (
                        <DropdownMenu
                          trigger={
                            <Button size="icon" className="size-5" aria-label={`Actions for ${role.name}`}>
                              <MoreHorizontal />
                            </Button>
                          }
                        >
                          <MenuItem icon={<Trash2 />} danger onSelect={() => setDeleting(role)}>
                            Delete role
                          </MenuItem>
                        </DropdownMenu>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => (
                <Fragment key={group.group}>
                  <tr>
                    <td className="sticky left-0 border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">{humanize(group.group)}</td>
                    {roles.map((role) => {
                      const keys = group.permissions.filter((p) => !(role.is_external && p.internal_only)).map((p) => p.key)
                      const all = keys.length > 0 && keys.every((k) => permissionsOf(role).includes(k) || role.slug === 'owner')
                      return (
                        <td key={role.id} className="border-b border-l border-slate-200 bg-slate-100/80 px-2 py-1.5 dark:border-slate-800 dark:bg-slate-800/60">
                          {editable(role) && keys.length > 0 && (
                            <button type="button" className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100" onClick={() => toggleGroup(role, keys, !all)}>
                              {all ? 'None' : 'All'}
                            </button>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                  {group.permissions.map((permission) => (
                    <tr key={permission.key} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                      <td className="sticky left-0 border-b border-slate-100 bg-white px-3 py-1.5 dark:border-slate-800/70 dark:bg-slate-900">
                        <p>{permission.description}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {permission.key}
                          {permission.internal_only && ' · internal only'}
                        </p>
                      </td>
                      {roles.map((role) => {
                        const blocked = role.is_external && permission.internal_only
                        const checked = role.slug === 'owner' || permissionsOf(role).includes(permission.key)
                        return (
                          <td key={role.id} className={cn('border-b border-l border-slate-100 px-2 py-1.5 dark:border-slate-800/70', draft[role.id] && 'bg-amber-50/50 dark:bg-amber-950/20')}>
                            {blocked ? (
                              <Tooltip content="External roles can never have internal-only permissions.">
                                <span className="text-xs text-slate-300 dark:text-slate-600">—</span>
                              </Tooltip>
                            ) : (
                              <Checkbox checked={checked} disabled={!editable(role)} onCheckedChange={() => toggle(role, permission.key)} aria-label={`${permission.key} for ${role.name}`} />
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {dirtyCount > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-amber-50 px-3 py-2 dark:border-slate-800 dark:bg-amber-950/30">
            <span className="text-sm">
              Unsaved changes to {dirtyCount} role{dirtyCount === 1 ? '' : 's'}. Changes apply immediately to everyone with the role and are audit-logged.
            </span>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setDraft({})}>
                Discard
              </Button>
              <Button size="sm" variant="primary" loading={save.isPending} onClick={() => save.mutate()}>
                Save changes
              </Button>
            </div>
          </div>
        )}
      </Card>

      {creating && <CreateRoleDialog roles={roles} onClose={() => setCreating(false)} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description={deleting?.users_count ? `${deleting.users_count} user(s) still have this role. Reassign them first.` : 'This role has no users and can be deleted safely.'}
        confirmLabel="Delete role"
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting)}
      />
    </Page>
  )
}

function CreateRoleDialog({ roles, onClose }: { roles: Role[]; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isExternal, setIsExternal] = useState(false)
  const [copyFrom, setCopyFrom] = useState('')

  const create = useMutation({
    mutationFn: () => api.post('/roles', { name: name.trim(), description: description.trim() || null, is_external: isExternal, permissions: roles.find((r) => String(r.id) === copyFrom)?.permissions ?? [] }),
    onSuccess: () => {
      toast.success('Role created. Pick its permissions in the matrix.')
      void queryClient.invalidateQueries({ queryKey: ['roles'] })
      onClose()
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="New role"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim()} loading={create.isPending} onClick={() => create.mutate()}>
            Create role
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Senior developer" />}</Field>
        <Field label="Description" optional>
          {(id) => <Input id={id} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
        <Field label="Start from" optional hint="Copies that role's permissions; you can adjust them afterwards.">
          {(id) => (
            <Select id={id} value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)}>
              <option value="">No permissions</option>
              {roles
                .filter((r) => r.slug !== 'owner')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
            </Select>
          )}
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={isExternal} onCheckedChange={setIsExternal} className="mt-0.5" />
          <span>
            External role
            <span className="block text-xs text-slate-500">For clients and outside collaborators. They only see shared items and can never receive internal-only permissions.</span>
          </span>
        </label>
      </div>
    </Dialog>
  )
}
