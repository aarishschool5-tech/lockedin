export type Unit = 'lb' | 'kg'
export type Goal = 'cut' | 'maintain' | 'bulk'
export type Sex = 'M' | 'F'
export type Meal = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks'
export type Muscle = 'Chest' | 'Back' | 'Legs' | 'Shoulders' | 'Arms' | 'Core'

export interface Person {
  id: string
  name: string
  handle: string
  avatar: string // emoji
  color: string
  tagline: string
  sex: Sex
  age: number
  heightCm: number
  activity: number // TDEE multiplier
  goal: Goal
  goalWeightKg: number
  photo?: string // data URL of an uploaded profile picture
  rateKgWk?: number // planned weekly weight change (negative = lose)
  experience?: 'beginner' | 'intermediate' | 'advanced'
}

export interface Micros {
  fiber?: number // g
  sugar?: number // g
  satFat?: number // g
  sodium?: number // mg
}

export interface Exercise {
  id: string
  name: string
  muscle: Muscle
  custom?: boolean
  bw?: boolean // bodyweight-ish movement (volume uses added weight)
}

export interface WSet {
  w: number // kg
  r: number
  rpe?: number
  done: boolean
}

export interface WExercise {
  exId: string
  sets: WSet[]
}

export interface Workout {
  id: string
  userId: string
  date: string // yyyy-mm-dd
  name: string
  startedAt: number
  durationMin: number
  exercises: WExercise[]
}

export interface WeightEntry {
  userId: string
  date: string
  kg: number
}

export interface FoodEntry {
  id: string
  userId: string
  date: string
  meal: Meal
  name: string
  qty: number
  kcal: number
  p: number
  c: number
  f: number
  serving?: string
  micros?: Micros
}

export interface Food {
  id: string
  name: string
  serving: string
  kcal: number
  p: number
  c: number
  f: number
  micros?: Micros
  source?: 'builtin' | 'usda' | 'off' | 'custom'
  brand?: string
  grams?: number // grams in one serving, for foods measured by weight
  ml?: number // millilitres in one serving, for foods measured by volume
}

export interface DayPlan {
  label: string // 'Rest' means rest day
  exIds: string[]
  /** ideal sets & reps per exercise, shown under the lift name, e.g. "3 × 8–12" */
  goals?: Record<string, string>
  /** @deprecated older imports stored planned sets here */
  targets?: Record<string, { w: number; r: number }[]>
}

export interface Schedule {
  template: string
  name?: string // your own name for the split, e.g. Summer Shred
  days: DayPlan[] // 7 entries, Mon..Sun
}

export type BattleType = 'lockedin' | 'liftoff' | 'prshowdown' | 'consistency'

export interface BattleMsg {
  id: string
  userId: string
  text: string
  img?: string
  ts: number
}

export interface ManualPR {
  id: string
  exId: string
  w: number
  r: number
  date: string
}

export interface Battle {
  id: string
  type: BattleType
  a: string // challenger
  b: string // opponent
  startDate: string
  weeks: number
  liftId?: string
  liftMetric?: 'pct' | 'ratio'
  messages: BattleMsg[]
}

export interface Group {
  id: string
  name: string
  emoji: string
  memberIds: string[]
  code?: string // invite code (accounts)
  owner?: string
}

export interface Measurement {
  date: string
  armCm?: number
  chestCm?: number
  waistCm?: number
}

export interface ActiveWorkout {
  name: string
  startedAt: number
  /** ideal sets & reps for this day's lifts, from the split */
  goals?: Record<string, string>
  exercises: WExercise[]
}

export interface State {
  version: number
  /** your own names for built-in exercises, by id */
  exerciseNames?: Record<string, string>
  /** friends' custom exercises, so their workouts show real names */
  sharedExercises?: Exercise[]
  meId: string
  people: Record<string, Person>
  friendIds: string[]
  schedules: Record<string, Schedule>
  workouts: Workout[]
  weights: WeightEntry[]
  foods: FoodEntry[]
  customExercises: Exercise[]
  savedFoods: Food[]
  battles: Battle[]
  groups: Group[]
  measurements: Measurement[]
  reactions: Record<string, Record<string, string[]>> // feedId -> emoji -> userIds
  activeWorkout: ActiveWorkout | null
  manualPRs: ManualPR[]
  progressPhotos: { id: string; date: string; img: string }[]
  settings: {
    unit: Unit
    restSec: number
    privacy: { weight: boolean; photos: boolean; calories: boolean }
    featuredLifts: string[]
    usdaKey?: string
    /** master switch for all notifications */
    notifications: boolean
    /** which notifications to send (missing = defaults) */
    notify?: { rest?: boolean; battles?: boolean; streak?: boolean; streakHour?: number }
  }
}
