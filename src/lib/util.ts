import type { Unit } from './types'

export const LB_PER_KG = 2.20462

const pad = (n: number) => String(n).padStart(2, '0')
export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayStr = () => toDateStr(new Date())
export const parseDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (s: string, n: number) => {
  const d = parseDate(s)
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}
export const diffDays = (a: string, b: string) => Math.round((parseDate(a).getTime() - parseDate(b).getTime()) / 86400000)
/** Monday = 0 ... Sunday = 6 */
export const dayIdx = (s: string) => (parseDate(s).getDay() + 6) % 7
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const fmtDate = (s: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  parseDate(s).toLocaleDateString(undefined, opts)
export const relDay = (s: string) => {
  const n = diffDays(todayStr(), s)
  if (n === 0) return 'Today'
  if (n === 1) return 'Yesterday'
  if (n < 7) return `${n}d ago`
  return fmtDate(s)
}

// deterministic RNG
export function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const uid = () => Math.random().toString(36).slice(2, 10)
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const avg = (a: number[]) => (a.length ? sum(a) / a.length : 0)

// units — storage is always kg
export const toDisp = (kg: number, u: Unit) => (u === 'lb' ? kg * LB_PER_KG : kg)
export const fromDisp = (v: number, u: Unit) => (u === 'lb' ? v / LB_PER_KG : v)
export const roundW = (kg: number, u: Unit) => {
  const v = toDisp(kg, u)
  return u === 'lb' ? Math.round(v) : Math.round(v * 2) / 2
}
export const fmtW = (kg: number, u: Unit, withUnit = true) => `${roundW(kg, u)}${withUnit ? ' ' + u : ''}`
export const fmtNum = (n: number) => Math.round(n).toLocaleString()
export const fmtVol = (kg: number, u: Unit) => {
  const v = toDisp(kg, u)
  return v >= 10000 ? `${(v / 1000).toFixed(1)}k ${u}` : `${fmtNum(v)} ${u}`
}
export const cmToIn = (cm: number) => cm / 2.54
