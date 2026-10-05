export type Theme = 'system' | 'light' | 'dark'

const THEME_KEY = 'dailywork.theme'

export function getTheme(): Theme {
  const stored = localStorage.getItem(THEME_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

const AUTH_PATHS = ['/login', '/register', '/forgot-password', '/reset-password']

/** Status bar color for the surface at the top of the screen. */
export function statusBarColor(dark = document.documentElement.classList.contains('dark')): string {
  const path = window.location.pathname
  const auth = AUTH_PATHS.some((route) => path === route) || path.startsWith('/invitations/')
  const workspace = document.documentElement.classList.contains('dw-app') && !auth
  if (!workspace) return dark ? '#050807' : '#fafaf9'
  return dark ? '#111111' : '#ffffff'
}

export function syncStatusBar(): void {
  const dark = document.documentElement.classList.contains('dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', statusBarColor(dark))
  document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute('content', dark ? 'black' : 'default')
}

export function applyTheme(theme: Theme = getTheme()): void {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
  syncStatusBar()
}

export function setTheme(theme: Theme): void {
  if (theme === 'system') localStorage.removeItem(THEME_KEY)
  else localStorage.setItem(THEME_KEY, theme)
  applyTheme(theme)
}

export function watchSystemTheme(): () => void {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const listener = () => getTheme() === 'system' && applyTheme('system')
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}
