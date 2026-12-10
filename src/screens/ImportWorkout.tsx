import { useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { useNav, Btn, Card, Input, Label, ScreenHeader } from '../components/ui'
import { Icon } from '../components/Icon'
import { parseWorkoutDoc, readDocFile, matchExercise, type ParsedDay, type ParsedExercise } from '../lib/importWorkout'
import { allExercises } from '../lib/score'
import { newExerciseEntry } from '../lib/actions'
import { fromDisp, roundW, uid } from '../lib/util'
import type { DayPlan, Exercise, State } from '../lib/types'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const EXAMPLE = `My Split
Monday - Push
- Bench press 4x6 @ 185
- Incline DB press 3x10
- Lateral raises 3x15
Tuesday - Pull
- Deadlift 315x5x3
- Pull ups 3x8
Thursday - Legs
- Squat 225x5x5
- Leg curls 3x12`

interface Draft { day: ParsedDay; weekday: number | null; label: string; exercises: ParsedExercise[] }

/** Initial weekday for each parsed day: what the doc says, else the next free day in order */
function placeDays(days: ParsedDay[]): (number | null)[] {
  const taken = new Set(days.map((d) => d.weekday).filter((x): x is number => x !== null))
  let next = 0
  return days.map((d) => {
    if (d.weekday !== null) return d.weekday
    while (next < 7 && taken.has(next)) next++
    if (next >= 7) return null
    taken.add(next)
    return next++
  })
}

export default function ImportWorkout() {
  const { s, set, toast } = useStore()
  const nav = useNav()
  const u = s.settings.unit
  const [text, setText] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [edits, setEdits] = useState<Record<number, Partial<Pick<Draft, 'weekday' | 'label'>> & { removed?: number[] }>>({})
  const [nameEdit, setNameEdit] = useState<string | null>(null)
  const [showHelp, setShowHelp] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const parsed = useMemo(() => parseWorkoutDoc(text, allExercises(s)), [text, s])
  const placed = useMemo(() => placeDays(parsed.days), [parsed])
  const drafts: Draft[] = parsed.days.map((day, i) => ({
    day,
    weekday: edits[i]?.weekday !== undefined ? edits[i].weekday! : placed[i],
    label: edits[i]?.label ?? day.label,
    exercises: day.exercises.filter((_, k) => !edits[i]?.removed?.includes(k)),
  }))
  const splitName = nameEdit ?? parsed.title ?? ''
  const training = drafts.filter((d) => !d.day.rest)
  const newCount = new Set(training.flatMap((d) => d.exercises.filter((e) => !e.exId).map((e) => e.name.toLowerCase()))).size
  const clash = DAYS.map((_, wd) => drafts.filter((d) => d.weekday === wd).length).some((n) => n > 1)

  const onText = (v: string) => { setText(v); setEdits({}); setNameEdit(null); setErr(null) }
  const upload = async (f: File | undefined) => {
    if (!f) return
    setErr(null)
    try {
      onText(await readDocFile(f))
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const editDay = (i: number, patch: Partial<Draft> & { removeEx?: number }) =>
    setEdits((x) => {
      const cur = x[i] ?? {}
      const removed = patch.removeEx !== undefined ? [...(cur.removed ?? []), patch.removeEx] : cur.removed
      const { removeEx: _r, ...rest } = patch
      return { ...x, [i]: { ...cur, ...rest, removed } }
    })

  /** Creates any new exercises and returns (state with them, id lookup) */
  const withExercises = (x: State, list: ParsedExercise[]): [State, (e: ParsedExercise) => string] => {
    const created: Exercise[] = []
    const lib = () => [...allExercises(x), ...created]
    const idFor = (e: ParsedExercise) => {
      if (e.exId) return e.exId
      const found = matchExercise(e.name, lib())
      if (found) return found.id
      const ex: Exercise = { id: 'c_' + uid(), name: e.name, muscle: e.muscle, custom: true }
      created.push(ex)
      return ex.id
    }
    list.forEach(idFor)
    return [{ ...x, customExercises: [...x.customExercises, ...created] }, idFor]
  }
  const kg = (e: ParsedExercise, w: number | null) => (w === null ? 0 : fromDisp(w, e.unit ?? u))
  const targetsOf = (d: Draft, idFor: (e: ParsedExercise) => string) => {
    const t: Record<string, { w: number; r: number }[]> = {}
    for (const e of d.exercises) if (e.sets.length) t[idFor(e)] = e.sets.map((st) => ({ w: kg(e, st.w), r: st.r }))
    return Object.keys(t).length ? t : undefined
  }

  const saveSplit = () => {
    set((x0) => {
      const [x, idFor] = withExercises(x0, training.flatMap((d) => d.exercises))
      const days: DayPlan[] = DAYS.map(() => ({ label: 'Rest', exIds: [] }))
      for (const d of drafts) {
        if (d.weekday === null) continue
        days[d.weekday] = d.day.rest
          ? { label: 'Rest', exIds: [] }
          : { label: d.label.trim() || 'Workout', exIds: [...new Set(d.exercises.map(idFor))], targets: targetsOf(d, idFor) }
      }
      return { ...x, schedules: { ...x.schedules, [x.meId]: { template: 'Custom', name: splitName.trim() || undefined, days } } }
    })
    toast(`${splitName.trim() || 'Split'} saved`)
    nav.pop()
  }

  const startNow = (d: Draft) => {
    set((x0) => {
      const [x, idFor] = withExercises(x0, d.exercises)
      const entries = d.exercises.map((e) => {
        const id = idFor(e)
        const fromDoc = e.sets.length ? e.sets.map((st) => ({ w: kg(e, st.w), r: st.r })) : undefined
        return fromDoc ? { exId: id, sets: fromDoc.map((st) => ({ ...st, done: false })) } : newExerciseEntry(x, id)
      })
      const active = x.activeWorkout
      return {
        ...x,
        activeWorkout: active
          ? { ...active, exercises: [...active.exercises, ...entries] }
          : { name: d.label.trim() || 'Workout', startedAt: Date.now(), exercises: entries },
      }
    })
    nav.pop()
    nav.push({ kind: 'workout' })
  }

  const setsText = (e: ParsedExercise) => {
    if (!e.sets.length) return 'Sets not listed'
    const same = e.sets.every((x) => x.w === e.sets[0].w && x.r === e.sets[0].r)
    const disp = (v: number) => roundW(fromDisp(v, e.unit ?? u), u)
    const w = (v: number | null) => (v === null ? '' : ` @ ${disp(v)} ${u}`)
    return same ? `${e.sets.length} × ${e.sets[0].r}${w(e.sets[0].w)}` : e.sets.map((x) => `${x.w === null ? '–' : disp(x.w)}×${x.r}`).join(', ') + ` ${u}`
  }

  return (
    <div className="pb-16">
      <ScreenHeader title="Import from a doc" sub="Paste your program or upload a file" onBack={nav.pop} />
      <div className="px-5 pt-5 space-y-5">
        <div className="space-y-2">
          <textarea
            value={text}
            onChange={(e) => onText(e.target.value)}
            placeholder={EXAMPLE}
            rows={text ? 7 : 11}
            className="w-full rounded-2xl bg-white/[.04] border border-white/10 px-4 py-3 text-[15px] leading-relaxed outline-none focus:border-accent placeholder:text-zinc-600 resize-y font-mono"
            aria-label="Workout doc text"
          />
          <div className="flex gap-2">
            <Btn variant="dark" className="flex-1" onClick={() => fileRef.current?.click()}>
              <span className="flex items-center justify-center gap-2"><Icon name="upload" size={16} /> Upload a file</span>
            </Btn>
            {text && <Btn variant="ghost" onClick={() => onText('')}>Clear</Btn>}
          </div>
          <input ref={fileRef} type="file" accept=".txt,.md,.csv,.docx,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
          <div className="text-xs text-mute">Works with Notes, Google Docs, Word (.docx), text and CSV files. For a PDF, copy the text and paste it above.</div>
          {err && <div className="text-sm text-bad">{err}</div>}
          <button onClick={() => setShowHelp(!showHelp)} className="text-xs text-accent font-bold cursor-pointer">{showHelp ? 'Hide tips' : 'What should it look like?'}</button>
          {showHelp && (
            <Card className="text-sm text-zinc-300 space-y-1.5">
              <div>Put each workout under a heading, like <b>Monday - Push</b>, <b>Day 2: Pull</b> or just <b>Legs</b>.</div>
              <div>One exercise per line. Sets can be written as <b>3x8</b>, <b>3 sets of 10</b>, <b>3x8 @ 185</b>, <b>225x5x3</b> or <b>135x8, 155x8</b>.</div>
              <div>Weights are read as {u} unless the doc says lb or kg.</div>
            </Card>
          )}
        </div>

        {text.trim() && !drafts.length && <Card className="text-center text-sm text-mute">No exercises found yet. Check the tips above.</Card>}

        {drafts.length > 0 && (
          <>
            <div>
              <Label>Split name</Label>
              <Input value={splitName} maxLength={30} placeholder="e.g. Summer Shred" onChange={(e) => setNameEdit(e.target.value)} className="!font-black" />
            </div>

            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <Label>Found {training.length} workout{training.length === 1 ? '' : 's'}</Label>
                {newCount > 0 && <span className="text-xs text-mute -mt-2">{newCount} new exercise{newCount === 1 ? '' : 's'} will be created</span>}
              </div>
              {drafts.map((d, i) => (
                <div key={i} className="rounded-3xl surface p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    {d.day.rest ? (
                      <div className="flex-1 font-black text-zinc-500 italic uppercase">Rest day</div>
                    ) : (
                      <input value={d.label} onChange={(e) => editDay(i, { label: e.target.value })} aria-label="Workout name" className="flex-1 min-w-0 bg-transparent outline-none font-black italic uppercase text-lg border-b border-white/10 focus:border-accent" />
                    )}
                  </div>
                  <div>
                    <div className="text-[11px] text-mute mb-1.5">Which day do you do this?</div>
                    <div className="grid grid-cols-8 gap-1">
                      {DAYS.map((name, wd) => {
                        const on = d.weekday === wd
                        const other = !on && drafts.some((o, j) => j !== i && o.weekday === wd)
                        return (
                          <button key={wd} onClick={() => editDay(i, { weekday: on ? null : wd })} aria-pressed={on} className={`h-9 rounded-lg text-[11px] font-bold cursor-pointer transition ${on ? 'btn-primary' : other ? 'bg-white/[.03] text-zinc-600' : 'bg-white/[.06] text-zinc-300 hover:bg-white/10'}`}>
                            {name.slice(0, 2)}
                          </button>
                        )
                      })}
                      <button onClick={() => editDay(i, { weekday: null })} aria-pressed={d.weekday === null} className={`h-9 rounded-lg text-[10px] font-bold cursor-pointer ${d.weekday === null ? 'bg-white/15 text-white' : 'bg-white/[.03] text-zinc-500'}`}>Skip</button>
                    </div>
                  </div>
                  {!d.day.rest && (
                    <div className="space-y-1.5">
                      {d.exercises.map((e) => {
                        const k = d.day.exercises.indexOf(e)
                        return (
                          <div key={k} className="flex items-center gap-2 rounded-xl bg-white/[.04] px-3 py-2">
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-bold truncate flex items-center gap-1.5">
                                {e.name}
                                {!e.exId && <span className="text-[9px] font-black rounded-full bg-accent/15 text-sky px-1.5 py-0.5 shrink-0">NEW</span>}
                              </div>
                              <div className="text-[11px] text-mute num truncate">{setsText(e)}</div>
                            </div>
                            <button onClick={() => editDay(i, { removeEx: k })} aria-label={`Remove ${e.name}`} className="h-8 w-8 grid place-items-center rounded-full text-zinc-500 hover:text-white hover:bg-white/10 cursor-pointer">
                              <Icon name="x" size={14} />
                            </button>
                          </div>
                        )
                      })}
                      {d.exercises.length > 0 && (
                        <button onClick={() => startNow(d)} className="w-full mt-1 text-xs font-bold text-accent py-2 cursor-pointer">
                          {s.activeWorkout ? 'Add these to my current workout' : 'Start this workout now'} ›
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {parsed.skipped.length > 0 && (
              <div className="text-xs text-mute">Skipped {parsed.skipped.length} line{parsed.skipped.length === 1 ? '' : 's'} that didn't look like exercises: “{parsed.skipped.slice(0, 2).join('”, “')}”{parsed.skipped.length > 2 ? '…' : ''}</div>
            )}
            {clash && <div className="text-xs text-bad">Two workouts are on the same day. Only the last one will be kept.</div>}

            <Btn size="lg" className="w-full" disabled={!drafts.some((d) => d.weekday !== null && !d.day.rest)} onClick={saveSplit}>
              Save as my split
            </Btn>
            <div className="text-xs text-mute text-center -mt-2">Replaces your current split. Days you don't pick become rest days.</div>
          </>
        )}
      </div>
    </div>
  )
}
