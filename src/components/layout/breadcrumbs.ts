import { useLayoutEffect, useSyncExternalStore } from 'react'

export interface Crumb {
  label: string
  to?: string
}

let crumbs: Crumb[] | null = null
const listeners = new Set<() => void>()

function publish(next: Crumb[] | null) {
  if (JSON.stringify(crumbs) === JSON.stringify(next)) return
  crumbs = next
  listeners.forEach((listener) => listener())
}

export function usePublishedCrumbs() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => crumbs,
    () => null,
  )
}

/** Sends a page's breadcrumbs to the top bar instead of rendering them in the page. */
export function PageBreadcrumbs({ crumbs: next }: { crumbs?: Crumb[] }) {
  const key = JSON.stringify(next && next.length > 0 ? next : null)
  useLayoutEffect(() => {
    publish(key === 'null' ? null : (JSON.parse(key) as Crumb[]))
    return () => publish(null)
  }, [key])
  return null
}
