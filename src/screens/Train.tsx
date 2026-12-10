import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { useNav, Card, Btn, Segmented, ScreenHeader, Label, Input, Toggle, Chips } from '../components/ui'
import { Icon } from '../components/Icon'
import ExercisePicker from '../components/ExercisePicker'
import { TEMPLATES } from '../lib/data'
import { exName, userWorkouts, workoutVolume, detectPRs, didWorkout } from '../lib/score'
import { startWorkout } from '../lib/actions'
import { DAY_NAMES, todayStr, dayIdx, addDays, fmtVol, relDay, fmtDate } from '../lib/util'
import type { DayPlan } from '../lib/types'

export default function Train() {
  const nav = useNav()
  const [view, setView] = useState<'schedule' | 'history'>(nav.sub === 'history' ? 'history' : 'schedule')
  const { s, set } = useStore()
  const plan = s.schedules[s.meId].days[dayIdx(todayStr())]
  const go = (label?: string, ids?: string[]) => {
    if (!s.activeWorkout) set((x) => startWorkout(x, label, ids))
    nav.push({ kind: 'workout' })
  }
  return (
    <div>
      <ScreenHeader title="Train" sub={`${s.schedules[s.meId].template} split`} />
      <div className="px-4 pt-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Btn size="lg" className="uppercase italic font-black" onClick={() => go()}>
            {s.activeWorkout ? 'Resume' : plan.label === 'Rest' ? 'Start session' : `Start ${plan.label}`}
          </Btn>
          <Btn size="lg" variant="dark" className="uppercase italic font-black" onClick={() => go('Free Session', [])}>Empty workout</Btn>
        </div>
        <Segmented options={[{ v: 'schedule', label: 'Schedule' }, { v: 'history', label: 'History' }]} value={view} onChange={setView} />
        {view === 'schedule' ? <ScheduleView /> : <HistoryView />}
      </div>
    </div>
  )
}

function ScheduleView() {
  const { s, set, toast } = useStore()
  const sch = s.schedules[s.meId]
  const today = todayStr()
  const ti = dayIdx(today)
  const [open, setOpen] = useState<number | null>(ti)
  const [picker, setPicker] = useState<number | null>(null)
  const [pendingTpl, setPendingTpl] = useState<string | null>(null)
  // monday of this week
  const monday = addDays(today, -ti)

  const updDay = (i: number, patch: Partial<DayPlan>) =>
    set((x) => ({
      ...x,
      schedules: { ...x.schedules, [x.meId]: { template: 'Custom', days: x.schedules[x.meId].days.map((d, j) => (j === i ? { ...d, ...patch } : d)) } },
    }))

  const applyTpl = (t: string) => {
    set((x) => ({ ...x, schedules: { ...x.schedules, [x.meId]: { template: t, days: TEMPLATES[t].map((d) => ({ ...d, exIds: [...d.exIds] })) } } }))
    setPendingTpl(null)
    toast(`${t} split applied`)
  }

  const trainingDays = sch.days.filter((d) => d.label !== 'Rest').length

  return (
    <div className="space-y-3">
      <div>
        <Label>Template</Label>
        <Chips
          options={[...Object.keys(TEMPLATES), 'Custom'].map((t) => ({ v: t, label: t }))}
          value={pendingTpl ?? sch.template}
          onChange={(t) => (t === 'Custom' ? toast('Edit any day to customize') : t !== sch.template && setPendingTpl(t))}
        />
        {pendingTpl && (
          <Card className="mt-2 !p-3 flex items-center gap-2 border-accent/40">
            <div className="flex-1 text-xs">Replace your current split with <b>{pendingTpl}</b>?</div>
            <Btn size="sm" variant="ghost" onClick={() => setPendingTpl(null)}>No</Btn>
            <Btn size="sm" onClick={() => applyTpl(pendingTpl)}>Apply</Btn>
          </Card>
        )}
      </div>

      <div className="flex gap-1">
        {sch.days.map((d, i) => {
          const date = addDays(monday, i)
          const did = didWorkout(s, s.meId, date)
          const past = date < today
          const rest = d.label === 'Rest'
          return (
            <button key={i} onClick={() => setOpen(i)} className={`flex-1 rounded-xl py-2 text-center border transition cursor-pointer ${open === i ? 'border-accent' : 'border-line'} ${i === ti ? 'bg-accent/10' : 'bg-card'}`}>
              <div className="text-[10px] text-mute font-bold">{DAY_NAMES[i]}</div>
              <div className={`text-[11px] font-black truncate px-0.5 ${rest ? 'text-zinc-600' : ''}`}>{rest ? 'Rest' : d.label.slice(0, 5)}</div>
              <div className="h-4 grid place-items-center text-xs">
                {did ? <span className="text-accent">●</span> : past && !rest ? <span className="text-foe">✕</span> : <span className="text-zinc-700">·</span>}
              </div>
            </button>
          )
        })}
      </div>
      <div className="text-[11px] text-mute -mt-1">{trainingDays} training days / week · ● done · ✕ missed</div>

      {open !== null && (
        <Card className="animate-fadein">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[11px] text-mute font-bold uppercase tracking-wider">{DAY_NAMES[open]}{open === ti ? ' · Today' : ''}</div>
            <div className="flex items-center gap-2 text-xs text-mute">
              Rest day
              <Toggle on={sch.days[open].label === 'Rest'} onChange={(v) => updDay(open, v ? { label: 'Rest', exIds: [] } : { label: 'Workout' })} />
            </div>
          </div>
          {sch.days[open].label !== 'Rest' && (
            <>
              <Input value={sch.days[open].label} onChange={(e) => updDay(open, { label: e.target.value || 'Workout' })} className="!text-lg !font-black mb-3" />
              <div className="space-y-1.5">
                {sch.days[open].exIds.map((id, k) => (
                  <div key={id} className="flex items-center gap-2 rounded-xl bg-card2 px-3 py-2.5">
                    <span className="text-xs text-mute w-4 font-bold">{k + 1}</span>
                    <span className="flex-1 text-sm font-semibold">{exName(s, id)}</span>
                    <button className="text-zinc-600 hover:text-red-400 cursor-pointer" onClick={() => updDay(open, { exIds: sch.days[open].exIds.filter((x) => x !== id) })} aria-label="Remove">
                      <Icon name="x" size={16} />
                    </button>
                  </div>
                ))}
              </div>
              <Btn variant="ghost" className="w-full mt-2" onClick={() => setPicker(open)}>+ Add exercise</Btn>
            </>
          )}
          {sch.days[open].label === 'Rest' && <div className="text-sm text-mute">Recovery day. Rest days don't break your streak.</div>}
        </Card>
      )}

      <ExercisePicker
        open={picker !== null}
        onClose={() => setPicker(null)}
        exclude={picker !== null ? sch.days[picker].exIds : []}
        onPick={(id) => picker !== null && updDay(picker, { exIds: [...sch.days[picker].exIds, id] })}
      />
    </div>
  )
}

function HistoryView() {
  const { s } = useStore()
  const nav = useNav()
  const u = s.settings.unit
  const list = useMemo(() => {
    const ws = [...userWorkouts(s, s.meId)].reverse()
    return ws.map((w) => ({ w, prs: detectPRs(s, w).length, vol: workoutVolume(w) }))
  }, [s])
  const months = new Map<string, typeof list>()
  for (const it of list) {
    const k = fmtDate(it.w.date, { month: 'long', year: 'numeric' })
    if (!months.has(k)) months.set(k, [])
    months.get(k)!.push(it)
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        <Card className="!p-3 text-center"><div className="text-xl font-black num">{list.length}</div><div className="text-[10px] text-mute uppercase">Workouts</div></Card>
        <Card className="!p-3 text-center"><div className="text-xl font-black num">{list.reduce((n, x) => n + x.prs, 0)}</div><div className="text-[10px] text-mute uppercase">PRs</div></Card>
        <Card className="!p-3 text-center"><div className="text-xl font-black num">{fmtVol(list.reduce((n, x) => n + x.vol, 0), u).split(' ')[0]}</div><div className="text-[10px] text-mute uppercase">{u} moved</div></Card>
      </div>
      {[...months.entries()].map(([m, items]) => (
        <div key={m}>
          <Label>{m}</Label>
          <div className="space-y-2">
            {items.map(({ w, prs, vol }) => (
              <Card key={w.id} onClick={() => nav.push({ kind: 'workoutDetail', id: w.id })} className="!p-3 flex items-center gap-3">
                <div className="w-11 text-center">
                  <div className="text-[10px] text-mute font-bold uppercase">{fmtDate(w.date, { weekday: 'short' })}</div>
                  <div className="text-xl font-black num leading-none">{fmtDate(w.date, { day: 'numeric' })}</div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-black flex items-center gap-2">
                    {w.name}
                    {prs > 0 && <span className="text-[10px] bg-accent text-black rounded-full px-1.5 py-0.5">{prs} PR</span>}
                  </div>
                  <div className="text-xs text-mute truncate">
                    {relDay(w.date)} · {w.durationMin} min · {fmtVol(vol, u)} · {w.exercises.length} exercises
                  </div>
                </div>
                <Icon name="right" className="text-zinc-600" />
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
