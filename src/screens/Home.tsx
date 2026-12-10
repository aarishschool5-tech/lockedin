import { useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { useNav, Card, Btn, Avatar, Ring, CountUp, Label } from '../components/ui'
import { Icon } from '../components/Icon'
import { computeScore, scoreChange, streak, kcalOn, targetsFor, battleActive, didWorkout, exName, daysLeft } from '../lib/score'
import { battleStatus, startWorkout } from '../lib/actions'
import { todayStr, dayIdx, fmtDate } from '../lib/util'

export default function Home() {
  const { s, set } = useStore()
  const nav = useNav()
  const me = s.people[s.meId]
  const today = todayStr()
  const sc = computeScore(s, s.meId)
  const delta = scoreChange(s, s.meId)
  const st = streak(s, s.meId)
  const eaten = kcalOn(s, s.meId, today)
  const tgt = targetsFor(s, s.meId)
  const plan = s.schedules[s.meId].days[dayIdx(today)]
  const noSplit = s.schedules[s.meId].template === 'None'
  const trainedToday = didWorkout(s, s.meId, today)

  const g = s.groups[0]
  const rank = g ? [...g.memberIds].sort((a, b) => computeScore(s, b).total - computeScore(s, a).total).indexOf(s.meId) + 1 : 0

  const start = () => {
    if (!s.activeWorkout) set((x) => startWorkout(x))
    nav.push({ kind: 'workout' })
  }

  return (
    <div className="px-5 pt-[max(env(safe-area-inset-top),18px)] pb-6 space-y-6">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] text-mute font-semibold uppercase tracking-[.16em]">{fmtDate(today, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
          <div className="text-2xl font-black italic tracking-tighter">
            LOCKED<span className="text-accent">IN</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => nav.push({ kind: 'settings' })} className="h-10 w-10 rounded-full bg-card border border-line grid place-items-center text-zinc-300 hover:text-white cursor-pointer" aria-label="Settings">
            <Icon name="gear" size={19} />
          </button>
          <button onClick={() => nav.push({ kind: 'profile' })} className="cursor-pointer" aria-label="Profile">
            <Avatar p={me} size={40} />
          </button>
        </div>
      </div>

      {/* score */}
      <Card className="!p-5" onClick={() => nav.push({ kind: 'scoreInfo' })}>
        <div className="flex items-center justify-between">
          <Label>Locked-In Score</Label>
          <span className="text-mute flex items-center gap-1 text-[11px] -mt-2">How it works <Icon name="right" size={12} /></span>
        </div>
        <div className="flex items-end gap-3">
          <div className="text-[76px] leading-[.85] font-black italic tracking-tighter num">
            <CountUp value={sc.total} />
          </div>
          <div className="pb-1.5">
            <div className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold num ${delta >= 0 ? 'bg-accent/15 text-accent' : 'bg-white/5 text-foe'}`}>
              {delta >= 0 ? '+' : ''}
              {delta} this week
            </div>
          </div>
          {rank > 0 && (
            <div className="ml-auto text-right pb-1.5">
              <div className="text-2xl font-black italic num">#{rank}</div>
              <div className="text-[10px] text-mute uppercase tracking-wider">{g.name}</div>
            </div>
          )}
        </div>
      </Card>

      <BattlesWidget />

      {/* streak + calories */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="flex flex-col">
          <Label>Streak</Label>
          <div className="flex-1 flex items-center gap-2">
            <span className="text-3xl">🔥</span>
            <div>
              <div className="text-4xl font-black italic num leading-none">{st}</div>
              <div className="text-xs text-mute">days</div>
            </div>
          </div>
        </Card>
        <Card onClick={() => nav.setTab('fuel')} className="flex items-center gap-3">
          <Ring value={eaten} max={tgt.kcal} size={70} stroke={7}>
            <span className="text-[11px] font-bold num">{Math.round((eaten / tgt.kcal) * 100)}%</span>
          </Ring>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[.14em] text-mute">Calories</div>
            <div className="text-xl font-black num leading-tight">{Math.max(0, Math.round(tgt.kcal - eaten))}</div>
            <div className="text-[11px] text-mute">left today</div>
          </div>
        </Card>
      </div>

      {/* today */}
      <Card className="!p-5">
        <Label>Today</Label>
        {noSplit ? (
          <div>
            <div className="text-2xl font-black italic uppercase">No split yet</div>
            <div className="text-sm text-mute mb-4">Set up your training split to get a daily plan.</div>
            <Btn size="lg" className="w-full" onClick={() => nav.push({ kind: 'splitEditor' })}>Set up your split</Btn>
          </div>
        ) : trainedToday && !s.activeWorkout ? (
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-accent text-black grid place-items-center"><Icon name="check" size={26} stroke={3} /></div>
            <div>
              <div className="text-xl font-black italic uppercase">Done for today</div>
              <div className="text-xs text-mute">Your score includes today's session.</div>
            </div>
          </div>
        ) : plan.label === 'Rest' ? (
          <div>
            <div className="text-2xl font-black italic uppercase">Rest day</div>
            <div className="text-sm text-mute mb-4">Recovery counts toward your streak.</div>
            <Btn variant="dark" className="w-full" onClick={start}>{s.activeWorkout ? 'Resume workout' : 'Train anyway'}</Btn>
          </div>
        ) : (
          <div>
            <div className="text-3xl font-black italic uppercase tracking-tight">{plan.label} day</div>
            <div className="text-sm text-mute mt-1 mb-4">{plan.exIds.map((id) => exName(s, id)).join(' · ')}</div>
            <Btn size="lg" className="w-full uppercase italic font-black" onClick={start}>
              {s.activeWorkout ? 'Resume workout' : 'Start workout'}
            </Btn>
          </div>
        )}
      </Card>
    </div>
  )
}

function BattlesWidget() {
  const { s } = useStore()
  const nav = useNav()
  const me = s.people[s.meId]
  const active = s.battles.filter((b) => battleActive(b) && (b.a === s.meId || b.b === s.meId))
  const [idx, setIdx] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const onScroll = () => {
    const el = ref.current
    if (el) setIdx(Math.round(el.scrollLeft / el.clientWidth))
  }

  return (
    <Card className="!p-0 overflow-hidden">
      <div className="flex items-center justify-between px-5 pt-5">
        <Label>Your battles</Label>
        <button className="text-xs text-accent font-bold -mt-2 cursor-pointer" onClick={() => nav.push({ kind: 'newBattle' })}>+ New</button>
      </div>
      {active.length === 0 ? (
        <div className="px-5 pb-5 text-center">
          <div className="text-sm text-mute mb-3">No battles right now.</div>
          <Btn className="w-full" onClick={() => nav.push({ kind: 'newBattle' })}>Challenge a friend</Btn>
        </div>
      ) : (
        <>
          <div ref={ref} onScroll={onScroll} className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar">
            {active.map((b) => {
              const st = battleStatus(s, b)
              const opp = s.people[st.opp]
              const up = st.diff >= 0
              return (
                <button key={b.id} onClick={() => nav.push({ kind: 'battle', id: b.id })} className="snap-center shrink-0 w-full px-5 pb-4 pt-1 text-left cursor-pointer">
                  <div className="text-[11px] text-mute font-semibold mb-3">
                    {st.meta.name}
                    {b.type === 'liftoff' ? ` · ${exName(s, b.liftId ?? 'bench')}` : ''} · {daysLeft(b)} days left
                  </div>
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center">
                    <div className="flex items-center gap-2.5">
                      <Avatar p={me} size={44} />
                      <div>
                        <div className="text-xs text-mute">You</div>
                        <div className={`text-2xl font-black italic num ${up ? 'text-accent' : ''}`}>{st.fmt(st.mine)}</div>
                      </div>
                    </div>
                    <div className="text-sm font-black italic text-zinc-600 px-2">VS</div>
                    <div className="flex items-center gap-2.5 justify-end">
                      <div className="text-right">
                        <div className="text-xs text-mute">{opp.name}</div>
                        <div className={`text-2xl font-black italic num ${!up ? 'text-white' : 'text-zinc-400'}`}>{st.fmt(st.theirs)}</div>
                      </div>
                      <Avatar p={opp} size={44} />
                    </div>
                  </div>
                  <div className="mt-3 text-sm font-semibold">{st.text.split(',')[0]}</div>
                </button>
              )
            })}
          </div>
          {active.length > 1 && (
            <div className="flex justify-center gap-1.5 pb-4">
              {active.map((b, i) => (
                <span key={b.id} className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-5 bg-accent' : 'w-1.5 bg-zinc-700'}`} />
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  )
}
