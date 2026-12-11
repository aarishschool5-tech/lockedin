import type { State } from './types'

export type NotifyKind = 'rest' | 'battles' | 'streak'
export interface NotifyPrefs {
  rest: boolean
  battles: boolean
  streak: boolean
  /** hour of the day (0–23) after which a streak reminder may fire */
  streakHour: number
}
export const DEFAULT_NOTIFY: NotifyPrefs = { rest: true, battles: true, streak: true, streakHour: 18 }

export const notifyPrefs = (s: State): NotifyPrefs => ({ ...DEFAULT_NOTIFY, ...(s.settings.notify ?? {}) })
/** master switch on and this kind on */
export const wants = (s: State, k: NotifyKind) => s.settings.notifications && notifyPrefs(s)[k] === true

export const notifySupported = () => typeof window !== 'undefined' && 'Notification' in window
export const permission = (): NotificationPermission | 'unsupported' => (notifySupported() ? Notification.permission : 'unsupported')

let reg: Promise<ServiceWorkerRegistration | null> | null = null
export function registration() {
  if (!reg) {
    reg =
      'serviceWorker' in navigator && !import.meta.env.DEV
        ? navigator.serviceWorker
            .register('./sw.js')
            // wait until it's active: iPhone refuses push sign-up on a worker that's still installing
            .then(() => navigator.serviceWorker.ready)
            .catch(() => null)
        : Promise.resolve(null)
  }
  return reg
}

export async function askPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notifySupported()) return 'unsupported'
  void registration()
  if (Notification.permission !== 'default') return Notification.permission
  let r: NotificationPermission
  try {
    r = await Notification.requestPermission()
  } catch {
    r = Notification.permission
  }
  // lets the app register this device for server push right away
  if (r === 'granted') window.dispatchEvent(new Event('lockedin:permission'))
  return r
}

/** Show a system notification. Returns false if it couldn't be shown (no permission / unsupported). */
export async function notify(title: string, body: string, tag?: string): Promise<boolean> {
  if (permission() !== 'granted') return false
  const opts: NotificationOptions = { body, tag, icon: './icon-192.png', badge: './icon-192.png' }
  try {
    const r = await registration()
    if (r) {
      await r.showNotification(title, opts)
      return true
    }
    new Notification(title, opts)
    return true
  } catch {
    // Android Chrome refuses `new Notification`; try the service worker once more
    try {
      const r = await navigator.serviceWorker?.ready
      if (r) {
        await r.showNotification(title, opts)
        return true
      }
    } catch {
      /* give up */
    }
    return false
  }
}

// small per-device memory so we don't repeat ourselves
const MEM_KEY = 'lockedin.notify.mem'
interface Mem {
  /** battleId -> last known standing for me */
  leads?: Record<string, 'ahead' | 'behind' | 'tie'>
  /** date of the last streak reminder */
  streakDay?: string
  /** when the server streak reminder is queued for ('none' if not), so we only re-queue on change */
  streakPush?: string
}
export function readMem(user: string): Mem {
  try {
    return (JSON.parse(localStorage.getItem(MEM_KEY) ?? '{}') as Record<string, Mem>)[user] ?? {}
  } catch {
    return {}
  }
}
export function writeMem(user: string, m: Mem) {
  try {
    const all = JSON.parse(localStorage.getItem(MEM_KEY) ?? '{}') as Record<string, Mem>
    all[user] = m
    localStorage.setItem(MEM_KEY, JSON.stringify(all))
  } catch {
    /* ignore */
  }
}
