import { createContext, useContext, useState, type ReactNode } from 'react'
import { useSession } from '@/auth/AuthProvider'

export interface Pin {
  to: string
  label: string
}

interface PinPrefs {
  pins: Pin[]
  showOnHome: boolean
  homeTitle: string
}

const PinContext = createContext<{
  pins: Pin[]
  toggle: (pin: Pin) => void
  showOnHome: boolean
  setShowOnHome: (value: boolean) => void
  homeTitle: string
  setHomeTitle: (value: string) => void
} | null>(null)

function pinKey(userId: number) {
  return `dailywork.pins.${userId}`
}

function loadPins(userId: number): PinPrefs {
  try {
    const raw = localStorage.getItem(pinKey(userId))
    if (!raw) return { pins: [], showOnHome: false, homeTitle: 'Favorites' }
    const parsed = JSON.parse(raw) as Partial<PinPrefs>
    return {
      pins: Array.isArray(parsed.pins) ? parsed.pins.filter((pin) => pin && typeof pin.to === 'string' && typeof pin.label === 'string') : [],
      showOnHome: Boolean(parsed.showOnHome),
      homeTitle: typeof parsed.homeTitle === 'string' && parsed.homeTitle.trim() ? parsed.homeTitle : 'Favorites',
    }
  } catch {
    return { pins: [], showOnHome: false, homeTitle: 'Favorites' }
  }
}

export function usePins() {
  const value = useContext(PinContext)
  if (!value) throw new Error('Pins are unavailable')
  return value
}

export function PinProvider({ children }: { children: ReactNode }) {
  const userId = useSession().user.id
  const [prefs, setPrefs] = useState(() => loadPins(userId))
  const save = (next: PinPrefs) => {
    setPrefs(next)
    localStorage.setItem(pinKey(userId), JSON.stringify(next))
  }

  return (
    <PinContext.Provider
      value={{
        pins: prefs.pins,
        toggle: (pin) => save({ ...prefs, pins: prefs.pins.some((item) => item.to === pin.to) ? prefs.pins.filter((item) => item.to !== pin.to) : [...prefs.pins, pin] }),
        showOnHome: prefs.showOnHome,
        setShowOnHome: (showOnHome) => save({ ...prefs, showOnHome }),
        homeTitle: prefs.homeTitle,
        setHomeTitle: (homeTitle) => save({ ...prefs, homeTitle: homeTitle.trim() || 'Favorites' }),
      }}
    >
      {children}
    </PinContext.Provider>
  )
}
