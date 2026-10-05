import { DropdownMenu as Menu, Popover as PopoverPrimitive, Tabs as TabsPrimitive, Tooltip as TooltipPrimitive } from 'radix-ui'
import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'

const surface = 'z-50 min-w-40 rounded-md border border-border bg-surface p-1 shadow-md data-[state=open]:animate-fade'

const tabClass = (active: boolean) =>
  cn(
    '-mb-px inline-flex h-control shrink-0 items-center border-b-2 bg-white px-4 text-label-md whitespace-nowrap text-[#5C6B70] transition-colors max-md:h-control-mobile',
    active ? 'border-primary text-[#0B7A6E]' : 'border-transparent hover:bg-[#F2F4F5] hover:text-[#10181B]',
  )

export function DropdownMenu({
  trigger,
  children,
  align = 'end',
  side = 'bottom',
  className,
  scroll = true,
}: {
  trigger: ReactNode
  children: ReactNode
  align?: 'start' | 'end' | 'center'
  side?: 'top' | 'right' | 'bottom' | 'left'
  className?: string
  /** When false, the menu grows to its content instead of scrolling. */
  scroll?: boolean
}) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>{trigger}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align={align} side={side} sideOffset={8} className={cn(surface, scroll && 'max-h-80 overflow-y-auto', className)}>
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

export function MenuItem({
  children,
  onSelect,
  icon,
  danger,
  disabled,
  checked,
}: {
  children: ReactNode
  onSelect?: () => void
  icon?: ReactNode
  danger?: boolean
  disabled?: boolean
  checked?: boolean
}) {
  return (
    <Menu.Item
      disabled={disabled}
      onSelect={onSelect}
      className={cn(
        'flex min-h-9 cursor-default items-center gap-2 rounded-sm px-2 py-2 text-body-sm outline-none select-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-highlighted:bg-surface-hover max-md:min-h-11 dark:data-highlighted:bg-slate-800 [&_svg]:size-4',
        danger ? 'text-red-600' : 'text-slate-800 dark:text-slate-200',
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 overflow-hidden">{children}</span>
      {checked && <Check className="text-accent-600" />}
    </Menu.Item>
  )
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <Menu.Label className="px-2 py-1 text-xs font-medium text-text-muted">{children}</Menu.Label>
}

export function MenuSeparator() {
  return <Menu.Separator className="my-1 h-px bg-border dark:bg-slate-800" />
}

export function Popover({ trigger, children, align = 'start', className }: { trigger: ReactNode; children: ReactNode; align?: 'start' | 'end' | 'center'; className?: string }) {
  return (
    <PopoverPrimitive.Root>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content align={align} sideOffset={4} className={cn(surface, 'p-3', className)}>
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}

export function Tooltip({ content, children, side = 'top' }: { content: ReactNode; children: ReactNode; side?: 'top' | 'right' | 'bottom' | 'left' }) {
  return (
    <TooltipPrimitive.Root delayDuration={200}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={8}
          className="z-50 max-w-64 rounded-sm bg-text px-2 py-1 text-xs leading-snug font-medium text-surface shadow-md data-[state=delayed-open]:animate-fade"
        >
          {content}
          <TooltipPrimitive.Arrow className="fill-text" width={10} height={5} />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export const TooltipProvider = TooltipPrimitive.Provider

export function Tabs({ value, onValueChange, tabs, className }: { value: string; onValueChange: (value: string) => void; tabs: { value: string; label: ReactNode }[]; className?: string }) {
  return (
    <TabsPrimitive.Root value={value} onValueChange={onValueChange}>
      <TabsPrimitive.List className={cn('flex h-max flex-wrap border-b border-[#DDE3E5] bg-white', className)}>
        {tabs.map((tab) => (
          <TabsPrimitive.Trigger key={tab.value} value={tab.value} className={tabClass(tab.value === value)}>
            {tab.label}
          </TabsPrimitive.Trigger>
        ))}
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  )
}

/** Route-driven tabs (each tab is a URL). */
export function LinkTabs({ tabs, className }: { tabs: { to: string; label: ReactNode; short?: string; end?: boolean }[]; className?: string }) {
  return (
    <nav
      className={cn('flex h-max flex-wrap border-b border-[#DDE3E5] bg-white', className)}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
        const links = [...event.currentTarget.querySelectorAll('a')]
        const index = links.indexOf(document.activeElement as HTMLAnchorElement)
        if (index < 0) return
        event.preventDefault()
        const next = links[(index + (event.key === 'ArrowRight' ? 1 : -1) + links.length) % links.length]
        next.focus()
        next.click()
      }}
    >
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => tabClass(isActive)} aria-label={tab.short ? String(tab.label) : undefined}>
          {tab.short ? (
            <>
              <span className="md:hidden">{tab.short}</span>
              <span className="max-md:hidden">{tab.label}</span>
            </>
          ) : (
            tab.label
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/** Segmented control for small sets of views (List / Board). */
export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (value: T) => void; options: { value: T; label: ReactNode; icon?: ReactNode }[] }) {
  return (
    <div className="inline-flex h-control rounded-md border border-border p-1 max-md:h-control-mobile dark:border-slate-800" role="group">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'inline-flex items-center gap-2 rounded-sm px-3 text-label-md transition-colors [&_svg]:size-4',
            value === option.value ? 'bg-primary-subtle text-primary dark:bg-slate-800 dark:text-slate-100' : 'text-text-muted hover:bg-surface-hover hover:text-text dark:hover:bg-slate-800 dark:hover:text-slate-100',
          )}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  )
}
