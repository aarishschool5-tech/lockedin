import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import type { State } from './types'
import { buildSeed } from './seed'
import { cacheState, loadAccount, pushChanges, supabase } from './cloud'

export const DEMO_KEY = 'lockedin.v1'
export const ONBOARD_BODY_KEY = 'lockedin.onboard.body'

export function loadDemo(): State {
  try {
    const raw = localStorage.getItem(DEMO_KEY)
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

export type Mode = { kind: 'demo' } | { kind: 'account'; uid: string; email?: string }

interface Ctx {
  s: State
  set: (fn: (s: State) => State) => void
  reset: () => void
  toast: (msg: string) => void
  toastMsg: string | null
  mode: Mode
  /** account mode: pull the latest from the server (friends, battles, squads) */
  refresh: () => Promise<void>
  /** account mode: true while changes are waiting to be saved */
  syncing: boolean
}

const StoreCtx = createContext<Ctx | null>(null)

export function StoreProvider({ children, mode = { kind: 'demo' }, initial }: { children: ReactNode; mode?: Mode; initial?: State }) {
  const account = mode.kind === 'account'
  const [s, setS] = useState<State>(() => initial ?? loadDemo())
  const [toastMsg, setToast] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const toastTimer = useRef<number | undefined>(undefined)
  const current = useRef(s)
  current.current = s
  const synced = useRef<State>(s) // last state the server has
  const pushing = useRef(false)
  const warned = useRef(false)

  const toast = useCallback((m: string) => {
    setToast(m)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2400)
  }, [])

  // ---- save: demo → this device; account → device cache + server ----
  const flush = useCallback(async () => {
    if (!account || pushing.current) return
    const next = current.current
    if (next === synced.current) return setSyncing(false)
    pushing.current = true
    try {
      await pushChanges(synced.current, next)
      synced.current = next
      warned.current = false
    } catch (e) {
      console.warn('sync failed', e)
      if (!warned.current) toast("Couldn't save to your account. Retrying…")
      warned.current = true
      window.setTimeout(() => void flush(), 8000)
    } finally {
      pushing.current = false
      if (current.current !== synced.current) window.setTimeout(() => void flush(), 300)
      else setSyncing(false)
    }
  }, [account, toast])

  useEffect(() => {
    window.clearTimeout(timer.current)
    if (account) {
      cacheState(s)
      if (s !== synced.current) {
        setSyncing(true)
        timer.current = window.setTimeout(() => void flush(), 700)
      }
      return
    }
    timer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(DEMO_KEY, JSON.stringify(s))
      } catch {
        /* quota */
      }
    }, 250)
  }, [s, account, flush])

  // ---- pull: friends' new workouts, battles, squads ----
  const refresh = useCallback(async () => {
    if (mode.kind !== 'account') return
    try {
      const fresh = await loadAccount(mode.uid, current.current)
      // never overwrite edits that haven't reached the server yet
      if (current.current !== synced.current || pushing.current) return
      synced.current = fresh
      setS(fresh)
    } catch (e) {
      console.warn('refresh failed', e)
    }
  }, [mode])

  useEffect(() => {
    if (mode.kind !== 'account') return
    void refresh()
    const onFocus = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('focus', onFocus)
    const iv = window.setInterval(() => void refresh(), 60_000)
    // live battle chat
    const ch = supabase
      ?.channel('battle-chat')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'battle_messages' }, (payload) => {
        const m = payload.new as { id: string; battle_id: string; user_id: string; text: string; img: string | null; created_at: string }
        if (m.user_id === mode.uid) return
        const add = (x: State): State => ({
          ...x,
          battles: x.battles.map((b) =>
            b.id === m.battle_id && !b.messages.some((y) => y.id === m.id)
              ? { ...b, messages: [...b.messages, { id: m.id, userId: m.user_id, text: m.text, img: m.img ?? undefined, ts: new Date(m.created_at).getTime() }] }
              : b,
          ),
        })
        const inSync = current.current === synced.current
        setS((x) => {
          const n = add(x)
          if (inSync) synced.current = n
          return n
        })
        if (!inSync) synced.current = add(synced.current)
      })
      .subscribe()
    return () => {
      document.removeEventListener('visibilitychange', onFocus)
      window.removeEventListener('focus', onFocus)
      window.clearInterval(iv)
      if (ch) void supabase?.removeChannel(ch)
    }
  }, [mode, refresh])

  const set = useCallback((fn: (s: State) => State) => setS((prev) => fn(prev)), [])
  const reset = useCallback(() => {
    if (account) return
    localStorage.removeItem(DEMO_KEY)
    setS(buildSeed())
  }, [account])

  return <StoreCtx.Provider value={{ s, set, reset, toast, toastMsg, mode, refresh, syncing }}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const c = useContext(StoreCtx)
  if (!c) throw new Error('no store')
  return c
}
