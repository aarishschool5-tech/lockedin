import type { DayPlan, State, WExercise, Workout, Battle } from './types'
import { lastSets, detectPRs, battleScore, daysLeft, BATTLE_META } from './score'
import { todayStr, dayIdx, uid } from './util'

export function newExerciseEntry(s: State, exId: string): WExercise {
  const last = lastSets(s, s.meId, exId)
  // carry last time's weights forward; reps start blank (0) so you enter what you actually did
  if (last) return { exId, sets: last.sets.map((x) => ({ w: x.w, r: 0, done: false })) }
  return { exId, sets: [0, 1, 2].map(() => ({ w: 0, r: 0, done: false })) }
}

export function startWorkout(s: State, label?: string, exIds?: string[]): State {
  if (s.activeWorkout) return s
  const day = s.schedules[s.meId].days[dayIdx(todayStr())]
  const name = label ?? (day.label === 'Rest' ? 'Free Session' : day.label)
  const ids = exIds ?? (day.label === 'Rest' ? [] : day.exIds)
  const plan = s.schedules[s.meId].days.find((d) => d.label === name && d.exIds.join() === ids.join()) ?? (exIds ? undefined : day)
  return { ...s, activeWorkout: { name, startedAt: Date.now(), goals: plan ? dayGoals(plan) : undefined, exercises: ids.map((id) => newExerciseEntry(s, id)) } }
}

/** Ideal sets & reps for a split day (older imports stored planned sets instead) */
export function dayGoals(d: DayPlan): Record<string, string> | undefined {
  if (d.goals && Object.keys(d.goals).length) return d.goals
  if (!d.targets) return undefined
  const g: Record<string, string> = {}
  for (const [id, sets] of Object.entries(d.targets)) if (sets.length) g[id] = `${sets.length} × ${sets[0].r}`
  return Object.keys(g).length ? g : undefined
}

export function finishWorkout(s: State): { s: State; workout: Workout | null; prs: ReturnType<typeof detectPRs> } {
  const a = s.activeWorkout
  if (!a) return { s, workout: null, prs: [] }
  const exercises = a.exercises.map((e) => ({ ...e, sets: e.sets.filter((x) => x.done) })).filter((e) => e.sets.length)
  const next = { ...s, activeWorkout: null }
  if (!exercises.length) return { s: next, workout: null, prs: [] }
  const w: Workout = {
    id: 'w_' + uid(),
    userId: s.meId,
    date: todayStr(),
    name: a.name,
    startedAt: a.startedAt,
    durationMin: Math.max(1, Math.round((Date.now() - a.startedAt) / 60000)),
    exercises,
  }
  const prs = detectPRs({ ...s, workouts: [...s.workouts, w] }, w)
  return { s: { ...next, workouts: [...s.workouts, w] }, workout: w, prs }
}

export function battleStatus(s: State, b: Battle) {
  const me = s.meId
  const opp = b.a === me ? b.b : b.a
  const sc = battleScore(s, b)
  const mine = b.a === me ? sc.a : sc.b
  const theirs = b.a === me ? sc.b : sc.a
  const diff = mine - theirs
  const unit = { lockedin: 'pts', liftoff: b.liftMetric === 'ratio' ? '×BW' : '%', consistency: 'workouts', prshowdown: 'lifts' }[b.type]
  const mag = b.type === 'liftoff' ? Math.abs(diff).toFixed(b.liftMetric === 'ratio' ? 2 : 1) : b.type === 'lockedin' ? Math.abs(diff).toFixed(1) : String(Math.abs(diff))
  const name = s.people[opp].name
  const dl = daysLeft(b)
  const when = dl === 1 ? 'last day' : `${dl} days left`
  const text = Math.abs(diff) < 1e-6 ? `Dead even with ${name}, ${when}` : diff > 0 ? `You're up ${mag} ${unit} on ${name}, ${when}` : `${name} is up ${mag} ${unit}, ${when}`
  return { text, diff, mine, theirs, opp, fmt: sc.fmt, meta: BATTLE_META[b.type] }
}
