import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import type { State } from './types'
import { buildSeed } from './seed'

const KEY = 'lockedin.v1'

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as State
      if (s.version === 2) return s
      if (s.version === 1) {
        // v1 -> v2: new fields get defaults, everything logged is kept
        return {
          ...s,
          version: 2,
          manualPRs: [],
          progressPhotos: [],
          settings: { ...s.settings, featuredLifts: ['bench', 'squat', 'deadlift'], notifications: true },
        }
      }
    }
  } catch {
    /* ignore */
  }
  return buildSeed()
}

interface Ctx {
  s: State
  set: (fn: (s: State) => State) => void
  reset: () => void
  toast: (msg: string) => void
  toastMsg: string | null
}

const StoreCtx = createContext<Ctx | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>(load)
  const [toastMsg, setToast] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(s))
      } catch {
        /* quota */
      }
    }, 250)
  }, [s])

  const set = useCallback((fn: (s: State) => State) => setS((prev) => fn(prev)), [])
  const reset = useCallback(() => {
    localStorage.removeItem(KEY)
    setS(buildSeed())
  }, [])
  const toast = useCallback((m: string) => {
    setToast(m)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2200)
  }, [])

  return <StoreCtx.Provider value={{ s, set, reset, toast, toastMsg }}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error('no store')
  return c
}
