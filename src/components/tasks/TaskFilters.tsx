import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Checkbox, SearchInput, Select } from '@/components/ui/form'
import { DropdownMenu, MenuItem, MenuLabel, MenuSeparator } from '@/components/ui/menu'
import { useDebounce } from '@/hooks/useDebounce'
import { api, type QueryParams } from '@/lib/api'
import { PRIORITIES, TASK_STATUSES } from '@/lib/constants'
import type { Resource, Task } from '@/lib/types'

export interface AssigneeOption {
  value: string
  label: string
}

const FILTER_KEYS = ['search', 'status', 'priority', 'assignee', 'due', 'include_done', 'sort', 'module_id', 'client_id'] as const

/** Task filters persisted in the URL so views are shareable and survive reloads. */
export function useTaskFilters() {
  const [params, setParams] = useSearchParams()
  const get = (key: (typeof FILTER_KEYS)[number]) => params.get(key) ?? ''

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const clear = () => {
    const next = new URLSearchParams(params)
    for (const key of FILTER_KEYS) next.delete(key)
    setParams(next, { replace: true })
  }

  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, get(key)])) as Record<(typeof FILTER_KEYS)[number], string>
  const active = FILTER_KEYS.filter((key) => key !== 'sort' && filters[key]).length
  return { filters, set, clear, active }
}

export function useTaskList(filters: Record<string, string>, fixed: QueryParams = {}) {
  const search = useDebounce(filters.search)
  const showDone = filters.include_done === '1' || filters.status !== ''
  const query: QueryParams = {
    search,
    status: filters.status,
    priority: filters.priority,
    assignee: filters.assignee,
    due: filters.due,
    module_id: filters.module_id,
    client_id: filters.client_id,
    sort: filters.sort || 'priority',
    include_done: showDone ? 1 : 0,
    ...fixed,
  }
  return useQuery({
    queryKey: ['tasks', 'list', query],
    queryFn: () => api.get<Resource<Task[]>>('/tasks', query).then((r) => r.data),
    placeholderData: keepPreviousData,
  })
}

function MultiSelect({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  const selected = value ? value.split(',') : []
  const toggle = (option: string) => {
    const next = selected.includes(option) ? selected.filter((s) => s !== option) : [...selected, option]
    onChange(next.join(','))
  }
  const summary = selected.length === 0 ? label : selected.length === 1 ? (options.find((o) => o.value === selected[0])?.label ?? label) : `${label}: ${selected.length}`
  return (
    <DropdownMenu
      align="start"
      trigger={
        <Button size="md" className={selected.length ? 'border-slate-400 dark:border-slate-600' : ''}>
          {summary}
          <ChevronDown className="text-slate-400" />
        </Button>
      }
    >
      <MenuLabel>{label}</MenuLabel>
      {options.map((option) => (
        <MenuItem key={option.value} checked={selected.includes(option.value)} onSelect={() => toggle(option.value)}>
          {option.label}
        </MenuItem>
      ))}
      {selected.length > 0 && (
        <>
          <MenuSeparator />
          <MenuItem onSelect={() => onChange('')}>Clear</MenuItem>
        </>
      )}
    </DropdownMenu>
  )
}

export function TaskFilterBar({
  filters,
  set,
  clear,
  active,
  assignees,
  modules,
  clients,
  actions,
}: ReturnType<typeof useTaskFilters> & {
  assignees: AssigneeOption[]
  modules?: { id: number; name: string }[]
  clients?: { id: number; name: string }[]
  actions?: ReactNode
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <SearchInput value={filters.search} onChange={(v) => set('search', v)} placeholder="Search tasks…" className="w-56" />
      <MultiSelect label="Status" value={filters.status} options={TASK_STATUSES.map((s) => ({ value: s.value, label: s.label }))} onChange={(v) => set('status', v)} />
      <MultiSelect label="Priority" value={filters.priority} options={PRIORITIES.map((p) => ({ value: p.value, label: p.label }))} onChange={(v) => set('priority', v)} />
      <Select value={filters.assignee} onChange={(e) => set('assignee', e.target.value)} className="w-40" aria-label="Assignee">
        <option value="">Any assignee</option>
        <option value="me">Assigned to me</option>
        <option value="unassigned">Unassigned</option>
        {assignees.map((a) => (
          <option key={a.value} value={a.value}>
            {a.label}
          </option>
        ))}
      </Select>
      <Select value={filters.due} onChange={(e) => set('due', e.target.value)} className="w-32" aria-label="Due">
        <option value="">Any due date</option>
        <option value="overdue">Overdue</option>
        <option value="today">Due today</option>
        <option value="week">Due this week</option>
      </Select>
      {modules && modules.length > 0 && (
        <Select value={filters.module_id} onChange={(e) => set('module_id', e.target.value)} className="w-36" aria-label="Module">
          <option value="">All modules</option>
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      )}
      {clients && clients.length > 0 && (
        <Select value={filters.client_id} onChange={(e) => set('client_id', e.target.value)} className="w-36" aria-label="Client">
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      )}
      <Select value={filters.sort} onChange={(e) => set('sort', e.target.value)} className="w-32" aria-label="Sort">
        <option value="">Sort: priority</option>
        <option value="due">Sort: due date</option>
        <option value="recent">Sort: updated</option>
      </Select>
      <label className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
        <Checkbox checked={filters.include_done === '1'} onCheckedChange={(checked) => set('include_done', checked ? '1' : null)} />
        Show done
      </label>
      {active > 0 && (
        <Button variant="ghost" size="sm" onClick={clear}>
          <X /> Clear filters
        </Button>
      )}
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </div>
  )
}
