import { useEffect, useRef } from 'react'
import { useStore } from './store'
import { BATTLE_META, battleActive, battleScore, didWorkout, isScheduled, streak } from './score'
import { notify, notifyPrefs, readMem, wants, writeMem } from './notify'
import { todayStr } from './util'

/** Shown in-app as a toast when the app is open, as a system notification when it's in the background. */
function useAlert() {
  const { toast } = useStore()
  return (title: string, body: string, tag: string) => {
    if (document.visibilityState === 'visible') toast(title)
    else void notify(title, body, tag)
  }
}

/** Watches battles and the streak and sends notifications. Mount once, inside the store. */
export function useNotifications() {
  const { s } = useStore()
  const alert = useAlert()
  const alertRef = useRef(alert)
  alertRef.current = alert
  const sRef = useRef(s)
  sRef.current = s

  // ---- battle mate passed you ----
  useEffect(() => {
    const me = s.meId
    const mem = readMem(me)
    const leads = { ...(mem.leads ?? {}) }
    const on = wants(s, 'battles')
    for (const bt of s.battles) {
      if ((bt.a !== me && bt.b !== me) || !battleActive(bt) || bt.startDate > todayStr()) continue
      const sc = battleScore(s, bt)
      const mine = bt.a === me ? sc.a : sc.b
      const theirs = bt.a === me ? sc.b : sc.a
      const now = Math.abs(mine - theirs) < 1e-6 ? 'tie' : mine > theirs ? 'ahead' : 'behind'
      const before = leads[bt.id]
      if (on && now === 'behind' && (before === 'ahead' || before === 'tie')) {
        const opp = s.people[bt.a === me ? bt.b : bt.a]
        const meta = BATTLE_META[bt.type]
        alertRef.current(`${opp?.name ?? 'Your rival'} passed you ${meta.emoji}`, `${meta.name}: ${sc.fmt(theirs)} vs your ${sc.fmt(mine)}. Time to lock in.`, `battle-${bt.id}`)
      }
      leads[bt.id] = now
    }
    // forget finished battles
    for (const id of Object.keys(leads)) if (!s.battles.some((b) => b.id === id && battleActive(b))) delete leads[id]
    writeMem(me, { ...readMem(me), leads })
  }, [s])

  // ---- streak reminder ----
  useEffect(() => {
    const check = () => {
      const st = sRef.current
      if (!wants(st, 'streak') || st.activeWorkout) return
      const today = todayStr()
      const me = st.meId
      if (new Date().getHours() < notifyPrefs(st).streakHour) return
      if (!isScheduled(st, me, today) || didWorkout(st, me, today)) return
      const n = streak(st, me, today)
      if (n < 1) return
      const mem = readMem(me)
      if (mem.streakDay === today) return
      writeMem(me, { ...mem, streakDay: today })
      alertRef.current(`🔥 ${n}-day streak on the line`, "You've got a workout scheduled today. Get it in before midnight.", 'streak')
    }
    check()
    const iv = window.setInterval(check, 60_000)
    const onShow = () => document.visibilityState === 'visible' && check()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      window.clearInterval(iv)
      document.removeEventListener('visibilitychange', onShow)
    }
  }, [])
}
