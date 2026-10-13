import { useEffect, useLayoutEffect, useRef, type ReactNode, isValidElement } from 'react'

const ORIGIN = 'https://dailywork.pro'

const HOME = {
  title: 'Dailywork — client work from brief to invoice',
  description: 'Dailywork is the workspace for client delivery. Plan projects and tasks, track time, and send proposals, contracts, quotations, and invoices from dailywork.pro.',
  social: 'Projects, tasks, time, proposals, contracts, quotations, and invoices in one workspace for teams that deliver client work.',
  twitter: 'Projects, tasks, time, proposals, contracts, quotations, and invoices in one workspace.',
  robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
}

function meta(attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`)
  if (!(element instanceof HTMLMetaElement)) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

function link(rel: string, href: string, hreflang?: string) {
  const selector = hreflang ? `link[rel="${rel}"][hreflang="${hreflang}"]` : `link[rel="${rel}"]:not([hreflang])`
  const found = document.head.querySelector(selector)
  const element = found instanceof HTMLLinkElement ? found : document.createElement('link')
  if (!(found instanceof HTMLLinkElement)) {
    element.rel = rel
    if (hreflang) element.hreflang = hreflang
    document.head.appendChild(element)
  }
  element.href = href
}

/** Restores the public homepage tags from index.html. */
export function applyHomeMeta() {
  document.title = HOME.title
  meta('name', 'description', HOME.description)
  meta('name', 'robots', HOME.robots)
  link('canonical', `${ORIGIN}/`)
  link('alternate', `${ORIGIN}/`, 'en')
  link('alternate', `${ORIGIN}/`, 'x-default')
  meta('property', 'og:url', `${ORIGIN}/`)
  meta('property', 'og:title', HOME.title)
  meta('property', 'og:description', HOME.social)
  meta('name', 'twitter:title', HOME.title)
  meta('name', 'twitter:description', HOME.twitter)
}

export const APP_TITLE = 'Dailywork'

/** Tab title is the app name, then the current page. */
export function formatDocumentTitle(page?: string | null): string {
  const name = page?.replace(/\s+/g, ' ').trim()
  if (!name || name === APP_TITLE) return APP_TITLE
  if (name.startsWith(`${APP_TITLE} — `)) return name
  const suffix = ` — ${APP_TITLE}`
  const stripped = name.endsWith(suffix) ? name.slice(0, -suffix.length).trim() : name
  return stripped ? `${APP_TITLE} — ${stripped}` : APP_TITLE
}

const headings: { id: number; text: string }[] = []
let nextHeadingId = 0
let routeLabel = APP_TITLE
let routeQuerySpecific = false

function publishDocumentTitle() {
  const heading = headings.reduce<{ id: number; text: string } | null>((best, item) => (!best || item.id > best.id ? item : best), null)
  const page = routeQuerySpecific ? routeLabel : (heading?.text ?? routeLabel)
  document.title = formatDocumentTitle(page)
}

/** Names the screen from the address. A query-specific name wins over the page heading. */
export function useRouteDocumentTitle(label: string, querySpecific: boolean) {
  useLayoutEffect(() => {
    routeLabel = label
    routeQuerySpecific = querySpecific
    publishDocumentTitle()
  }, [label, querySpecific])
}

/** Adds this page's heading to the tab title. A heading inside another page replaces the outer one. */
export function usePageDocumentTitle(title: string) {
  const id = useRef(0)
  if (id.current === 0) id.current = ++nextHeadingId
  const text = title.replace(/\s+/g, ' ').trim()
  useLayoutEffect(() => {
    if (!text) return
    const entry = { id: id.current, text }
    headings.push(entry)
    publishDocumentTitle()
    return () => {
      const index = headings.findIndex((item) => item.id === entry.id)
      if (index >= 0) headings.splice(index, 1)
      publishDocumentTitle()
    }
  }, [text])
}

export function headingText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(headingText).join(' ')
  if (isValidElement<{ children?: ReactNode }>(node)) return headingText(node.props.children)
  return ''
}

/** Keeps a signed-in screen out of search results. */
export function applyAppMeta() {
  meta('name', 'robots', 'noindex, nofollow')
}

/**
 * Sets the title, description, canonical URL, and social tags for one public page.
 * Token pages stay out of the index and keep the homepage URL out of the share tags.
 */
export function usePageMeta({ title, description, path, index = true }: { title: string; description: string; path: string; index?: boolean }) {
  useEffect(() => {
    const url = index ? `${ORIGIN}${path}` : `${ORIGIN}/`
    document.title = formatDocumentTitle(title)
    meta('name', 'description', description)
    meta('name', 'robots', index ? HOME.robots : 'noindex, nofollow')
    link('canonical', url)
    link('alternate', url, 'en')
    link('alternate', url, 'x-default')
    meta('property', 'og:url', url)
    meta('property', 'og:title', title)
    meta('property', 'og:description', description)
    meta('name', 'twitter:title', title)
    meta('name', 'twitter:description', description)
    return () => applyHomeMeta()
  }, [title, description, path, index])
}
