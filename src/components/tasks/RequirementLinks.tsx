import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ListChecks, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Checkbox, Input } from '@/components/ui/form'
import { api, errorMessage } from '@/lib/api'
import type { Requirement, Resource, Task } from '@/lib/types'
import { requirementPath } from '@/lib/requirement-path'
import { cn } from '@/lib/utils'

export function RequirementLinks({ task, heading = true }: { task: Task; heading?: boolean }) {
  const links = task.requirement_links ?? []
  const canLink = Boolean(task.abilities.link_requirements || task.abilities.edit)
  const [open, setOpen] = useState(false)
  const queryClient = useQueryClient()

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['task', task.id] })
    void queryClient.invalidateQueries({ queryKey: ['task', task.id, 'activity'] })
    void queryClient.invalidateQueries({ queryKey: ['requirement'] })
    void queryClient.invalidateQueries({ queryKey: ['requirements'] })
  }

  const remove = useMutation({
    mutationFn: (linkId: number) => api.delete(`/tasks/${task.id}/requirement-links/${linkId}`),
    onSuccess: refresh,
    onError: (error) => toast.error(errorMessage(error)),
  })

  if (links.length === 0 && !canLink) {
    return heading ? null : <p className="text-sm text-slate-400">No requirement is linked.</p>
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        {heading && (
          <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <ListChecks className="size-3.5" /> Requirement
            {links.length > 0 && <span className="font-normal">({links.length})</span>}
          </h3>
        )}
        <div className={cn('flex items-center gap-2', !heading && 'ml-auto')}>
          {task.project && (
            <Link to={`/projects/${task.project.id}/requirements`} className="text-sm font-medium text-primary hover:underline">
              Open requirements
            </Link>
          )}
          {canLink && (
            <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
              <Plus /> Link requirement
            </Button>
          )}
        </div>
      </div>
      {links.length === 0 ? (
        <p className="text-sm text-slate-400">No requirement is linked. Linking is optional.</p>
      ) : (
        <ul className="space-y-1.5">
          {links.map((link) => (
            <li key={link.id} className="flex items-start gap-2 rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-800">
              <div className="min-w-0 flex-1">
                <Link to={requirementPath(link.requirement.id, task.project?.id)} className="mono-id text-xs text-slate-500 hover:underline">
                  {link.requirement.key}
                </Link>
                <Link to={requirementPath(link.requirement.id, task.project?.id)} className="block truncate text-sm hover:underline">
                  {link.requirement.title}
                </Link>
                <p className="text-xs text-slate-500">
                  {link.criterion ? link.criterion.text : 'Entire requirement'}
                  {link.requirement.module ? ` · ${link.requirement.module.name}` : ''}
                </p>
              </div>
              {canLink && (
                <button
                  type="button"
                  className="mt-0.5 text-slate-400 hover:text-red-600"
                  aria-label={`Remove link to ${link.requirement.key}`}
                  onClick={() => remove.mutate(link.id)}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!task.parent && (task.subtasks?.length ?? 0) > 0 && canLink && (
        <p className="text-xs text-slate-400">Open a subtask to link it separately.</p>
      )}
      {open && <LinkRequirementDialog task={task} onOpenChange={setOpen} onLinked={refresh} />}
    </section>
  )
}

function LinkRequirementDialog({ task, onOpenChange, onLinked }: { task: Task; onOpenChange: (open: boolean) => void; onLinked: () => void }) {
  const projectId = task.project?.id
  const [search, setSearch] = useState('')
  const [moduleOnly, setModuleOnly] = useState(Boolean(task.module))
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [entire, setEntire] = useState(false)
  const [picked, setPicked] = useState<string[]>([])

  const { data: requirements = [], isLoading } = useQuery({
    queryKey: ['requirements', 'link-picker', projectId],
    queryFn: () => api.get<Resource<Requirement[]>>('/requirements', { project_id: projectId }).then((response) => response.data),
    enabled: Boolean(projectId),
  })

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase()
    return requirements
      .filter((requirement) => {
        if (moduleOnly && task.module && requirement.module?.id !== task.module.id) return false
        if (!query) return true
        return requirement.title.toLowerCase().includes(query) || requirement.key.toLowerCase().includes(query)
      })
      .sort((a, b) => Number(b.module?.id === task.module?.id) - Number(a.module?.id === task.module?.id))
  }, [requirements, search, moduleOnly, task.module])

  const selected = requirements.find((requirement) => requirement.id === selectedId) ?? null
  const existing = task.requirement_links ?? []
  const alreadyEntire = selected ? existing.some((link) => link.requirement.id === selected.id && !link.criterion_id) : false
  const alreadyCriteria = new Set(
    selected ? existing.filter((link) => link.requirement.id === selected.id && link.criterion_id).map((link) => link.criterion_id as string) : [],
  )
  const jobs = selected
    ? [
        ...(entire && !alreadyEntire ? [{ requirement_id: selected.id }] : []),
        ...picked.filter((id) => !alreadyCriteria.has(id)).map((criterion_id) => ({ requirement_id: selected.id, criterion_id })),
      ]
    : []

  const save = useMutation({
    mutationFn: async () => {
      for (const job of jobs) {
        await api.post(`/tasks/${task.id}/requirement-links`, job)
      }
    },
    onSuccess: () => {
      onOpenChange(false)
      onLinked()
    },
    onError: (error) => {
      onLinked()
      toast.error(errorMessage(error))
    },
  })

  return (
    <Dialog
      open
      size="lg"
      onOpenChange={onOpenChange}
      title={`Link ${task.key}`}
      description="Choose a requirement in this project, then link the whole requirement or specific acceptance criteria. A task does not need a link."
      footer={
        <>
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="primary" disabled={jobs.length === 0} loading={save.isPending} onClick={() => save.mutate()}>
            Link
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search requirements" aria-label="Search requirements" />
        {task.module && (
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <Checkbox checked={moduleOnly} onCheckedChange={setModuleOnly} aria-label={`Only ${task.module.name}`} />
            {task.module.name} only
          </label>
        )}
        <div className="max-h-52 space-y-1 overflow-y-auto">
          {isLoading && <p className="text-sm text-slate-400">Loading requirements…</p>}
          {!isLoading && visible.length === 0 && <p className="text-sm text-slate-400">No requirements match.</p>}
          {visible.map((requirement) => {
            const active = requirement.id === selectedId
            return (
              <button
                key={requirement.id}
                type="button"
                onClick={() => {
                  setSelectedId(requirement.id)
                  setEntire(false)
                  setPicked([])
                }}
                className={cn(
                  'flex w-full flex-col rounded border px-2.5 py-1.5 text-left',
                  active ? 'border-primary bg-primary-subtle' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-900/60',
                )}
              >
                <span className="mono-id text-xs text-slate-500">{requirement.key}</span>
                <span className="truncate text-sm">{requirement.title}</span>
                {requirement.module && <span className="text-xs text-slate-500">{requirement.module.name}</span>}
              </button>
            )
          })}
        </div>
        {selected && (
          <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Link to</p>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={alreadyEntire || entire} disabled={alreadyEntire} onCheckedChange={setEntire} aria-label="Entire requirement" />
              Entire requirement
              {alreadyEntire && <span className="text-xs text-slate-400">Linked</span>}
            </label>
            {selected.acceptance_criteria.length === 0 ? (
              <p className="text-sm text-slate-400">This requirement has no acceptance criteria.</p>
            ) : (
              <ul className="space-y-1.5">
                {selected.acceptance_criteria.map((criterion) => {
                  const linked = alreadyCriteria.has(criterion.id)
                  return (
                    <li key={criterion.id}>
                      <label className="flex items-start gap-2 text-sm">
                        <Checkbox
                          className="mt-0.5"
                          checked={linked || picked.includes(criterion.id)}
                          disabled={linked}
                          aria-label={criterion.text}
                          onCheckedChange={(checked) =>
                            setPicked((current) => (checked ? [...current, criterion.id] : current.filter((id) => id !== criterion.id)))
                          }
                        />
                        <span>
                          {criterion.text}
                          {linked && <span className="ml-2 text-xs text-slate-400">Linked</span>}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
