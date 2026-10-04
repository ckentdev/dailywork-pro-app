import { useEffect } from 'react'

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

/** Keeps a signed-in screen out of search results. */
export function applyAppMeta() {
  document.title = 'Dailywork'
  meta('name', 'robots', 'noindex, nofollow')
}

/**
 * Sets the title, description, canonical URL, and social tags for one public page.
 * Token pages stay out of the index and keep the homepage URL out of the share tags.
 */
export function usePageMeta({ title, description, path, index = true }: { title: string; description: string; path: string; index?: boolean }) {
  useEffect(() => {
    const url = index ? `${ORIGIN}${path}` : `${ORIGIN}/`
    document.title = title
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
