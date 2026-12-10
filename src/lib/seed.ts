import type { State, Person, Workout, WExercise, FoodEntry, WeightEntry, Schedule, Battle, Measurement, Meal } from './types'
import { TEMPLATES, FOODS } from './data'
import { addDays, todayStr, dayIdx, mulberry32, LB_PER_KG, parseDate } from './util'
import { nutritionTargets } from './score'

interface Profile {
  person: Person
  startKg: number
  trendKgWk: number
  template: keyof typeof TEMPLATES
  adherence: number
  nutrition: number
  logFood: number
  base: { B: number; S: number; D: number; O: number } // e1RM in lb at start
  gainWk: number
  setsMain: number
  setsAcc: number
  seed: number
}

const P = (p: Omit<Person, 'goalWeightKg'> & { goalWeightKg?: number }): Person => ({ goalWeightKg: 80, ...p })

export const PROFILES: Profile[] = [
  {
    person: P({ id: 'me', name: 'You', handle: '@you', avatar: '🦁', color: '#4da3ff', tagline: 'Locked in since day one', sex: 'M', age: 27, heightCm: 180, activity: 1.55, goal: 'bulk', goalWeightKg: 86, rateKgWk: 0.25, experience: 'intermediate' }),
    startKg: 81, trendKgWk: 0.18, template: 'PPL', adherence: 0.86, nutrition: 0.62, logFood: 0.92,
    base: { B: 205, S: 265, D: 335, O: 125 }, gainWk: 0.009, setsMain: 4, setsAcc: 3, seed: 11,
  },
  {
    person: P({ id: 'jake', name: 'Jake', handle: '@jakeneverskips', avatar: '🐺', color: '#38bdf8', tagline: 'Never missed a Monday', sex: 'M', age: 25, heightCm: 175, activity: 1.55, goal: 'maintain', goalWeightKg: 75 }),
    startKg: 74.5, trendKgWk: 0.02, template: 'Upper/Lower', adherence: 0.99, nutrition: 0.72, logFood: 0.95,
    base: { B: 155, S: 185, D: 245, O: 95 }, gainWk: 0.004, setsMain: 3, setsAcc: 3, seed: 22,
  },
  {
    person: P({ id: 'marcus', name: 'Marcus', handle: '@bigmarc', avatar: '🦍', color: '#f97316', tagline: 'Heavy days only', sex: 'M', age: 31, heightCm: 188, activity: 1.5, goal: 'bulk', goalWeightKg: 108 }),
    startKg: 102, trendKgWk: 0.12, template: 'Bro Split', adherence: 0.52, nutrition: 0.3, logFood: 0.55,
    base: { B: 315, S: 405, D: 495, O: 185 }, gainWk: 0.005, setsMain: 4, setsAcc: 3, seed: 33,
  },
  {
    person: P({ id: 'priya', name: 'Priya', handle: '@priyapulls', avatar: '🦊', color: '#f472b6', tagline: '8 weeks in. Not stopping.', sex: 'F', age: 23, heightCm: 163, activity: 1.5, goal: 'bulk', goalWeightKg: 60 }),
    startKg: 57.5, trendKgWk: 0.1, template: 'Full Body', adherence: 0.9, nutrition: 0.55, logFood: 0.85,
    base: { B: 65, S: 85, D: 115, O: 45 }, gainWk: 0.038, setsMain: 3, setsAcc: 3, seed: 44,
  },
  {
    person: P({ id: 'tyler', name: 'Tyler', handle: '@tylercuts', avatar: '🦈', color: '#a78bfa', tagline: 'Macros > motivation', sex: 'M', age: 29, heightCm: 183, activity: 1.6, goal: 'cut', goalWeightKg: 82 }),
    startKg: 89, trendKgWk: -0.45, template: 'Upper/Lower', adherence: 0.92, nutrition: 0.95, logFood: 1,
    base: { B: 225, S: 285, D: 365, O: 140 }, gainWk: 0.0, setsMain: 3, setsAcc: 3, seed: 55,
  },
  {
    person: P({ id: 'sofia', name: 'Sofia', handle: '@sofiadeadlifts', avatar: '🐯', color: '#facc15', tagline: 'Pound for pound, try me', sex: 'F', age: 28, heightCm: 168, activity: 1.65, goal: 'maintain', goalWeightKg: 63 }),
    startKg: 63, trendKgWk: 0, template: 'PPL', adherence: 0.8, nutrition: 0.45, logFood: 0.7,
    base: { B: 140, S: 230, D: 295, O: 90 }, gainWk: 0.011, setsMain: 5, setsAcc: 4, seed: 66,
  },
]

// accessory working weight = ratio × main lift e1RM
const ACC: Record<string, [keyof Profile['base'], number]> = {
  incline_bench: ['B', 0.68], db_bench: ['B', 0.3], incline_db: ['B', 0.26], chest_fly: ['B', 0.2], cgbp: ['B', 0.65],
  bb_row: ['B', 0.62], db_row: ['B', 0.3], lat_pd: ['B', 0.6], cable_row: ['B', 0.6], tbar_row: ['B', 0.55], face_pull: ['B', 0.2],
  front_squat: ['S', 0.6], rdl: ['D', 0.5], leg_press: ['S', 1.45], lunge: ['S', 0.2], bss: ['S', 0.17], leg_ext: ['S', 0.35],
  leg_curl: ['S', 0.3], hip_thrust: ['S', 0.8], calf_raise: ['S', 0.6], db_ohp: ['O', 0.32], lat_raise: ['O', 0.15],
  rear_delt: ['O', 0.12], arnold: ['O', 0.28], shrug: ['D', 0.5], bb_curl: ['B', 0.3], db_curl: ['B', 0.13], hammer: ['B', 0.14],
  tri_pd: ['B', 0.25], skull: ['B', 0.28], cable_crunch: ['B', 0.25],
}
const MAIN: Record<string, keyof Profile['base']> = { bench: 'B', squat: 'S', deadlift: 'D', ohp: 'O' }

const lb5 = (lb: number) => Math.max(5, Math.round(lb / 5) * 5)
const kg = (lb: number) => lb / LB_PER_KG

function makeWorkout(pr: Profile, date: string, week: number, rng: () => number, idx: number): Workout {
  const sched = TEMPLATES[pr.template]
  const day = sched[dayIdx(date)]
  const mult = Math.pow(1 + pr.gainWk, week) * (0.97 + rng() * 0.05)
  const exercises: WExercise[] = day.exIds.map((exId) => {
    if (MAIN[exId]) {
      const e1 = pr.base[MAIN[exId]] * mult
      const reps = [5, 5, 6, 8, 3, 5][Math.floor(rng() * 6)]
      const w = lb5(e1 / (1 + reps / 30))
      return {
        exId,
        sets: Array.from({ length: pr.setsMain }, (_, i) => ({
          w: kg(w), r: Math.max(1, reps - (i === pr.setsMain - 1 && rng() < 0.3 ? 1 : 0)), done: true,
          rpe: i === pr.setsMain - 1 ? 8 + Math.round(rng() * 2) / 1 : undefined,
        })),
      }
    }
    const acc = ACC[exId]
    const reps = 10
    const w = acc ? lb5(pr.base[acc[0]] * acc[1] * mult) : 0
    return { exId, sets: Array.from({ length: pr.setsAcc }, () => ({ w: kg(w), r: w ? reps : reps + 2, done: true })) }
  })
  const start = parseDate(date)
  start.setHours(6 + Math.floor(rng() * 13), Math.floor(rng() * 60))
  return {
    id: `w_${pr.person.id}_${idx}`,
    userId: pr.person.id,
    date,
    name: day.label,
    startedAt: start.getTime(),
    durationMin: 42 + Math.floor(rng() * 40),
    exercises,
  }
}

const MEAL_SPLIT: [Meal, number][] = [['Breakfast', 0.25], ['Lunch', 0.32], ['Dinner', 0.33], ['Snacks', 0.1]]

function makeFoods(pr: Profile, date: string, total: number, rng: () => number, meals: Meal[], real: boolean): FoodEntry[] {
  const out: FoodEntry[] = []
  for (const [meal, share] of MEAL_SPLIT) {
    if (!meals.includes(meal)) continue
    let remaining = total * share
    if (!real) {
      out.push({ id: `f_${pr.person.id}_${date}_${meal}`, userId: pr.person.id, date, meal, name: 'Quick add', qty: 1, kcal: Math.round(remaining), p: Math.round((remaining * 0.3) / 4), c: Math.round((remaining * 0.45) / 4), f: Math.round((remaining * 0.25) / 9) })
      continue
    }
    let n = 0
    while (remaining > 60 && n < 4) {
      const food = FOODS[Math.floor(rng() * FOODS.length)]
      const qty = Math.max(0.5, Math.min(2.5, Math.round((remaining / food.kcal) * (n === 0 ? 1 : 2)) / 2))
      const kcal = Math.round(food.kcal * qty)
      if (kcal > remaining * 1.25 && n > 0) { n++; continue }
      out.push({ id: `f_${pr.person.id}_${date}_${meal}_${n}`, userId: pr.person.id, date, meal, name: food.name, qty, kcal, p: Math.round(food.p * qty), c: Math.round(food.c * qty), f: Math.round(food.f * qty) })
      remaining -= kcal
      n++
    }
  }
  return out
}

export function buildSeed(): State {
  const today = todayStr()
  const DAYS = 56
  const workouts: Workout[] = []
  const weights: WeightEntry[] = []
  const foods: FoodEntry[] = []
  const schedules: Record<string, Schedule> = {}
  const people: State['people'] = {}

  for (const pr of PROFILES) {
    const rng = mulberry32(pr.seed * 7919)
    const id = pr.person.id
    people[id] = pr.person
    schedules[id] = { template: pr.template, days: TEMPLATES[pr.template].map((d) => ({ ...d, exIds: [...d.exIds] })) }
    let wi = 0
    for (let i = DAYS; i >= 0; i--) {
      const date = addDays(today, -i)
      const week = (DAYS - i) / 7
      const isToday = i === 0
      const sched = TEMPLATES[pr.template][dayIdx(date)].label !== 'Rest'
      // workouts (You hasn't trained yet today)
      if (sched && !(isToday && id === 'me')) {
        const skipBias = i < 7 && id === 'marcus' ? 0.35 : 0 // Marcus has been slacking
        const forced = id === 'me' && i > 0 && i <= 12
        if (forced || (rng() < pr.adherence - skipBias && (!isToday || rng() < 0.6))) workouts.push(makeWorkout(pr, date, week, rng, wi++))
      }
      // body weight
      const wkg = pr.startKg + pr.trendKgWk * week + (rng() - 0.5) * 0.9
      if (rng() < (id === 'me' ? 0.88 : 0.7) || i === 0) {
        if (!(isToday && id === 'me')) weights.push({ userId: id, date, kg: Math.round(wkg * 10) / 10 })
      }
      // calories
      if (rng() < pr.logFood) {
        const tgt = nutritionTargets(pr.person, wkg).kcal
        const hit = rng() < pr.nutrition
        const sign = rng() < 0.5 ? -1 : 1
        const total = tgt * (1 + (hit ? (rng() - 0.5) * 0.12 : sign * (0.13 + rng() * 0.18)))
        const meals: Meal[] = isToday ? ['Breakfast', 'Lunch'] : ['Breakfast', 'Lunch', 'Dinner', 'Snacks']
        foods.push(...makeFoods(pr, date, total, rng, meals, id === 'me'))
      }
    }
  }

  const measurements: Measurement[] = Array.from({ length: 8 }, (_, i) => ({
    date: addDays(today, -7 * (7 - i)),
    armCm: +(38.5 + i * 0.12).toFixed(1),
    chestCm: +(104 + i * 0.25).toFixed(1),
    waistCm: +(83.5 + i * 0.1 - (i % 3) * 0.1).toFixed(1),
  }))

  const msg = (userId: string, text: string, minsAgo: number) => ({ id: Math.random().toString(36).slice(2), userId, text, ts: Date.now() - minsAgo * 60000 })
  const battles: Battle[] = [
    { id: 'b1', type: 'lockedin', a: 'me', b: 'jake', startDate: addDays(today, -9), weeks: 2, messages: [msg('jake', "You're not locked in. I am. 🔒", 600), msg('me', 'Is that your warm-up? 😂', 420), msg('jake', '🔥', 30)] },
    { id: 'b2', type: 'liftoff', a: 'marcus', b: 'me', startDate: addDays(today, -20), weeks: 4, liftId: 'bench', liftMetric: 'pct', messages: [msg('marcus', 'Bet. Watch this. 👀', 2000), msg('me', 'Gym called, it misses you 📞', 90)] },
    { id: 'b3', type: 'consistency', a: 'priya', b: 'me', startDate: addDays(today, -3), weeks: 1, messages: [msg('priya', 'Catch me if you can 🏃', 200)] },
    { id: 'b4', type: 'lockedin', a: 'me', b: 'tyler', startDate: addDays(today, -52), weeks: 2, messages: [msg('tyler', 'GG coming soon 🏆', 70000)] },
    { id: 'b5', type: 'prshowdown', a: 'sofia', b: 'me', startDate: addDays(today, -36), weeks: 1, messages: [] },
    { id: 'b6', type: 'consistency', a: 'me', b: 'marcus', startDate: addDays(today, -45), weeks: 2, messages: [msg('me', 'Rest days are for the weak 😤', 60000)] },
    { id: 'b7', type: 'liftoff', a: 'jake', b: 'me', startDate: addDays(today, -30), weeks: 2, liftId: 'squat', liftMetric: 'ratio', messages: [] },
  ]

  return {
    version: 2,
    meId: 'me',
    people,
    friendIds: PROFILES.filter((p) => p.person.id !== 'me').map((p) => p.person.id),
    schedules,
    workouts,
    weights,
    foods,
    customExercises: [],
    savedFoods: [FOODS.find((f) => f.id === 'whey')!, FOODS.find((f) => f.id === 'chicken')!, FOODS.find((f) => f.id === 'rice')!],
    battles,
    groups: [
      { id: 'g1', name: 'Gym Bros', emoji: '🏋️', memberIds: ['me', 'jake', 'marcus', 'priya', 'tyler', 'sofia'] },
      { id: 'g2', name: 'Roommates', emoji: '🏠', memberIds: ['me', 'jake', 'tyler'] },
    ],
    measurements,
    reactions: {},
    activeWorkout: null,
    manualPRs: [],
    progressPhotos: [],
    settings: { unit: 'lb', restSec: 90, privacy: { weight: true, photos: false, calories: true }, featuredLifts: ['bench', 'squat', 'deadlift'], notifications: true },
  }
}
