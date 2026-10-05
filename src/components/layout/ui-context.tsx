import { createContext, useContext } from 'react'

export interface NewTaskDefaults {
  project_id?: number
  parent_id?: number
  module_id?: number
  feature_id?: number
  status?: string
  assignee?: string
}

export interface LogTimeDefaults {
  task_id?: number
  project_id?: number
  date?: string
}

export interface UiValue {
  openPalette: () => void
  openNewTask: (defaults?: NewTaskDefaults) => void
  openLogTime: (defaults?: LogTimeDefaults) => void
  /** Opens the task drawer over the current page. */
  openTask: (taskId: number) => void
}

export const UiContext = createContext<UiValue | null>(null)

export function useUi(): UiValue {
  const value = useContext(UiContext)
  if (!value) throw new Error('useUi must be used inside AppShell')
  return value
}
