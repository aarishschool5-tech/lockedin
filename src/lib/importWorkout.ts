// Turns a pasted or uploaded workout doc into days and exercises.
// Understands things like:
//   Monday - Push            Day 1: Pull            # Legs            Wed: Rest
//   - Bench Press 3x8-12      Incline DB press 3 sets of 10   Squat 225x5x3   Dips 3xF   RDL 135x8, 155x8, 175xF
import type { Exercise, Muscle } from './types'
import { EXERCISES } from './data'

export interface ParsedExercise {
  raw: string
  name: string
  exId: string | null // matched library/custom exercise, or null = will be created
  muscle: Muscle
  goal: string | null // e.g. "3 × 8–12", "3 sets to failure"
}
export interface ParsedDay { label: string; weekday: number | null; rest: boolean; exercises: ParsedExercise[] }
export interface ParseResult { title: string | null; days: ParsedDay[]; skipped: string[] }

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const WEEKDAY_RE = /\b(mon(day)?|tue(s|sday)?|wed(nesday)?|thu(r|rs|rsday)?|fri(day)?|sat(urday)?|sun(day)?)\b\.?/i
const DAYNUM_RE = /\b(day|week\s*\d+\s*day)\s*(\d+)\b/i

// common names and abbreviations → library ids
const ALIASES: Record<string, string> = {
  'bench': 'bench', 'bench press': 'bench', 'flat bench': 'bench', 'bb bench': 'bench', 'barbell bench press': 'bench',
  'incline bench': 'incline_bench', 'incline barbell press': 'incline_bench',
  'db bench': 'db_bench', 'dumbbell press': 'db_bench', 'db press': 'db_bench',
  'incline db': 'incline_db', 'incline db press': 'incline_db', 'incline dumbbell bench': 'incline_db',
  'fly': 'chest_fly', 'flys': 'chest_fly', 'flyes': 'chest_fly', 'cable flyes': 'chest_fly', 'pec deck': 'chest_fly', 'chest fly': 'chest_fly',
  'dip': 'dips', 'pushups': 'pushup', 'push ups': 'pushup',
  'dl': 'deadlift', 'deadlifts': 'deadlift', 'conventional deadlift': 'deadlift',
  'pullups': 'pullup', 'pull ups': 'pullup', 'chinups': 'chinup', 'chin ups': 'chinup',
  'row': 'bb_row', 'rows': 'bb_row', 'bent over row': 'bb_row', 'bb row': 'bb_row', 'pendlay row': 'bb_row',
  'db row': 'db_row', 'one arm row': 'db_row', 'single arm row': 'db_row',
  'lat pulldown': 'lat_pd', 'lat pull down': 'lat_pd', 'pulldown': 'lat_pd', 'pulldowns': 'lat_pd',
  'cable row': 'cable_row', 'seated row': 'cable_row', 't bar row': 'tbar_row', 'facepull': 'face_pull', 'face pulls': 'face_pull',
  'squat': 'squat', 'squats': 'squat', 'back squat': 'squat', 'bb squat': 'squat', 'front squats': 'front_squat',
  'rdl': 'rdl', 'rdls': 'rdl', 'romanian deadlift': 'rdl', 'stiff leg deadlift': 'rdl', 'sldl': 'rdl',
  'leg press': 'leg_press', 'lunges': 'lunge', 'lunge': 'lunge', 'walking lunges': 'lunge',
  'bulgarian split squat': 'bss', 'bulgarians': 'bss', 'split squat': 'bss', 'split squats': 'bss',
  'leg extension': 'leg_ext', 'leg extensions': 'leg_ext', 'quad extension': 'leg_ext',
  'leg curl': 'leg_curl', 'leg curls': 'leg_curl', 'hamstring curl': 'leg_curl', 'ham curl': 'leg_curl',
  'hip thrusts': 'hip_thrust', 'calf raises': 'calf_raise', 'calves': 'calf_raise',
  'ohp': 'ohp', 'overhead press': 'ohp', 'military press': 'ohp', 'shoulder press': 'db_ohp', 'standing press': 'ohp',
  'db shoulder press': 'db_ohp', 'seated db press': 'db_ohp', 'db ohp': 'db_ohp',
  'lateral raises': 'lat_raise', 'lat raise': 'lat_raise', 'lat raises': 'lat_raise', 'side raises': 'lat_raise', 'side laterals': 'lat_raise',
  'rear delt': 'rear_delt', 'rear delts': 'rear_delt', 'reverse fly': 'rear_delt', 'reverse pec deck': 'rear_delt',
  'arnold press': 'arnold', 'shrugs': 'shrug', 'shrug': 'shrug',
  'curl': 'bb_curl', 'curls': 'bb_curl', 'bb curl': 'bb_curl', 'barbell curls': 'bb_curl', 'ez bar curl': 'bb_curl',
  'db curl': 'db_curl', 'db curls': 'db_curl', 'dumbbell curls': 'db_curl', 'bicep curl': 'db_curl', 'bicep curls': 'db_curl',
  'hammer curls': 'hammer', 'hammers': 'hammer',
  'pushdown': 'tri_pd', 'pushdowns': 'tri_pd', 'tricep pushdowns': 'tri_pd', 'rope pushdown': 'tri_pd', 'triceps pushdown': 'tri_pd',
  'skullcrusher': 'skull', 'skullcrushers': 'skull', 'skull crushers': 'skull', 'close grip bench': 'cgbp', 'cgbp': 'cgbp',
  'plank': 'plank', 'planks': 'plank', 'hanging leg raises': 'hlr', 'leg raises': 'hlr', 'cable crunches': 'cable_crunch', 'ab wheel rollout': 'ab_wheel', 'ab rollouts': 'ab_wheel',
}

const norm = (x: string) =>
  x.toLowerCase().replace(/[’']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\bdumbbells?\b/g, 'db').replace(/\bbarbell\b/g, 'bb').replace(/\s+/g, ' ').trim()
const stem = (w: string) => (w.length > 3 && w.endsWith('es') && !w.endsWith('ses') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)
const tokens = (x: string) => new Set(norm(x).split(' ').filter(Boolean).map(stem))

export function matchExercise(name: string, library: Exercise[]): Exercise | null {
  const n = norm(name)
  if (!n) return null
  const alias = ALIASES[n] ?? ALIASES[n.replace(/s$/, '')]
  if (alias) return library.find((e) => e.id === alias) ?? null
  const exact = library.find((e) => norm(e.name) === n)
  if (exact) return exact
  const tn = tokens(name)
  let best: Exercise | null = null
  let bestScore = 0
  for (const e of library) {
    const te = tokens(e.name)
    let common = 0
    tn.forEach((t) => te.has(t) && common++)
    const score = common / Math.max(tn.size, te.size)
    if (score > bestScore) { bestScore = score; best = e }
  }
  return bestScore >= 0.6 ? best : null
}

export function guessMuscle(name: string): Muscle {
  const n = norm(name)
  if (/chest|bench|fly|pec|push ?up|dip/.test(n)) return 'Chest'
  if (/row|pull|lat|chin|back|deadlift/.test(n)) return 'Back'
  if (/squat|leg|lunge|calf|glute|hip|ham|quad|step/.test(n)) return 'Legs'
  if (/shoulder|delt|raise|overhead|press|shrug/.test(n)) return 'Shoulders'
  if (/curl|tricep|bicep|extension|skull|arm|kickback/.test(n)) return 'Arms'
  return 'Core'
}

// a rep target: 8, 8-12, F / failure / AMRAP
const REP = String.raw`(\d{1,3}(?:\s*[-–]\s*\d{1,3})?|f|failure|amrap)`
const isFail = (r: string) => /^(f|failure|amrap)$/i.test(r.trim())
const fmtReps = (r: string) => (isFail(r) ? 'failure' : r.replace(/\s*[-–]\s*/, '–'))
const fmtSpec = (n: number, r: string) =>
  isFail(r) ? (n === 1 ? '1 set to failure' : `${n} sets to failure`) : `${n} × ${fmtReps(r)}`

/**
 * Reads the sets/reps goal from a line ("3x8-12", "3 sets of 10", "3xF", "225x5x3", "135x8, 155x8, 175xF")
 * and returns it as display text, plus the line with that text (and any weights) removed.
 */
function parseGoal(line: string): { goal: string | null; rest: string } {
  let rest = ` ${line} `
  const X = String.raw`\s*[x×*]\s*`
  const WT = String.raw`(?:@|\bat\b)?\s*\d+(?:\.\d+)?\s*(?:lbs?|pounds|kgs?|kilos?)\b|(?:@|\bat\b)\s*\d+(?:\.\d+)?`
  const strip = (s: string) => { rest = rest.replace(s, ' ') }
  const specs: string[] = []

  // weight x reps x sets: "225x5x3"
  let m = rest.match(new RegExp(String.raw`\b(\d+(?:\.\d+)?)\s*(?:lbs?|kgs?)?${X}${REP}${X}(\d{1,2})\b`, 'i'))
  if (m && Number(m[1]) > 15) { strip(m[0]); specs.push(fmtSpec(Number(m[3]), m[2])) }

  // "3 sets of 8-12" / "3 sets x F" / "3 sets to failure"
  for (const g of [...rest.matchAll(new RegExp(String.raw`\b(\d{1,2})\s*sets?\s*(?:of|x|×|to|till|until)?\s*${REP}\b\s*(?:reps?)?`, 'gi'))]) {
    strip(g[0]); specs.push(fmtSpec(Number(g[1]), g[2]))
  }

  // "a x b" pairs: sets x reps when a is small, otherwise weight x reps
  const pairs = [...rest.matchAll(new RegExp(String.raw`\b(\d+(?:\.\d+)?)\s*(?:lbs?|kgs?)?${X}${REP}(?![\w])`, 'gi'))]
  if (pairs.length) {
    pairs.forEach((p) => strip(p[0]))
    const small = pairs.filter((p) => Number(p[1]) <= 10)
    const heavy = pairs.filter((p) => Number(p[1]) > 10)
    small.forEach((p) => specs.push(fmtSpec(Number(p[1]), p[2])))
    if (heavy.length) {
      const reps = heavy.map((p) => p[2])
      specs.push(reps.every((r) => r === reps[0]) ? fmtSpec(reps.length, reps[0]) : `${reps.length} sets: ${reps.map(fmtReps).join(', ')}`)
    }
  }

  // "10 reps", or a bare "F" / "to failure" / "AMRAP"
  if (!specs.length) {
    m = rest.match(/\b(\d{1,3}(?:\s*[-–]\s*\d{1,3})?)\s*reps?\b/i)
    if (m) { strip(m[0]); specs.push(`${fmtReps(m[1])} reps`) }
  }
  m = rest.match(/(?:^|[\s,+(])(?:to\s+failure|failure|amrap|f)(?=[\s,)]|$)/i)
  if (m) { strip(m[0]); if (!specs.some((x) => /failure/.test(x))) specs.push(specs.length ? 'last set to failure' : 'to failure') }

  // drop weights and leftover joiners
  rest = rest.replace(new RegExp(WT, 'gi'), ' ').replace(/\s\+\s/g, ' ')
  return { goal: specs.length ? specs.join(' + ') : null, rest }
}

const cleanName = (x: string) =>
  x.replace(/\(.*?\)/g, ' ').replace(/\b(sets?|reps?|rpe\s*\d+(\.\d+)?|rest\s*\d+\s*(s|sec|min)?|each( side| arm| leg)?|per side|warm ?up)\b/gi, ' ')
    .replace(/[:\-–—|,;/]+\s*$/g, '').replace(/^[\s:\-–—|,;/]+/g, '').replace(/\s+/g, ' ').trim()

const BULLET = /^\s*(?:[-*•▪◦·]|\d{1,2}[.)]|[a-z][.)])\s+/i

function headingOf(line: string, library: Exercise[]): { label: string; weekday: number | null; rest: boolean } | null {
  const raw = line.replace(/^\s*#+\s*/, '').replace(/[*_]/g, '').trim()
  if (!raw || BULLET.test(line)) return null
  const wd = raw.match(WEEKDAY_RE)
  const dn = raw.match(DAYNUM_RE)
  const md = /^\s*#/.test(line)
  const endsColon = /:\s*$/.test(raw)
  const hasNumbersLikeSets = /\d\s*[x×]\s*\d|\bsets?\b|\breps?\b/i.test(raw)
  if (hasNumbersLikeSets && !wd && !dn) return null
  if (!wd && !dn && !md && !endsColon) {
    // short line naming a split day, e.g. "Push" / "Upper body" / "Legs day"
    const n = norm(raw)
    if (!/^(push|pull|legs?|upper|lower|chest|back|arms?|shoulders?|full body|rest|core|cardio)( (day|body|a|b|1|2))*$/.test(n)) return null
    if (matchExercise(raw, library)) return null
  }
  let label = raw.replace(WEEKDAY_RE, ' ').replace(DAYNUM_RE, ' ').replace(/^[\s:\-–—|,.()]+|[\s:\-–—|,.()]+$/g, '').replace(/\s+/g, ' ').trim()
  label = label.replace(/\bday\b/i, '').trim() || (wd ? cap(wd[0]) : dn ? `Day ${dn[2]}` : 'Workout')
  const rest = /\b(rest|off|recovery)\b/i.test(label)
  return { label: rest ? 'Rest' : cap(label), weekday: wd ? WEEKDAYS.indexOf(wd[1].slice(0, 3).toLowerCase()) : null, rest }
}
const cap = (x: string) => x.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 24)

export function parseWorkoutDoc(text: string, library: Exercise[]): ParseResult {
  const days: ParsedDay[] = []
  const skipped: string[] = []
  let cur: ParsedDay | null = null
  let title: string | null = null
  // CSV rows "Bench,3,8,185" → "Bench 3 sets of 8 @ 185"
  const lines = text.split(/\r?\n/).map((l) => {
    if (/^\W*(exercise|name|movement)\W*[,\t].*\b(sets?|reps?)\b/i.test(l)) return '' // CSV header row
    const cells = l.split(/\t|,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((c) => c.replace(/^"|"$/g, '').trim())
    if (cells.length >= 3 && cells.slice(1).every((c) => /^\d*(\.\d+)?$/.test(c)) && /[a-z]/i.test(cells[0])) {
      const [name, a, b, c] = cells
      return `${name} ${a} sets of ${b}${c ? ' @ ' + c : ''}`
    }
    return l
  })
  for (const line of lines) {
    if (!line.trim()) continue
    const h = headingOf(line, library)
    if (h) {
      cur = { ...h, exercises: [] }
      days.push(cur)
      continue
    }
    const body = line.replace(BULLET, '')
    const { goal, rest } = parseGoal(body)
    const name = cleanName(rest)
    if (!name || !/[a-z]/i.test(name) || name.length > 48) {
      skipped.push(line.trim())
      continue
    }
    const ex = matchExercise(name, library)
    if (!ex && !goal && !days.length && !title && !BULLET.test(line) && name.split(' ').length <= 5) {
      title = cap(name) // first line of the doc, e.g. "My Summer Split"
      continue
    }
    if (!ex && !goal && name.split(' ').length > 5) {
      skipped.push(line.trim()) // probably a sentence, not an exercise
      continue
    }
    if (!cur) {
      cur = { label: 'Workout', weekday: null, rest: false, exercises: [] }
      days.push(cur)
    }
    cur.exercises.push({ raw: line.trim(), name: ex?.name ?? cap(name), exId: ex?.id ?? null, muscle: ex?.muscle ?? guessMuscle(name), goal })
  }
  return { title, days: days.filter((d) => d.rest || d.exercises.length), skipped }
}

/** Tidies a typed goal: "3x8-12" → "3 × 8–12", "3xf" → "3 sets to failure"; anything else is kept as typed. */
export function normalizeGoal(text: string): string {
  const raw = text.trim()
  if (!raw) return ''
  const { goal, rest } = parseGoal(raw)
  return goal && !/[a-z]{3,}/i.test(rest.replace(/\b(sets?|reps?|of|to|failure|amrap)\b/gi, '')) ? goal : raw
}

/** Reads .txt / .md / .csv / .docx into plain text. */
export async function readDocFile(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.docx')) {
    const { unzipSync, strFromU8 } = await import('fflate')
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === 'word/document.xml' })
    const xml = files['word/document.xml']
    if (!xml) throw new Error('That Word file looks empty')
    return strFromU8(xml)
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<w:br\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  }
  if (name.endsWith('.pdf') || name.endsWith('.pages') || name.endsWith('.doc')) {
    throw new Error("Can't read that file type yet. Open it, copy the text and paste it here instead.")
  }
  return file.text()
}
