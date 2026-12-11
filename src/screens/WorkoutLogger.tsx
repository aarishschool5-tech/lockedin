import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { RenameExercise } from '../components/RenameExercise'
import { useNav, Btn, Card, ScreenHeader, Confetti, Label, PhonePortal } from '../components/ui'
import { Icon } from '../components/Icon'
import NumField from '../components/NumField'
import ExercisePicker from '../components/ExercisePicker'
import { finishWorkout, newExerciseEntry } from '../lib/actions'
import { notify, wants } from '../lib/notify'
import { cancelPush, pushReady, schedulePush } from '../lib/push'
import { lastSets, exName, computeScore, workoutVolume, detectPRs, allExercises, e1rm } from '../lib/score'
import { roundW, fromDisp, fmtW, fmtVol, fmtDate } from '../lib/util'
import type { ActiveWorkout, Workout } from '../lib/types'

function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setN(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return n
}
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.max(0, sec % 60)).padStart(2, '0')}`

interface Summary {
  workout: Workout
  prs: ReturnType<typeof detectPRs>
  before: number
  after: number
}

export default function WorkoutLogger() {
  const { s, set, toast, mode } = useStore()
  const nav = useNav()
  const u = s.settings.unit
  const a = s.activeWorkout
  const now = useNow()
  const [picker, setPicker] = useState(false)
  const [restEnd, setRestEnd] = useState<number | null>(null)
  const [restTotal, setRestTotal] = useState(s.settings.restSec)
  const [burst, setBurst] = useState<string | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [nameErr, setNameErr] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  const restLeft = restEnd ? Math.ceil((restEnd - now) / 1000) : 0
  useEffect(() => {
    if (restEnd && restLeft <= 0) {
      setRestEnd(null)
      toast('Rest over. Next set 💪')
      navigator.vibrate?.(200)
    }
  }, [restLeft, restEnd, toast])
  // if the app is in the background when rest ends, send a system notification
  const restNotify = wants(s, 'rest')
  useEffect(() => {
    if (!restEnd || !restNotify) return
    const t = window.setTimeout(() => {
      // the server sends it when this device is set up for push, so don't send a second one
      if (document.visibilityState !== 'visible' && !pushReady()) void notify('Rest over 💪', 'Time for your next set.', 'rest')
    }, Math.max(0, restEnd - Date.now()))
    return () => window.clearTimeout(t)
  }, [restEnd, restNotify])
  // and queue it on the server too, because iPhone freezes the app as soon as you switch away
  const uid = mode.kind === 'account' ? mode.uid : null
  useEffect(() => {
    if (!uid) return
    if (restEnd && restNotify && restEnd > Date.now() + 1500) void schedulePush(uid, { to: uid, kind: 'rest', tag: 'rest', at: restEnd, title: 'Rest over 💪', body: 'Time for your next set.' })
    else void cancelPush(uid, 'rest')
  }, [uid, restEnd, restNotify])
  // if you're looking at the app when rest ends, the in-app alert is enough: pull the server one just before it's due
  useEffect(() => {
    if (!uid || !restEnd) return
    const t = window.setTimeout(() => {
      if (document.visibilityState === 'visible') void cancelPush(uid, 'rest')
    }, Math.max(0, restEnd - Date.now() - 3000))
    return () => window.clearTimeout(t)
  }, [uid, restEnd])

  if (summary) return <WorkoutSummary sm={summary} onDone={() => { nav.setTab('home') }} />
  if (!a) return <div className="p-6"><Btn onClick={nav.pop}>Back</Btn></div>

  const upd = (fn: (w: ActiveWorkout) => ActiveWorkout) => set((x) => (x.activeWorkout ? { ...x, activeWorkout: fn(x.activeWorkout) } : x))
  const updSet = (ei: number, si: number, patch: Partial<ActiveWorkout['exercises'][0]['sets'][0]>) =>
    upd((w) => ({ ...w, exercises: w.exercises.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((st, j) => (j !== si ? st : { ...st, ...patch })) })) }))

  const toggleDone = (ei: number, si: number) => {
    const st = a.exercises[ei].sets[si]
    if (!st.done && !st.r) {
      toast('Enter your reps first')
      document.querySelector<HTMLInputElement>(`[data-reps="${ei}-${si}"]`)?.focus()
      return
    }
    updSet(ei, si, { done: !st.done })
    if (!st.done) {
      setBurst(`${ei}-${si}`)
      setTimeout(() => setBurst(null), 500)
      setRestTotal(s.settings.restSec)
      setRestEnd(Date.now() + s.settings.restSec * 1000)
      navigator.vibrate?.(30)
    }
  }

  const elapsed = Math.floor((now - a.startedAt) / 1000)
  const doneSets = a.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0)
  const vol = a.exercises.reduce((v, e) => v + e.sets.filter((x) => x.done).reduce((q, x) => q + x.w * x.r, 0), 0)

  const finish = () => {
    if (!a.name.trim()) {
      setNameErr(true)
      nameRef.current?.focus()
      toast('Give your workout a name first')
      return
    }
    if (!doneSets) {
      toast('Log at least one set first')
      return
    }
    const before = computeScore(s, s.meId).total
    const r = finishWorkout({ ...s, activeWorkout: { ...a, name: a.name.trim() } })
    if (!r.workout) return
    const after = computeScore(r.s, s.meId).total
    set(() => r.s)
    setSummary({ workout: r.workout, prs: r.prs, before, after })
  }

  return (
    <div className="pb-40">
      <ScreenHeader
        title={
          <div className={`flex items-center gap-1.5 -ml-1 pl-1 pr-1 rounded-lg border-b-2 transition ${nameErr ? 'border-bad' : 'border-white/15 focus-within:border-accent'}`}>
            <input
              ref={nameRef}
              value={a.name}
              maxLength={40}
              aria-label="Workout name"
              placeholder="Name your workout"
              enterKeyHint="done"
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              onChange={(e) => { setNameErr(false); upd((w) => ({ ...w, name: e.target.value })) }}
              className="bg-transparent outline-none w-full min-w-0 uppercase italic font-black placeholder:normal-case placeholder:not-italic placeholder:font-semibold placeholder:text-zinc-500"
            />
            {a.name ? (
              <button aria-label="Clear name" onClick={() => { upd((w) => ({ ...w, name: '' })); nameRef.current?.focus() }} className="h-7 w-7 shrink-0 grid place-items-center rounded-full bg-white/[.08] text-zinc-300 hover:bg-white/15 cursor-pointer">
                <Icon name="x" size={14} stroke={2.5} />
              </button>
            ) : (
              <Icon name="edit" size={16} className="shrink-0 text-zinc-500" />
            )}
          </div>
        }
        sub={<span className="num">⏱ {mmss(elapsed)} · {doneSets} sets · {fmtVol(vol, u)}</span>}
        onBack={nav.pop}
        right={<Btn size="sm" onClick={finish}>Finish</Btn>}
      />
      <RenameExercise exId={renaming} onClose={() => setRenaming(null)} />

      <div className="px-4 pt-4 space-y-3">
        {a.exercises.length === 0 && (
          <Card className="text-center text-sm text-mute py-8">Empty session. Add your first exercise below.</Card>
        )}
        {a.exercises.map((e, ei) => {
          const last = lastSets(s, s.meId, e.exId)
          const info = allExercises(s).find((x) => x.id === e.exId)
          return (
            <Card key={e.exId + ei} className="!p-3">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <button onClick={() => setRenaming(e.exId)} className="font-black text-base text-left flex items-center gap-1.5 cursor-pointer group" aria-label={`Rename ${exName(s, e.exId)}`}>
                    {exName(s, e.exId)}
                    <Icon name="edit" size={13} className="text-zinc-600 group-hover:text-zinc-300" />
                  </button>
                  {a.goals?.[e.exId] && (
                    <div className="text-xs font-bold text-sky num mt-0.5">Goal: {a.goals[e.exId]}</div>
                  )}
                  <div className="text-[11px] text-mute">
                    {info?.muscle}
                    {last ? ` · last ${fmtDate(last.date)}` : ' · first time 🆕'}
                  </div>
                </div>
                <button className="p-1.5 text-zinc-600 hover:text-red-400 cursor-pointer" onClick={() => upd((w) => ({ ...w, exercises: w.exercises.filter((_, i) => i !== ei) }))} aria-label="Remove exercise">
                  <Icon name="trash" size={16} />
                </button>
              </div>
              <div className="grid grid-cols-[22px_1fr_64px_52px_44px_44px] gap-1.5 items-center text-[10px] uppercase tracking-wider text-mute font-bold px-0.5 mb-1">
                <span>Set</span><span>Last</span><span className="text-center">{u}</span><span className="text-center">Reps</span><span className="text-center">RPE</span><span />
              </div>
              <div className="space-y-1.5">
                {e.sets.map((st, si) => {
                  const prev = last?.sets[si]
                  return (
                    <div key={si} className={`grid grid-cols-[22px_1fr_64px_52px_44px_44px] gap-1.5 items-center rounded-lg transition ${st.done ? 'bg-accent/10' : ''}`}>
                      <span className={`text-center text-sm font-black ${st.done ? 'text-accent' : 'text-zinc-500'}`}>{si + 1}</span>
                      <button
                        className="text-left text-xs text-mute num truncate cursor-pointer hover:text-white"
                        onClick={() => prev && updSet(ei, si, { w: prev.w, r: prev.r })}
                        title="Copy last time"
                      >
                        {prev ? `${roundW(prev.w, u)}×${prev.r}` : '—'}
                      </button>
                      <NumField value={roundW(st.w, u)} onCommit={(v) => updSet(ei, si, { w: fromDisp(v ?? 0, u) })} />
                      <NumField value={st.r || undefined} placeholder="–" dataReps={`${ei}-${si}`} onCommit={(v) => updSet(ei, si, { r: Math.max(0, Math.round(v ?? 0)) })} />
                      <NumField value={st.rpe} placeholder="–" onCommit={(v) => updSet(ei, si, { rpe: v === undefined ? undefined : Math.min(10, v) })} className="!text-xs" />
                      <button
                        onClick={() => toggleDone(ei, si)}
                        aria-label={st.done ? 'Undo set' : 'Complete set'}
                        className={`relative h-10 w-11 rounded-lg grid place-items-center transition active:scale-90 cursor-pointer ${st.done ? 'btn-primary' : 'bg-card2 border border-line text-zinc-500'} ${burst === `${ei}-${si}` ? 'burst animate-pop' : ''}`}
                      >
                        <Icon name="check" size={20} stroke={3} />
                      </button>
                    </div>
                  )
                })}
              </div>
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => upd((w) => ({ ...w, exercises: w.exercises.map((x, i) => (i !== ei ? x : { ...x, sets: [...x.sets, { w: x.sets[x.sets.length - 1]?.w ?? 0, r: 0, done: false }] })) }))}
                  className="flex-1 rounded-lg bg-card2 py-2 text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
                >
                  + Add set
                </button>
                {e.sets.length > 1 && (
                  <button
                    onClick={() => upd((w) => ({ ...w, exercises: w.exercises.map((x, i) => (i !== ei ? x : { ...x, sets: x.sets.slice(0, -1) })) }))}
                    className="rounded-lg bg-card2 px-3 py-2 text-xs font-bold text-zinc-500 hover:text-white cursor-pointer"
                  >
                    − Set
                  </button>
                )}
              </div>
            </Card>
          )
        })}

        <Btn variant="dark" className="w-full" onClick={() => setPicker(true)}>+ Add exercise</Btn>
        {confirmCancel ? (
          <div className="flex gap-2">
            <Btn variant="ghost" className="flex-1" onClick={() => setConfirmCancel(false)}>Keep going</Btn>
            <Btn variant="danger" className="flex-1" onClick={() => { set((x) => ({ ...x, activeWorkout: null })); nav.pop() }}>Discard workout</Btn>
          </div>
        ) : (
          <button className="w-full text-xs text-zinc-600 py-2 hover:text-red-400 cursor-pointer" onClick={() => setConfirmCancel(true)}>Cancel workout</button>
        )}
      </div>

      <ExercisePicker
        open={picker}
        onClose={() => setPicker(false)}
        exclude={a.exercises.map((e) => e.exId)}
        onPick={(id) => set((x) => (x.activeWorkout ? { ...x, activeWorkout: { ...x.activeWorkout, exercises: [...x.activeWorkout.exercises, newExerciseEntry(x, id)] } } : x))}
      />

      {/* Rest timer */}
      {restEnd && (
        <PhonePortal>
          <div className="absolute left-3 right-3 bottom-4 z-[55] rounded-2xl bg-[#18181d] border border-accent/40 shadow-2xl p-3 flex items-center gap-3 animate-slideup">
            <div className="relative h-12 w-12">
              <svg viewBox="0 0 48 48" className="-rotate-90 h-12 w-12">
                <circle cx="24" cy="24" r="21" stroke="#2a2a30" strokeWidth="5" fill="none" />
                <circle cx="24" cy="24" r="21" stroke="#4da3ff" strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray={132} strokeDashoffset={132 * (1 - restLeft / restTotal)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
              </svg>
              <Icon name="timer" size={18} className="absolute inset-0 m-auto text-accent" />
            </div>
            <div className="flex-1">
              <div className="text-[10px] uppercase tracking-wider text-mute font-bold">Rest</div>
              <div className="text-2xl font-black num leading-none">{mmss(restLeft)}</div>
            </div>
            <button className="rounded-lg bg-card2 px-2.5 py-2 text-xs font-bold cursor-pointer" onClick={() => setRestEnd((r) => (r ? Math.max(Date.now() + 1000, r - 15000) : r))}>−15</button>
            <button className="rounded-lg bg-card2 px-2.5 py-2 text-xs font-bold cursor-pointer" onClick={() => { setRestEnd((r) => (r ? r + 15000 : r)); setRestTotal((t) => t + 15) }}>+15</button>
            <button className="rounded-lg btn-primary px-3 py-2 text-xs font-black cursor-pointer" onClick={() => setRestEnd(null)}>Skip</button>
          </div>
        </PhonePortal>
      )}
    </div>
  )
}

function WorkoutSummary({ sm, onDone }: { sm: Summary; onDone: () => void }) {
  const { s } = useStore()
  const u = s.settings.unit
  const w = sm.workout
  const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0)
  const diff = sm.after - sm.before
  return (
    <div className="min-h-full flex flex-col px-5 pt-14 pb-8 relative">
      {sm.prs.length > 0 && <Confetti n={90} />}
      <div className="text-center animate-pop">
        <div className="text-6xl mb-2">{sm.prs.length ? '🏆' : '💪'}</div>
        <div className="text-[11px] uppercase tracking-[.2em] text-mute font-bold">Workout complete</div>
        <div className="text-4xl font-black italic uppercase tracking-tight">{w.name}</div>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-6">
        {[
          ['Volume', fmtVol(workoutVolume(w), u)],
          ['Duration', `${w.durationMin} min`],
          ['Sets', String(sets)],
        ].map(([l, v], i) => (
          <Card key={l} className="!p-3 text-center animate-slideup" >
            <div className="text-lg font-black num" style={{ animationDelay: `${i * 80}ms` }}>{v}</div>
            <div className="text-[10px] uppercase tracking-wider text-mute">{l}</div>
          </Card>
        ))}
      </div>
      <Card className="mt-3 flex items-center justify-between">
        <div>
          <div className="text-[11px] uppercase tracking-wider text-mute font-bold">Locked-In Score</div>
          <div className="text-3xl font-black italic num">
            {sm.before} → <span className="text-accent">{sm.after}</span>
          </div>
        </div>
        <div className={`text-2xl font-black num ${diff >= 0 ? 'text-accent' : 'text-foe'}`}>{diff >= 0 ? '+' : ''}{diff}</div>
      </Card>
      {sm.prs.length > 0 && (
        <div className="mt-4">
          <Label>New PRs 🔥</Label>
          <div className="space-y-2">
            {sm.prs.map((p, i) => (
              <div key={p.exId} className="rounded-2xl p-3 bg-gradient-to-r from-accent/25 to-transparent border border-accent/40 flex items-center gap-3 animate-pop" style={{ animationDelay: `${300 + i * 150}ms`, animationFillMode: 'backwards' }}>
                <span className="text-2xl animate-shake inline-block">🏆</span>
                <div className="flex-1">
                  <div className="font-black">{exName(s, p.exId)}</div>
                  <div className="text-xs text-zinc-300 num">
                    {fmtW(p.w, u)} × {p.r} · e1RM {fmtW(p.e1rm, u)}
                  </div>
                </div>
                <div className="text-accent font-black num text-sm">+{(((p.e1rm - p.prev) / p.prev) * 100).toFixed(1)}%</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="flex-1" />
      <Btn size="lg" className="w-full mt-8 uppercase italic font-black" onClick={onDone}>Back to dashboard</Btn>
    </div>
  )
}

export function WorkoutDetail({ id }: { id: string }) {
  const { s, set, toast } = useStore()
  const nav = useNav()
  const u = s.settings.unit
  const w = s.workouts.find((x) => x.id === id)
  const prs = useMemo(() => (w ? detectPRs(s, w) : []), [s, w])
  const [confirm, setConfirm] = useState(false)
  if (!w) return <div className="p-6"><Btn onClick={nav.pop}>Back</Btn></div>
  const owner = s.people[w.userId]
  return (
    <div className="pb-10">
      <ScreenHeader title={w.name} sub={`${owner.id === s.meId ? '' : owner.name + ' · '}${fmtDate(w.date, { weekday: 'long', month: 'short', day: 'numeric' })}`} onBack={nav.pop} />
      <div className="px-4 pt-4 space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {[
            ['Volume', fmtVol(workoutVolume(w), u)],
            ['Duration', `${w.durationMin} min`],
            ['PRs', String(prs.length)],
          ].map(([l, v]) => (
            <Card key={l} className="!p-3 text-center">
              <div className="text-lg font-black num">{v}</div>
              <div className="text-[10px] uppercase tracking-wider text-mute">{l}</div>
            </Card>
          ))}
        </div>
        {w.exercises.map((e) => {
          const pr = prs.find((p) => p.exId === e.exId)
          return (
            <Card key={e.exId} className="!p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="font-black">{exName(s, e.exId)}</div>
                {pr && <span className="text-[10px] font-black btn-primary rounded-full px-2 py-0.5">PR 🏆</span>}
              </div>
              <div className="space-y-1">
                {e.sets.map((st, i) => (
                  <div key={i} className="flex items-center text-sm num">
                    <span className="w-8 text-mute font-bold">{i + 1}</span>
                    <span className="flex-1 font-semibold">{st.w ? `${fmtW(st.w, u)} × ${st.r}` : `BW × ${st.r}`}</span>
                    {st.rpe && <span className="text-xs text-mute mr-3">RPE {st.rpe}</span>}
                    <span className="text-xs text-zinc-500">e1RM {roundW(e1rm(st.w, st.r), u)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )
        })}
        {w.userId === s.meId &&
          (confirm ? (
            <div className="flex gap-2">
              <Btn variant="ghost" className="flex-1" onClick={() => setConfirm(false)}>Keep</Btn>
              <Btn variant="danger" className="flex-1" onClick={() => { set((x) => ({ ...x, workouts: x.workouts.filter((y) => y.id !== id) })); toast('Workout deleted'); nav.pop() }}>Delete forever</Btn>
            </div>
          ) : (
            <button className="w-full text-xs text-zinc-600 py-2 hover:text-red-400 cursor-pointer" onClick={() => setConfirm(true)}>Delete workout</button>
          ))}
      </div>
    </div>
  )
}
