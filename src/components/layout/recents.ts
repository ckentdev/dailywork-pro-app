import { useSyncExternalStore } from 'react'

export interface RecentItem {
  to: string
  label: string
}

export const RECENT_LIMIT = 3
const EMPTY: RecentItem[] = []
const cache = new Map<number, Record<string, RecentItem[]>>()
const listeners = new Set<() => void>()

function storageKey(userId: number) {
  return `dailywork.recents.${userId}`
}

function read(userId: number): Record<string, RecentItem[]> {
  const cached = cache.get(userId)
  if (cached) return cached
  let stored: Record<string, RecentItem[]> = {}
  try {
    const raw = localStorage.getItem(storageKey(userId))
    const parsed = raw ? (JSON.parse(raw) as Record<string, RecentItem[]>) : {}
    if (parsed && typeof parsed === 'object') stored = parsed
  } catch {
    stored = {}
  }
  cache.set(userId, stored)
  return stored
}

export function recordRecent(userId: number, groupId: string, item: RecentItem) {
  if (!item.label.trim()) return
  const all = read(userId)
  const current = all[groupId] ?? EMPTY
  if (current[0]?.to === item.to && current[0]?.label === item.label) return
  all[groupId] = [item, ...current.filter((row) => row.to !== item.to)].slice(0, RECENT_LIMIT)
  localStorage.setItem(storageKey(userId), JSON.stringify(all))
  listeners.forEach((listener) => listener())
}

export function useGroupRecents(userId: number, groupId: string) {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => read(userId)[groupId] ?? EMPTY,
    () => EMPTY,
  )
}

/** Detail pages worth listing under a child menu. Section indexes stay in the menu itself. */
export function isRecentTarget(pathname: string) {
  return (
    /^\/projects\/\d+$/.test(pathname) ||
    /^\/tasks\/\d+$/.test(pathname) ||
    /^\/clients\/\d+$/.test(pathname) ||
    /^\/issues\/\d+$/.test(pathname) ||
    /^\/requirements\/\d+$/.test(pathname) ||
    /^\/releases\/\d+$/.test(pathname) ||
    /^\/deployments\/\d+$/.test(pathname) ||
    /^\/tickets\/\d+$/.test(pathname) ||
    /^\/diagrams\/\d+$/.test(pathname) ||
    /^\/qa\/(?:runs|suites)\/\d+$/.test(pathname) ||
    /^\/knowledge\/(?:wiki|articles|documents)\/\d+$/.test(pathname) ||
    /^\/files\/item\/\d+$/.test(pathname) ||
    /^\/billing\/invoices\/\d+$/.test(pathname) ||
    /^\/billing\/(?:proposals|contracts)\/\d+$/.test(pathname)
  )
}
