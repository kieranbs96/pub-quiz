'use client'

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from 'react'
import { readAppearance, type Appearance } from '@/src/appearance'

const key = 'pub-quiz:appearance:v1'
const changed = 'pub-quiz:appearance-change'

function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener(changed, refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener(changed, refresh)
  }
}

function savedSettings() {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const Context = createContext<{
  settings: Appearance
  save: (next: Appearance) => void
  temporary: boolean
} | null>(null)

export function useAppearance() {
  const value = useContext(Context)
  if (!value) throw new Error('AppearanceProvider is required')
  return value
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const raw = useSyncExternalStore(subscribe, savedSettings, () => null)
  const [fallback, setFallback] = useState<Appearance | null>(null)
  const settings = fallback ?? readAppearance(raw)

  function save(next: Appearance) {
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setFallback(null)
      window.dispatchEvent(new Event(changed))
    } catch {
      setFallback(next)
    }
  }

  return (
    <Context.Provider value={{ settings, save, temporary: fallback !== null }}>
      <div
        className="theme"
        data-theme={settings.light ? 'light' : 'dark'}
        data-contrast={settings.contrast ? 'high' : 'standard'}
        data-motion={settings.reduced ? 'reduced' : 'standard'}
        data-text={settings.large ? 'large' : 'standard'}
      >
        {children}
      </div>
    </Context.Provider>
  )
}
