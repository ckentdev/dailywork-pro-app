import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './auth-panel.css'

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="auth-shell bg-canvas">
      <aside className="auth-panel">
        <div className="auth-grid" aria-hidden="true" />
        <Link to="/" className="auth-logo">
          <img className="light" src="/brand/dailywork-logo.svg" alt="Dailywork" />
          <img className="dark" src="/brand/dailywork-logo-dark.svg" alt="" />
        </Link>
        <div className="auth-mid">
          <div>
            <p className="auth-headline">
              <span>Client work, from the first brief</span>
              <span>to the last invoice.</span>
            </p>
            <p className="auth-sub">Projects, tasks, time, files and billing, finally in one place.</p>
          </div>
          <div className="auth-stack" aria-hidden="true">
            <div className="auth-preview">
              <div className="auth-preview-head">
                <div>
                  <b>Brand refresh</b>
                  <small>Northwind Co. · Due Oct 28</small>
                </div>
                <span className="auth-chip">In progress</span>
              </div>
              <div className="auth-bar">
                <div />
              </div>
              <div className="auth-row">
                <span>
                  <Count value={18} /> of 25 tasks done
                </span>
                <Count value={72} suffix="%" />
              </div>
              <div className="auth-stats">
                <div>
                  Tracked
                  <strong>
                    <Count value={41.5} decimals={1} suffix="h" />
                  </strong>
                </div>
                <div>
                  Contract<strong>Signed</strong>
                </div>
                <div>
                  Invoice
                  <strong>
                    <Count value={4200} prefix="$" />
                  </strong>
                </div>
              </div>
            </div>
          </div>
          <ol className="auth-steps">
            <li>
              <i />
              <em>01</em>
              <b>Brief</b>
              <small>Scope the work</small>
            </li>
            <li>
              <i />
              <em>02</em>
              <b>Proposal</b>
              <small>Win the client</small>
            </li>
            <li>
              <i />
              <em>03</em>
              <b>Tasks & time</b>
              <small>Deliver daily</small>
            </li>
            <li>
              <i />
              <em>04</em>
              <b>Invoice</b>
              <small>Get paid</small>
            </li>
          </ol>
        </div>
        <div className="auth-foot">Dailywork</div>
      </aside>
      <main className="flex flex-col px-4 py-8 sm:px-8">
        <div className="min-[900px]:hidden">
          <Link to="/" className="inline-flex items-center gap-2 text-label-md font-semibold text-text">
            <img src="/brand/dailywork-logo.svg" alt="Dailywork" className="h-7 w-auto dark:hidden" />
            <img src="/brand/dailywork-logo-dark.svg" alt="" className="hidden h-7 w-auto dark:block" />
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[420px]">
            <h1 className="text-headline-lg">{title}</h1>
            {subtitle && <p className="mt-2 text-body-md text-text-muted">{subtitle}</p>}
            <div className="mt-6 rounded-lg border border-border bg-surface p-5">{children}</div>
            {footer && <div className="mt-5 text-center text-sm text-text-muted">{footer}</div>}
            <p className="mt-6 text-center text-sm text-text-muted">
              <Link to="/privacy" className="hover:text-text hover:underline">Privacy</Link>
              <span aria-hidden="true"> · </span>
              <Link to="/terms" className="hover:text-text hover:underline">Terms</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}

function Count({ value, decimals = 0, prefix = '', suffix = '' }: { value: number; decimals?: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const text = (current: number) => `${prefix}${decimals ? current.toFixed(decimals) : Math.round(current).toLocaleString('en-US')}${suffix}`
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node.textContent = text(value)
      return
    }
    let start: number | null = null
    let frame = 0
    const tick = (now: number) => {
      start ??= now
      const progress = Math.min((now - start) / 1600, 1)
      const eased = 1 - (1 - progress) ** 3
      node.textContent = text(value * eased)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(tick)
    }, 900)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [decimals, prefix, suffix, value])

  return (
    <b ref={ref}>
      {prefix}0{suffix}
    </b>
  )
}
