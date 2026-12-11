// Server push: notifications that arrive even when LockedIn is closed (iPhone freezes web apps in the background).
// The server side is supabase/push.sql + supabase/functions/send-push.
import { supabase } from './cloud'
import { registration, type NotifyKind } from './notify'

/** public half of the VAPID key pair; the private half lives only in the send-push function's secrets */
const VAPID_PUBLIC_KEY = 'BCPAOHUh-EpQAU5CQ7Fy02r3cn5GkjODRgGGJCzeJnGTj1XPrdTW3J91biPMfyA7rmbTfYIuSVZ3ipjNhG1Iocw'

let ready = false
let lastError = ''
/** true once this device is registered with the server for push */
export const pushReady = () => ready
/** why background alerts aren't connected, for Settings */
export const pushError = () => lastError
const fail = (msg: string) => {
  lastError = msg
  console.warn('push:', msg)
  return (ready = false)
}

export const pushSupported = () =>
  !!supabase && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const keyBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

export interface PushPrefs { on: boolean; rest: boolean; battles: boolean; streak: boolean }

/** Register this device (if notifications are allowed) and save its settings on the server. */
export async function syncPush(uid: string, prefs: PushPrefs): Promise<boolean> {
  if (!pushSupported()) return fail("This browser doesn't support background notifications. On iPhone, open LockedIn from its Home Screen icon.")
  if (Notification.permission !== 'granted') return fail('Notifications are not allowed yet.')
  try {
    const r = await registration()
    if (!r) return fail("Couldn't start the app's background worker.")
    let sub = await r.pushManager.getSubscription()
    if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) })
    const { error } = await supabase!
      .from('push_subscriptions')
      .upsert({ endpoint: sub.endpoint, user_id: uid, sub: sub.toJSON(), prefs, updated_at: new Date().toISOString() })
    if (error) return fail(`Server: ${error.message}`)
    lastError = ''
    return (ready = true)
  } catch (e) {
    return fail(`Phone: ${(e as Error)?.message ?? String(e)}`)
  }
}

// run queue changes one at a time so "replace" (delete + insert) can't interleave
let chain: Promise<unknown> = Promise.resolve()
const run = (fn: () => PromiseLike<unknown>) => (chain = chain.then(fn).catch((e) => console.warn('push queue', e)))

/** Queue a notification for `to` at time `at`. For yourself it replaces any earlier one with the same tag. */
export function schedulePush(me: string, job: { to: string; kind: NotifyKind; tag: string; title: string; body: string; at: number }) {
  if (!supabase || (job.to === me && !ready)) return
  return run(async () => {
    if (job.to === me) await supabase!.from('push_queue').delete().eq('created_by', me).eq('tag', job.tag)
    await supabase!.from('push_queue').insert({ user_id: job.to, kind: job.kind, tag: job.tag, title: job.title, body: job.body, send_at: new Date(job.at).toISOString() })
  })
}

export function cancelPush(me: string, tag: string) {
  if (!supabase || !ready) return
  return run(() => supabase!.from('push_queue').delete().eq('created_by', me).eq('tag', tag))
}
