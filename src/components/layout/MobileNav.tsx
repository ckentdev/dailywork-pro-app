import { Bell, CheckSquare, LayoutDashboard, Menu, Pause, Play, Sun, Timer } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth, useSession } from '@/auth/AuthProvider'
import { Drawer } from '@/components/ui/dialog'
import { visibleNavigation } from '@/config/navigation'
import { useElapsed, useTimer } from '@/hooks/useTimer'
import { cn, formatClock } from '@/lib/utils'
import { useUnreadCount } from './Topbar'

const tab = 'flex min-h-control-mobile flex-1 flex-col items-center justify-center gap-1 text-xs font-medium'

/** Bottom tab bar for phones: My Daily Progress, Tasks, Timer, Inbox, More. */
export function MobileNav() {
  const session = useSession()
  const { can } = useAuth()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)
  const { data: unread = 0 } = useUnreadCount()
  const internal = !session.is_external

  return (
    <>
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 flex h-14 border-t border-border bg-surface min-[900px]:hidden" aria-label="Mobile">
        <NavLink to={internal ? '/my-day' : '/'} end className={({ isActive }) => cn(tab, isActive ? 'text-primary dark:text-accent-500' : 'text-text-muted')}>
          {internal ? <Sun className="size-[18px]" /> : <LayoutDashboard className="size-[18px]" />}
          {internal ? 'Today' : 'Home'}
        </NavLink>
        <NavLink to="/tasks?assignee=me" className={({ isActive }) => cn(tab, isActive ? 'text-primary dark:text-accent-500' : 'text-text-muted')}>
          <CheckSquare className="size-[18px]" />
          Tasks
        </NavLink>
        {internal && <MobileTimerTab />}
        <NavLink to="/notifications" className={({ isActive }) => cn(tab, 'relative', isActive ? 'text-primary dark:text-accent-500' : 'text-text-muted')}>
          <Bell className="size-[18px]" />
          {unread > 0 && <span className="absolute top-1.5 left-1/2 ml-1.5 size-2 rounded-full bg-red-600" />}
          Inbox
        </NavLink>
        <button type="button" onClick={() => setMoreOpen(true)} className={cn(tab, 'text-text-muted')}>
          <Menu className="size-[18px]" />
          More
        </button>
      </nav>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen} title="Menu" header={<span className="font-semibold">{session.current_organization?.name}</span>} width="max-w-xs">
        <div className="space-y-4 p-3">
          {visibleNavigation(can, session.is_external).map((section) => (
            <div key={section.label}>
              <p className="mb-1 px-3 text-xs font-medium text-text-muted">{section.label}</p>
              {section.items.map((item) => (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => {
                    setMoreOpen(false)
                    navigate(item.to)
                  }}
                  className="flex h-control-mobile w-full items-center gap-2 rounded-md px-3 text-left text-label-md transition-colors hover:bg-surface-hover dark:hover:bg-slate-800"
                >
                  <item.icon className="size-[18px] text-text-muted" />
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      </Drawer>
    </>
  )
}

function MobileTimerTab() {
  const { running, state, pause, resume, isPending } = useTimer()
  const elapsed = useElapsed(running?.started_at)
  const navigate = useNavigate()

  if (running) {
    return (
      <button type="button" disabled={isPending} onClick={() => void pause()} className={cn(tab, 'text-success')}>
        <Pause className="size-[18px]" />
        <span className="font-mono tabular-nums">{formatClock(elapsed)}</span>
      </button>
    )
  }
  if (state?.last) {
    return (
      <button type="button" disabled={isPending} onClick={() => void resume()} className={cn(tab, 'text-text-muted')}>
        <Play className="size-[18px]" />
        Resume
      </button>
    )
  }
  return (
    <button type="button" onClick={() => navigate('/time')} className={cn(tab, 'text-text-muted')}>
      <Timer className="size-[18px]" />
      Timer
    </button>
  )
}
