import type { State, Workout, Person, Battle, Goal } from './types'
import { MAIN_LIFTS, EXERCISES } from './data'
import { addDays, diffDays, dayIdx, todayStr, clamp, avg, sum } from './util'

/* ---------------- primitives ---------------- */

/** Epley estimated 1-rep max */
export const e1rm = (w: number, r: number) => (r <= 0 ? 0 : r === 1 ? w : w * (1 + r / 30))

export const setVolume = (w: number, r: number) => w * r
export const workoutVolume = (w: Workout) =>
  sum(w.exercises.flatMap((e) => e.sets.filter((s) => s.done).map((s) => setVolume(s.w, s.r))))

/** DOTS coefficient — powerlifting standard for comparing lifters of different body weights */
export function dots(totalKg: number, bwKg: number, sex: 'M' | 'F') {
  const bw = sex === 'M' ? clamp(bwKg, 40, 210) : clamp(bwKg, 40, 150)
  const c =
    sex === 'M'
      ? [-0.000001093, 0.0007391293, -0.1918759221, 24.0900756, -307.75076]
      : [-0.0000010706, 0.0005158568, -0.1126655495, 13.6175032, -57.96288]
  const denom = c[0] * bw ** 4 + c[1] * bw ** 3 + c[2] * bw ** 2 + c[3] * bw + c[4]
  return (totalKg * 500) / denom
}

/** Mifflin-St Jeor BMR × activity, adjusted for goal */
/** default weekly change (kg) when the user hasn't picked one */
export const defaultRate = (g: Goal) => (g === 'cut' ? -0.45 : g === 'bulk' ? 0.25 : 0)

export function nutritionTargets(p: Pick<Person, 'sex' | 'age' | 'heightCm' | 'activity'> & { goal: Goal; rateKgWk?: number }, weightKg: number) {
  const bmr = 10 * weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'M' ? 5 : -161)
  const tdee = bmr * p.activity
  const rate = p.goal === 'maintain' ? 0 : p.rateKgWk ?? defaultRate(p.goal)
  // ~7700 kcal per kg of body weight, spread over the week; never go below a safe floor
  const floor = p.sex === 'M' ? 1500 : 1200
  const adj = Math.max(floor - tdee, (rate * 7700) / 7)
  const kcal = Math.round((tdee + adj) / 10) * 10
  const protein = Math.round(weightKg * (p.goal === 'cut' ? 2.2 : 2.0))
  const fat = Math.round((kcal * 0.25) / 9)
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))
  return { kcal, protein, carbs, fat, bmr: Math.round(bmr), tdee: Math.round(tdee), adj: Math.round(adj), rate }
}

/* ---------------- index (memoized per data identity) ---------------- */

interface Index {
  workouts: Map<string, Workout[]> // asc by date
  workoutDays: Map<string, Set<string>>
  kcal: Map<string, Map<string, number>>
  weights: Map<string, { date: string; kg: number }[]> // asc
}

const cache = new WeakMap<object, WeakMap<object, WeakMap<object, WeakMap<object, { idx: Index; memo: Map<string, unknown> }>>>>()

function bucket(s: State) {
  let a = cache.get(s.workouts)
  if (!a) cache.set(s.workouts, (a = new WeakMap()))
  let b = a.get(s.foods)
  if (!b) a.set(s.foods, (b = new WeakMap()))
  let c = b.get(s.weights)
  if (!c) b.set(s.weights, (c = new WeakMap()))
  let d = c.get(s.schedules)
  if (!d) {
    d = { idx: buildIndex(s), memo: new Map() }
    c.set(s.schedules, d)
  }
  // people (goal/activity) affects targets; cheap to key into memo
  return d
}

function buildIndex(s: State): Index {
  const workouts = new Map<string, Workout[]>()
  const workoutDays = new Map<string, Set<string>>()
  for (const w of s.workouts) {
    if (!workouts.has(w.userId)) workouts.set(w.userId, [])
    workouts.get(w.userId)!.push(w)
    if (!workoutDays.has(w.userId)) workoutDays.set(w.userId, new Set())
    workoutDays.get(w.userId)!.add(w.date)
  }
  workouts.forEach((arr) => arr.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.startedAt - b.startedAt)))
  const kcal = new Map<string, Map<string, number>>()
  for (const f of s.foods) {
    if (!kcal.has(f.userId)) kcal.set(f.userId, new Map())
    const m = kcal.get(f.userId)!
    m.set(f.date, (m.get(f.date) ?? 0) + f.kcal)
  }
  const weights = new Map<string, { date: string; kg: number }[]>()
  for (const w of s.weights) {
    if (!weights.has(w.userId)) weights.set(w.userId, [])
    weights.get(w.userId)!.push({ date: w.date, kg: w.kg })
  }
  weights.forEach((arr) => arr.sort((a, b) => (a.date < b.date ? -1 : 1)))
  return { workouts, workoutDays, kcal, weights }
}

function memo<T>(s: State, key: string, fn: () => T): T {
  const b = bucket(s)
  const k = key + '|' + JSON.stringify(s.people[key.split('|')[1]] ?? '')
  if (b.memo.has(k)) return b.memo.get(k) as T
  const v = fn()
  b.memo.set(k, v)
  return v
}

/* ---------------- user queries ---------------- */

export const userWorkouts = (s: State, id: string) => bucket(s).idx.workouts.get(id) ?? []
export const didWorkout = (s: State, id: string, date: string) => bucket(s).idx.workoutDays.get(id)?.has(date) ?? false
export const kcalOn = (s: State, id: string, date: string) => bucket(s).idx.kcal.get(id)?.get(date) ?? 0
export const weightSeries = (s: State, id: string) => bucket(s).idx.weights.get(id) ?? []

export function weightOn(s: State, id: string, date = todayStr()) {
  const arr = weightSeries(s, id)
  let w = arr[0]?.kg ?? 80
  for (const e of arr) {
    if (e.date <= date) w = e.kg
    else break
  }
  return w
}

export function isScheduled(s: State, id: string, date: string) {
  const sch = s.schedules[id]
  if (!sch) return false
  return sch.days[dayIdx(date)].label !== 'Rest'
}

export function targetsFor(s: State, id: string, date = todayStr()) {
  return nutritionTargets(s.people[id], weightOn(s, id, date))
}

export function hitCalories(s: State, id: string, date: string) {
  const k = kcalOn(s, id, date)
  if (!k) return false
  const t = targetsFor(s, id, date).kcal
  return Math.abs(k - t) <= t * 0.1
}

/** Best e1RM for an exercise in [from, to] */
export function bestE1RM(s: State, id: string, exId: string, from: string, to: string) {
  let best = 0
  for (const w of userWorkouts(s, id)) {
    if (w.date < from || w.date > to) continue
    for (const e of w.exercises) {
      if (e.exId !== exId) continue
      for (const st of e.sets) if (st.done) best = Math.max(best, e1rm(st.w, st.r))
    }
  }
  return best
}

/**
 * Streak: consecutive days (ending at `date`) on which the user didn't miss a scheduled workout.
 * Rest days and training days both count; extra workouts on rest days count too.
 * Today doesn't break the streak until the day is over.
 */
export function streak(s: State, id: string, date = todayStr()) {
  return memo(s, `streak|${id}|${date}`, () => {
    let n = 0
    let d = date
    const today = todayStr()
    const first = userWorkouts(s, id)[0]?.date
    if (!first) return 0 // nothing logged yet
    for (let i = 0; i < 400; i++) {
      if (d < first) break
      const sched = isScheduled(s, id, d)
      const did = didWorkout(s, id, d)
      if (sched && !did) {
        if (d === today && i === 0) {
          d = addDays(d, -1)
          continue
        }
        break
      }
      n++
      d = addDays(d, -1)
    }
    return n
  })
}

/* ---------------- Locked-In Score ---------------- */

export interface ScoreBreakdown {
  total: number
  consistency: number // 0..40
  progress: number // 0..30
  nutrition: number // 0..15
  volume: number // 0..15
  detail: {
    done: number
    scheduled: number
    streak: number
    liftPct: { exId: string; pct: number }[]
    avgPct: number
    calDays: number
    calOf: number
    vol: number
    avgVol: number
  }
}

function windowVolume(s: State, id: string, from: string, to: string) {
  return sum(userWorkouts(s, id).filter((w) => w.date >= from && w.date <= to).map(workoutVolume))
}

export function computeScore(s: State, id: string, end = todayStr()): ScoreBreakdown {
  return memo(s, `score|${id}|${end}`, () => {
    const today = todayStr()
    const isToday = end === today
    const start = addDays(end, -6)
    // brand-new: no score until the first workout
    if (!userWorkouts(s, id).some((w) => w.date <= end)) {
      return { total: 0, consistency: 0, progress: 0, nutrition: 0, volume: 0, detail: { done: 0, scheduled: 0, streak: 0, liftPct: [], avgPct: 0, calDays: 0, calOf: 0, vol: 0, avgVol: 0 } }
    }

    // Consistency — workouts completed vs scheduled in the 7-day window, plus streak
    let scheduled = 0
    let done = 0
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const sched = isScheduled(s, id, d)
      const did = didWorkout(s, id, d)
      if (d === end && isToday && !did) continue // today isn't over yet
      if (sched) scheduled++
      if (did) done++
    }
    const ratio = scheduled ? clamp(done / scheduled) : done > 0 ? 1 : 0.7
    const st = streak(s, id, end)
    const consistency = 40 * (0.75 * ratio + 0.25 * clamp(st / 21))

    // Progress — % e1RM increase on main lifts over ~4 weeks
    const liftPct: { exId: string; pct: number }[] = []
    for (const ex of MAIN_LIFTS) {
      const recent = bestE1RM(s, id, ex, addDays(end, -13), end)
      let base = bestE1RM(s, id, ex, addDays(end, -41), addDays(end, -28))
      if (!base) base = bestE1RM(s, id, ex, addDays(end, -55), addDays(end, -14))
      if (recent && base) liftPct.push({ exId: ex, pct: (recent - base) / base })
    }
    const avgPct = liftPct.length ? avg(liftPct.map((l) => l.pct)) : 0
    const progress = 30 * (liftPct.length ? clamp(0.35 + (avgPct / 0.08) * 0.65) : 0.35)

    // Nutrition — days within ±10% of target
    let calDays = 0
    let calOf = 0
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const hit = hitCalories(s, id, d)
      if (d === end && isToday && !hit) continue
      calOf++
      if (hit) calDays++
    }
    const nutrition = 15 * (calOf ? calDays / calOf : 0)

    // Volume — this week vs own 4-week average
    const vol = windowVolume(s, id, start, end)
    const prev = [1, 2, 3, 4].map((k) => windowVolume(s, id, addDays(start, -7 * k), addDays(end, -7 * k))).filter((v) => v > 0)
    const avgVol = avg(prev)
    const volume = 15 * (avgVol ? clamp(vol / avgVol / 1.15) : vol > 0 ? 0.75 : 0)

    const total = Math.round(consistency + progress + nutrition + volume)
    return {
      total: clamp(total, 0, 100),
      consistency,
      progress,
      nutrition,
      volume,
      detail: { done, scheduled, streak: st, liftPct, avgPct, calDays, calOf, vol, avgVol },
    }
  })
}

export function scoreChange(s: State, id: string) {
  const t = todayStr()
  return computeScore(s, id, t).total - computeScore(s, id, addDays(t, -7)).total
}

/** weekly scores, oldest first, ending today */
export function weeklyScores(s: State, id: string, n = 8) {
  const t = todayStr()
  return Array.from({ length: n }, (_, i) => {
    const end = addDays(t, -7 * (n - 1 - i))
    return { date: end, score: computeScore(s, id, end).total }
  })
}

/* ---------------- strength ---------------- */

export function strengthTotal(s: State, id: string, to = todayStr()) {
  const from = addDays(to, -90)
  return ['squat', 'bench', 'deadlift'].reduce((a, ex) => a + bestE1RM(s, id, ex, from, to), 0)
}

export function dotsScore(s: State, id: string, to = todayStr()) {
  return memo(s, `dots|${id}|${to}`, () => {
    const total = strengthTotal(s, id, to)
    if (!total) return 0
    return dots(total, weightOn(s, id, to), s.people[id].sex)
  })
}

export function improvementPct(s: State, id: string) {
  const t = todayStr()
  const pcts: number[] = []
  for (const ex of MAIN_LIFTS) {
    const early = bestE1RM(s, id, ex, addDays(t, -56), addDays(t, -43))
    const late = bestE1RM(s, id, ex, addDays(t, -13), t)
    if (early && late) pcts.push((late - early) / early)
  }
  return avg(pcts) * 100
}

export function consistencyPct(s: State, id: string, days = 56) {
  const t = todayStr()
  let sched = 0
  let done = 0
  for (let i = 1; i <= days; i++) {
    const d = addDays(t, -i)
    if (isScheduled(s, id, d)) {
      sched++
      if (didWorkout(s, id, d)) done++
    } else if (didWorkout(s, id, d)) done++
  }
  return sched ? Math.min(100, (done / sched) * 100) : 0
}

export function missedThisWeek(s: State, id: string) {
  const t = todayStr()
  let missed = 0
  for (let i = 1; i <= 6; i++) {
    const d = addDays(t, -i)
    if (isScheduled(s, id, d) && !didWorkout(s, id, d)) missed++
  }
  return missed
}

/* ---------------- PRs ---------------- */

export interface PR {
  exId: string
  w: number
  r: number
  e1rm: number
  date: string
  heaviest: number
  heaviestDate: string
}

export function prBoard(s: State, id: string): PR[] {
  const m = new Map<string, PR>()
  for (const w of userWorkouts(s, id)) {
    for (const e of w.exercises) {
      for (const st of e.sets) {
        if (!st.done || !st.r) continue
        const v = e1rm(st.w, st.r)
        const cur = m.get(e.exId)
        if (!cur) m.set(e.exId, { exId: e.exId, w: st.w, r: st.r, e1rm: v, date: w.date, heaviest: st.w, heaviestDate: w.date })
        else {
          if (v > cur.e1rm) Object.assign(cur, { w: st.w, r: st.r, e1rm: v, date: w.date })
          if (st.w > cur.heaviest) Object.assign(cur, { heaviest: st.w, heaviestDate: w.date })
        }
      }
    }
  }
  // PRs the user entered by hand (e.g. lifted before using the app)
  if (id === s.meId) {
    for (const mp of s.manualPRs ?? []) {
      const v = e1rm(mp.w, mp.r)
      const cur = m.get(mp.exId)
      if (!cur) m.set(mp.exId, { exId: mp.exId, w: mp.w, r: mp.r, e1rm: v, date: mp.date, heaviest: mp.w, heaviestDate: mp.date })
      else {
        if (v > cur.e1rm) Object.assign(cur, { w: mp.w, r: mp.r, e1rm: v, date: mp.date })
        if (mp.w > cur.heaviest) Object.assign(cur, { heaviest: mp.w, heaviestDate: mp.date })
      }
    }
  }
  return [...m.values()]
}

/** PRs set in `w` compared with everything logged before it */
export function detectPRs(s: State, w: Workout) {
  const out: { exId: string; w: number; r: number; e1rm: number; prev: number }[] = []
  const prior = userWorkouts(s, w.userId).filter((x) => x.id !== w.id && (x.date < w.date || (x.date === w.date && x.startedAt < w.startedAt)))
  for (const e of w.exercises) {
    let prev = 0
    for (const p of prior) for (const pe of p.exercises) if (pe.exId === e.exId) for (const st of pe.sets) if (st.done) prev = Math.max(prev, e1rm(st.w, st.r))
    let best: { w: number; r: number; v: number } | null = null
    for (const st of e.sets) {
      if (!st.done) continue
      const v = e1rm(st.w, st.r)
      if (!best || v > best.v) best = { w: st.w, r: st.r, v }
    }
    if (best && prev > 0 && best.v > prev + 0.01) out.push({ exId: e.exId, w: best.w, r: best.r, e1rm: best.v, prev })
  }
  return out
}

/** Most recent logged sets for an exercise (before today's active session) */
export function lastSets(s: State, id: string, exId: string) {
  const ws = userWorkouts(s, id)
  for (let i = ws.length - 1; i >= 0; i--) {
    const e = ws[i].exercises.find((x) => x.exId === exId)
    if (e && e.sets.some((x) => x.done)) return { date: ws[i].date, sets: e.sets.filter((x) => x.done) }
  }
  return null
}

export function exerciseHistory(s: State, id: string, exId: string) {
  const out: { date: string; e1rm: number; top: number }[] = []
  for (const w of userWorkouts(s, id)) {
    const e = w.exercises.find((x) => x.exId === exId)
    if (!e) continue
    const done = e.sets.filter((x) => x.done)
    if (!done.length) continue
    out.push({ date: w.date, e1rm: Math.max(...done.map((x) => e1rm(x.w, x.r))), top: Math.max(...done.map((x) => x.w)) })
  }
  return out
}

export const exName = (s: State, exId: string) =>
  s.exerciseNames?.[exId] ??
  s.customExercises.find((e) => e.id === exId)?.name ??
  EXERCISES.find((e) => e.id === exId)?.name ??
  s.sharedExercises?.find((e) => e.id === exId)?.name ??
  exId

/** The original built-in name, if this is a built-in exercise */
export const builtInName = (exId: string) => EXERCISES.find((e) => e.id === exId)?.name

export const allExercises = (s: State) => [
  ...EXERCISES.map((e) => (s.exerciseNames?.[e.id] ? { ...e, name: s.exerciseNames[e.id] } : e)),
  ...s.customExercises,
]

/** Rename any exercise. Built-ins keep their id (so history and PRs stay linked); an empty name resets a built-in. */
export function renameExercise(s: State, exId: string, name: string): State {
  const n = name.trim()
  if (s.customExercises.some((e) => e.id === exId)) {
    if (!n) return s
    return { ...s, customExercises: s.customExercises.map((e) => (e.id === exId ? { ...e, name: n } : e)) }
  }
  const names = { ...(s.exerciseNames ?? {}) }
  if (!n || n === builtInName(exId)) delete names[exId]
  else names[exId] = n
  return { ...s, exerciseNames: names }
}

/* ---------------- battles ---------------- */

export const BATTLE_META = {
  lockedin: { name: 'Locked-In Battle', emoji: '🔒', desc: 'Higher average Locked-In Score wins' },
  liftoff: { name: 'Lift-Off', emoji: '🏋️', desc: 'One lift. Biggest % gain or best ratio to body weight' },
  prshowdown: { name: 'PR Showdown', emoji: '⚔️', desc: 'Every shared lift, side by side (relative to body weight)' },
  consistency: { name: 'Consistency Duel', emoji: '📅', desc: 'Most workouts completed' },
} as const

export const battleEnd = (b: Battle) => addDays(b.startDate, b.weeks * 7 - 1)
export const battleActive = (b: Battle) => todayStr() <= battleEnd(b)
export const daysLeft = (b: Battle) => Math.max(0, diffDays(battleEnd(b), todayStr()) + 1)

export interface BattleScore {
  a: number
  b: number
  fmt: (v: number) => string
  rows?: { exId: string; a: number; b: number }[]
}

function liftVal(s: State, bt: Battle, id: string, upto: string) {
  const ex = bt.liftId ?? 'bench'
  if (bt.liftMetric === 'ratio') {
    const best = bestE1RM(s, id, ex, addDays(bt.startDate, -28), upto)
    return best / weightOn(s, id, upto)
  }
  let base = bestE1RM(s, id, ex, addDays(bt.startDate, -28), addDays(bt.startDate, -1))
  if (!base) base = bestE1RM(s, id, ex, '0000-01-01', addDays(bt.startDate, -1))
  const cur = bestE1RM(s, id, ex, bt.startDate, upto)
  if (!base) return 0
  return cur ? ((cur - base) / base) * 100 : 0
}

export function sharedLifts(s: State, a: string, b: string, upto = todayStr()) {
  const set = (id: string) => new Set(userWorkouts(s, id).filter((w) => w.date <= upto).flatMap((w) => w.exercises.map((e) => e.exId)))
  const sa = set(a)
  return [...set(b)].filter((x) => sa.has(x) && !allExercises(s).find((e) => e.id === x)?.bw)
}

export function battleScore(s: State, bt: Battle, upto?: string): BattleScore {
  const end = battleEnd(bt)
  const t = upto ?? (todayStr() < end ? todayStr() : end)
  return memo(s, `battle|${bt.id}|${bt.a}|${t}|${bt.b}`, () => {
    switch (bt.type) {
      case 'lockedin': {
        const pts: string[] = []
        for (let d = addDays(bt.startDate, 6); d <= t; d = addDays(d, 7)) pts.push(d)
        if (!pts.length || pts[pts.length - 1] !== t) pts.push(t)
        const f = (id: string) => avg(pts.map((d) => computeScore(s, id, d).total))
        return { a: f(bt.a), b: f(bt.b), fmt: (v: number) => v.toFixed(1) }
      }
      case 'liftoff':
        return {
          a: liftVal(s, bt, bt.a, t),
          b: liftVal(s, bt, bt.b, t),
          fmt: bt.liftMetric === 'ratio' ? (v: number) => `${v.toFixed(2)}×` : (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`,
        }
      case 'consistency': {
        const f = (id: string) => {
          let n = 0
          for (let d = bt.startDate; d <= t; d = addDays(d, 1)) if (didWorkout(s, id, d)) n++
          return n
        }
        return { a: f(bt.a), b: f(bt.b), fmt: (v: number) => String(v) }
      }
      case 'prshowdown': {
        const rows = sharedLifts(s, bt.a, bt.b, t).map((ex) => ({
          exId: ex,
          a: bestE1RM(s, bt.a, ex, '0000-01-01', t) / weightOn(s, bt.a, t),
          b: bestE1RM(s, bt.b, ex, '0000-01-01', t) / weightOn(s, bt.b, t),
        }))
        return {
          a: rows.filter((r) => r.a > r.b).length,
          b: rows.filter((r) => r.b > r.a).length,
          fmt: (v: number) => String(v),
          rows,
        }
      }
    }
  })
}

/** daily series for the VS chart */
export function battleSeries(s: State, bt: Battle) {
  const end = battleEnd(bt)
  const t = todayStr() < end ? todayStr() : end
  const out: { date: string; a: number; b: number }[] = []
  for (let d = bt.startDate; d <= t; d = addDays(d, 1)) {
    if (bt.type === 'lockedin') out.push({ date: d, a: computeScore(s, bt.a, d).total, b: computeScore(s, bt.b, d).total })
    else {
      const sc = battleScore(s, bt, d)
      out.push({ date: d, a: +sc.a.toFixed(2), b: +sc.b.toFixed(2) })
    }
  }
  return out
}

/** result from perspective of user `me`: 'W' | 'L' | 'D' | null when active */
export function battleResult(s: State, bt: Battle, me: string) {
  if (battleActive(bt)) return null
  const sc = battleScore(s, bt)
  const mine = bt.a === me ? sc.a : sc.b
  const theirs = bt.a === me ? sc.b : sc.a
  if (Math.abs(mine - theirs) < 1e-6) return 'D'
  return mine > theirs ? 'W' : 'L'
}

/** Win / loss / draw record across finished battles */
export function record(s: State, id = s.meId) {
  const r = { W: 0, L: 0, D: 0 }
  for (const b of s.battles) {
    if (b.a !== id && b.b !== id) continue
    const res = battleResult(s, b, id)
    if (res) r[res]++
  }
  return r
}
