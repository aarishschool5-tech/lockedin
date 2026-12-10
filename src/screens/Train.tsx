import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { RenameExercise } from '../components/RenameExercise'
import { normalizeGoal } from '../lib/importWorkout'
import { useNav, Card, Btn, ScreenHeader, Label, Input, Toggle, Chips } from '../components/ui'
import { Icon } from '../components/Icon'
import ExercisePicker from '../components/ExercisePicker'
import { TEMPLATES } from '../lib/data'
import { exName, userWorkouts, workoutVolume, detectPRs, didWorkout, lastSets, isScheduled } from '../lib/score'
import { startWorkout, dayGoals } from '../lib/actions'
import { DAY_NAMES, todayStr, dayIdx, addDays, fmtVol, fmtDate, roundW, parseDate, toDateStr } from '../lib/util'
import type { DayPlan } from '../lib/types'

const TPL_INFO: Record<string, string> = {
  PPL: 'Push, pull, legs twice a week. 6 days.',
  'Upper/Lower': 'Upper and lower body, twice each. 4 days.',
  'Bro Split': 'One muscle group per day. 5 days.',
  'Full Body': 'Everything, three times a week. 3 days.',
}

export default function Train() {
  const { s, set } = useStore()
  const nav = useNav()
  const u = s.settings.unit
  const sch = s.schedules[s.meId]
  const today = todayStr()
  const ti = dayIdx(today)
  const monday = addDays(today, -ti)
  const [sel, setSelRaw] = useState(ti)
  // doing a different day's workout today (doesn't change the split)
  const [swap, setSwap] = useState<number | null>(null)
  const setSel = (i: number) => { setSelRaw(i); setSwap(null) }
  const noSplit = sch.template === 'None'
  const planned = sch.days[sel]
  const plan = sel === ti && swap !== null ? sch.days[swap] : planned
  const swapOptions = sch.days
    .map((d, i) => ({ d, i }))
    .filter(({ d }, k, all) => d.label !== 'Rest' && all.findIndex((o) => o.d.label === d.label) === k)

  const go = () => {
    if (!s.activeWorkout) set((x) => startWorkout(x, plan.label === 'Rest' ? 'Free session' : plan.label, plan.label === 'Rest' ? [] : plan.exIds))
    nav.push({ kind: 'workout' })
  }

  return (
    <div>
      <ScreenHeader
        title="Train"
        right={
          <button onClick={() => nav.push({ kind: 'history' })} className="flex items-center gap-1.5 rounded-full bg-card border border-line px-3 py-1.5 text-xs font-semibold hover:bg-card2 cursor-pointer">
            <Icon name="calendar" size={14} /> History
          </button>
        }
      />
      <div className="px-5 pt-5 space-y-6 stagger">
        {noSplit ? (
          <Card className="!p-6 text-center">
            <div className="text-2xl font-black italic uppercase">Set up your split</div>
            <div className="text-sm text-mute mt-1 mb-5">Pick a template or build your own, then LockedIn tells you what to train each day.</div>
            <Btn size="lg" className="w-full" onClick={() => nav.push({ kind: 'splitEditor' })}>Set up your split</Btn>
          </Card>
        ) : (
          <>
            <Card className="!p-5">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <Label>Your split</Label>
                  <div className="text-2xl font-black italic uppercase -mt-1">{splitName(sch)}</div>
                </div>
                <button onClick={() => nav.push({ kind: 'splitEditor' })} className="flex items-center gap-1.5 rounded-full bg-card2 border border-line px-3 py-1.5 text-xs font-semibold hover:text-white text-zinc-300 cursor-pointer">
                  <Icon name="edit" size={13} /> Edit split
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1">
                {sch.days.map((d, i) => {
                  const date = addDays(monday, i)
                  const did = didWorkout(s, s.meId, date)
                  const rest = d.label === 'Rest'
                  const missed = date < today && !rest && !did
                  return (
                    <button key={i} onClick={() => setSel(i)} className={`rounded-xl py-2 text-center border transition cursor-pointer ${sel === i ? 'border-accent bg-accent/10' : 'border-transparent'}`}>
                      <div className={`text-[10px] font-bold ${i === ti ? 'text-accent' : 'text-mute'}`}>{i === ti ? 'Today' : DAY_NAMES[i]}</div>
                      <div className={`text-[11px] font-black truncate px-0.5 mt-0.5 ${rest ? 'text-zinc-600' : ''}`}>{rest ? 'Rest' : d.label.slice(0, 5)}</div>
                      <div className="h-3 mt-1 flex justify-center items-center">
                        {did ? <span className="h-1.5 w-1.5 rounded-full bg-accent" /> : missed ? <span className="h-1.5 w-1.5 rounded-full border border-zinc-500" /> : null}
                      </div>
                    </button>
                  )
                })}
              </div>
            </Card>

            <Card className="!p-5">
              {!s.activeWorkout && sel === ti && swapOptions.length > 1 && (
                <div className="mb-4">
                  <div className="text-[11px] text-mute mb-2">Doing a different workout today?</div>
                  <Chips
                    options={[
                      { v: 'planned', label: planned.label === 'Rest' ? 'Rest (planned)' : `${planned.label} (planned)` },
                      ...swapOptions.filter(({ d }) => d.label !== planned.label).map(({ d, i }) => ({ v: String(i), label: d.label })),
                    ]}
                    value={swap === null ? 'planned' : String(swap)}
                    onChange={(v) => setSwap(v === 'planned' ? null : Number(v))}
                  />
                  {swap !== null && (
                    <div className="text-[11px] text-sky/80 mt-2">Just for today. Your split stays the same, so {DAY_NAMES[ti]} is still {planned.label === 'Rest' ? 'a rest day' : planned.label} next week.</div>
                  )}
                </div>
              )}
              {s.activeWorkout ? (
                <>
                  <Label>In progress</Label>
                  <div className="text-2xl font-black italic uppercase">{s.activeWorkout.name}</div>
                  <Btn size="lg" className="w-full mt-4 uppercase italic font-black" onClick={() => nav.push({ kind: 'workout' })}>Resume workout</Btn>
                </>
              ) : plan.label === 'Rest' ? (
                <>
                  <Label>{sel === ti ? 'Today' : DAY_NAMES[sel]}</Label>
                  <div className="text-2xl font-black italic uppercase">Rest day</div>
                  <div className="text-sm text-mute mt-1 mb-4">Recovery counts toward your streak.</div>
                  <Btn variant="dark" className="w-full" onClick={go}>Train anyway</Btn>
                </>
              ) : (
                <>
                  <Label>{sel === ti ? 'Ready to train?' : DAY_NAMES[sel]}</Label>
                  <div className="text-3xl font-black italic uppercase -mt-1">{plan.label} day</div>
                  <div className="mt-4 divide-y divide-line">
                    {plan.exIds.map((id) => {
                      const last = lastSets(s, s.meId, id)
                      const top = last?.sets.reduce((a, b) => (b.w > a.w ? b : a), last.sets[0])
                      const goal = dayGoals(plan)?.[id]
                      return (
                        <div key={id} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold">{exName(s, id)}</div>
                            {goal && <div className="text-[11px] font-semibold text-sky/80 num mt-0.5">{goal}</div>}
                          </div>
                          <span className="text-xs text-mute num shrink-0">{last && top ? `${last.sets.length} × ${top.r} · ${top.w ? `${roundW(top.w, u)} ${u}` : 'BW'}` : 'New'}</span>
                        </div>
                      )
                    })}
                  </div>
                  <Btn size="lg" className="w-full mt-4 uppercase italic font-black" onClick={go}>
                    Start {plan.label} workout
                  </Btn>
                  {sel !== ti && <div className="text-[11px] text-mute text-center mt-2">Logged as today's session</div>}
                </>
              )}
            </Card>
          </>
        )}
      </div>
    </div>
  )
}

/* ---------------- split editor ---------------- */

export const splitName = (sch: { template: string; name?: string }) =>
  sch.name?.trim() || (sch.template === 'Custom' ? 'Custom split' : sch.template)

export function SplitEditor() {
  const { s, set, toast } = useStore()
  const nav = useNav()
  const sch = s.schedules[s.meId]
  const [stage, setStage] = useState<'templates' | 'days'>(sch.template === 'None' ? 'templates' : 'days')
  const [open, setOpen] = useState<number | null>(dayIdx(todayStr()))
  const [picker, setPicker] = useState<number | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [goalDraft, setGoalDraft] = useState<Record<string, string>>({})

  const applyTpl = (t: string) => {
    const days = t === 'Custom' ? DAY_NAMES.map(() => ({ label: 'Rest', exIds: [] })) : TEMPLATES[t].map((d) => ({ ...d, exIds: [...d.exIds] }))
    set((x) => ({ ...x, schedules: { ...x.schedules, [x.meId]: { template: t, days } } }))
    setStage('days')
    toast(t === 'Custom' ? 'Blank week. Add your days.' : `${t} applied`)
  }

  const updDay = (i: number, patch: Partial<DayPlan>) =>
    set((x) => {
      const cur = x.schedules[x.meId]
      return { ...x, schedules: { ...x.schedules, [x.meId]: { template: cur.template === 'None' ? 'Custom' : cur.template.endsWith('(edited)') || cur.template === 'Custom' ? cur.template : `${cur.template} (edited)`, days: cur.days.map((d, j) => (j === i ? { ...d, ...patch } : d)) } } }
    })

  const trainingDays = sch.days.filter((d) => d.label !== 'Rest').length

  return (
    <div className="pb-12">
      <ScreenHeader title={stage === 'templates' ? 'Choose a template' : 'Your week'} sub={stage === 'days' ? `${trainingDays} training days` : 'You can customize every day next'} onBack={() => (stage === 'templates' && sch.template !== 'None' ? setStage('days') : nav.pop())} />
      <div className="px-5 pt-5 space-y-3">
        {stage === 'templates' ? (
          <>
            {Object.keys(TEMPLATES).map((t) => (
              <button key={t} onClick={() => applyTpl(t)} className="w-full text-left rounded-2xl bg-card border border-line p-4 hover:border-accent cursor-pointer">
                <div className="flex items-center justify-between">
                  <div className="font-black text-lg">{t}</div>
                  <Icon name="right" size={16} className="text-zinc-600" />
                </div>
                <div className="text-sm text-mute">{TPL_INFO[t]}</div>
                <div className="flex gap-1 mt-3">
                  {TEMPLATES[t].map((d, i) => (
                    <span key={i} className={`flex-1 rounded-md py-1 text-center text-[9px] font-bold ${d.label === 'Rest' ? 'bg-card2 text-zinc-600' : 'bg-accent/15 text-sky'}`}>{d.label === 'Rest' ? '–' : d.label.slice(0, 4)}</span>
                  ))}
                </div>
              </button>
            ))}
            <button onClick={() => nav.push({ kind: 'importWorkout' })} className="w-full text-left rounded-2xl border border-accent/40 bg-accent/[.06] p-4 hover:border-accent cursor-pointer">
              <div className="font-black text-lg flex items-center gap-2"><Icon name="upload" size={18} className="text-accent" /> Import from a doc</div>
              <div className="text-sm text-mute">Paste your program or upload a file. We'll fill in the days and exercises.</div>
            </button>
            <button onClick={() => applyTpl('Custom')} className="w-full text-left rounded-2xl border border-dashed border-zinc-700 p-4 hover:border-accent cursor-pointer">
              <div className="font-black text-lg">Build my own</div>
              <div className="text-sm text-mute">Start from a blank week.</div>
            </button>
          </>
        ) : (
          <>
            <div>
              <Label>Split name</Label>
              <Input
                value={sch.name ?? ''}
                maxLength={30}
                placeholder={sch.template === 'Custom' ? 'e.g. Summer Shred' : sch.template.replace(' (edited)', '')}
                onChange={(e) => set((x) => ({ ...x, schedules: { ...x.schedules, [x.meId]: { ...x.schedules[x.meId], name: e.target.value } } }))}
                className="!font-black"
              />
            </div>
            <Btn variant="dark" className="w-full" onClick={() => nav.push({ kind: 'importWorkout' })}>
              <span className="flex items-center justify-center gap-2"><Icon name="upload" size={16} /> Import from a doc</span>
            </Btn>
            <div className="space-y-2">
              {sch.days.map((d, i) => {
                const rest = d.label === 'Rest'
                const isOpen = open === i
                return (
                  <div key={i} className={`rounded-2xl border transition ${isOpen ? 'border-accent/60 bg-card' : 'border-line bg-card'}`}>
                    <button onClick={() => setOpen(isOpen ? null : i)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left cursor-pointer">
                      <span className="w-9 text-xs font-bold text-mute">{DAY_NAMES[i]}</span>
                      <span className={`flex-1 font-black ${rest ? 'text-zinc-600' : ''}`}>{rest ? 'Rest' : d.label}</span>
                      {!rest && <span className="text-xs text-mute">{d.exIds.length} exercises</span>}
                      <Icon name={isOpen ? 'minimize' : 'right'} size={16} className="text-zinc-600" />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 animate-fadein">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-sm text-mute">Rest day</span>
                          <Toggle on={rest} onChange={(v) => updDay(i, v ? { label: 'Rest', exIds: [] } : { label: 'Workout' })} />
                        </div>
                        {!rest && (
                          <>
                            <Input value={d.label} placeholder="Name this day (e.g. Push)" onChange={(e) => updDay(i, { label: e.target.value })} onBlur={() => !d.label.trim() && updDay(i, { label: 'Workout' })} className="!font-black mb-2" />
                            <div className="space-y-1.5">
                              {d.exIds.map((id, k) => {
                                const goal = goalDraft[`${i}|${id}`] ?? dayGoals(d)?.[id] ?? ''
                                const saveGoal = (v: string) => {
                                  const g = { ...(dayGoals(d) ?? {}) }
                                  const n = normalizeGoal(v)
                                  if (n) g[id] = n
                                  else delete g[id]
                                  updDay(i, { goals: g, targets: undefined })
                                  setGoalDraft((x) => { const y = { ...x }; delete y[`${i}|${id}`]; return y })
                                }
                                return (
                                  <div key={id} className="rounded-xl bg-card2 px-3 py-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs text-mute w-4 font-bold">{k + 1}</span>
                                      <span className="flex-1 text-sm font-semibold">{exName(s, id)}</span>
                                      <button className="text-zinc-600 hover:text-white cursor-pointer p-1" onClick={() => setRenaming(id)} aria-label={`Rename ${exName(s, id)}`}>
                                        <Icon name="edit" size={14} />
                                      </button>
                                      <button className="text-zinc-600 hover:text-bad cursor-pointer" onClick={() => updDay(i, { exIds: d.exIds.filter((x) => x !== id) })} aria-label="Remove">
                                        <Icon name="x" size={16} />
                                      </button>
                                    </div>
                                    <div className="flex items-center gap-2 pl-6 mt-0.5">
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-mute">Goal</span>
                                      <input
                                        value={goal}
                                        placeholder="Add sets × reps, e.g. 3x8-12 or 3xF"
                                        aria-label={`Goal for ${exName(s, id)}`}
                                        enterKeyHint="done"
                                        onChange={(e) => setGoalDraft((x) => ({ ...x, [`${i}|${id}`]: e.target.value }))}
                                        onBlur={(e) => saveGoal(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                                        className="flex-1 min-w-0 bg-transparent outline-none text-xs font-semibold text-sky placeholder:text-zinc-600 placeholder:font-normal border-b border-transparent focus:border-accent py-1"
                                      />
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                            <Btn variant="ghost" className="w-full mt-2" onClick={() => setPicker(i)}>+ Add exercise</Btn>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <button className="w-full text-xs text-mute py-2 hover:text-white cursor-pointer" onClick={() => setStage('templates')}>Start over from a template</button>
            <Btn size="lg" className="w-full" disabled={trainingDays === 0} onClick={() => { toast('Split saved'); nav.pop() }}>Done</Btn>
          </>
        )}
      </div>
      <ExercisePicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        exclude={picker !== null ? sch.days[picker].exIds : []}
        onPick={(id) => picker !== null && updDay(picker, { exIds: [...sch.days[picker].exIds, id] })}
      />
      <RenameExercise exId={renaming} onClose={() => setRenaming(null)} />
    </div>
  )
}

/* ---------------- history (calendar) ---------------- */

export function History() {
  const { s } = useStore()
  const nav = useNav()
  const u = s.settings.unit
  const today = todayStr()
  const [month, setMonth] = useState(() => today.slice(0, 7)) // yyyy-mm
  const [day, setDay] = useState<string | null>(null)

  const ws = userWorkouts(s, s.meId)
  const first = parseDate(month + '-01')
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const cells = Array.from({ length: lead + daysInMonth }, (_, i) => (i < lead ? null : toDateStr(new Date(first.getFullYear(), first.getMonth(), i - lead + 1))))
  const shift = (n: number) => {
    const d = new Date(first.getFullYear(), first.getMonth() + n, 1)
    setMonth(toDateStr(d).slice(0, 7))
    setDay(null)
  }

  const monthWs = ws.filter((w) => w.date.startsWith(month))
  let sched = 0
  let hit = 0
  for (const c of cells) {
    if (!c || c > today || c === today) continue
    if (isScheduled(s, s.meId, c)) {
      sched++
      if (didWorkout(s, s.meId, c)) hit++
    }
  }
  const list = useMemo(
    () => [...(day ? ws.filter((w) => w.date === day) : monthWs)].reverse().map((w) => ({ w, prs: detectPRs(s, w).length })),
    [s, ws, monthWs, day],
  )

  return (
    <div className="pb-12">
      <ScreenHeader title="History" onBack={nav.pop} />
      <div className="px-5 pt-5 space-y-5">
        <Card className="!p-4">
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => shift(-1)} className="p-1.5 rounded-lg hover:bg-card2 cursor-pointer" aria-label="Previous month"><Icon name="back" size={18} /></button>
            <div className="font-black">{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</div>
            <button onClick={() => shift(1)} disabled={month >= today.slice(0, 7)} className="p-1.5 rounded-lg hover:bg-card2 disabled:opacity-30 cursor-pointer" aria-label="Next month"><Icon name="right" size={18} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-mute mb-1">
            {DAY_NAMES.map((d) => <span key={d}>{d[0]}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((c, i) => {
              if (!c) return <span key={i} />
              const did = didWorkout(s, s.meId, c)
              const future = c > today
              const missed = !did && !future && c !== today && isScheduled(s, s.meId, c)
              const n = Number(c.slice(8))
              return (
                <button
                  key={c}
                  onClick={() => setDay(day === c ? null : c)}
                  disabled={future}
                  className={`aspect-square rounded-xl text-sm font-bold num grid place-items-center transition cursor-pointer disabled:cursor-default
                    ${did ? 'btn-primary' : missed ? 'border border-zinc-600 text-zinc-400' : future ? 'text-zinc-700' : 'text-zinc-400'}
                    ${day === c ? 'ring-2 ring-white' : ''} ${c === today && !did ? 'border border-accent text-accent' : ''}`}
                >
                  {n}
                </button>
              )
            })}
          </div>
          <div className="flex gap-4 justify-center mt-3 text-[11px] text-mute">
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-accent" /> Worked out</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-zinc-600" /> Missed</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-card2" /> Rest</span>
          </div>
        </Card>

        <div className="grid grid-cols-3 gap-2">
          <Card className="!p-3 text-center"><div className="text-xl font-black num">{monthWs.length}</div><div className="text-[10px] text-mute uppercase">Workouts</div></Card>
          <Card className="!p-3 text-center"><div className="text-xl font-black num">{sched ? Math.round((hit / sched) * 100) : 0}%</div><div className="text-[10px] text-mute uppercase">On schedule</div></Card>
          <Card className="!p-3 text-center"><div className="text-xl font-black num">{fmtVol(monthWs.reduce((a, w) => a + workoutVolume(w), 0), u).split(' ')[0]}</div><div className="text-[10px] text-mute uppercase">{u} moved</div></Card>
        </div>

        <div>
          <Label>{day ? fmtDate(day, { weekday: 'long', month: 'short', day: 'numeric' }) : 'This month'}</Label>
          <div className="space-y-2">
            {list.length === 0 && <div className="text-sm text-mute text-center py-6">No workouts {day ? 'on this day' : 'this month'}.</div>}
            {list.map(({ w, prs }) => (
              <Card key={w.id} onClick={() => nav.push({ kind: 'workoutDetail', id: w.id })} className="!p-3.5 flex items-center gap-3">
                <div className="w-10 text-center">
                  <div className="text-[10px] text-mute font-bold uppercase">{fmtDate(w.date, { weekday: 'short' })}</div>
                  <div className="text-xl font-black num leading-none">{fmtDate(w.date, { day: 'numeric' })}</div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold flex items-center gap-2">
                    {w.name}
                    {prs > 0 && <span className="text-[10px] bg-accent/15 text-accent rounded-full px-1.5 py-0.5 font-bold">{prs} PR</span>}
                  </div>
                  <div className="text-xs text-mute truncate">{w.durationMin} min · {fmtVol(workoutVolume(w), u)} · {w.exercises.length} exercises</div>
                </div>
                <Icon name="right" size={16} className="text-zinc-600" />
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
