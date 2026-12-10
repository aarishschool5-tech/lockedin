import { useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { useNav, Card, Btn, Avatar, Ring, CountUp, Label, GlowBorder } from '../components/ui'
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
    <div className="px-5 pt-[max(env(safe-area-inset-top),18px)] pb-8 space-y-5 stagger">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] text-mute font-semibold uppercase tracking-[.16em]">{fmtDate(today, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
          <div className="text-[28px] leading-none font-black italic uppercase mt-0.5">
            Locked<span className="text-gradient">In</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => nav.push({ kind: 'settings' })} className="h-11 w-11 rounded-full bg-white/[.05] border border-white/10 grid place-items-center text-zinc-300 hover:text-white hover:bg-white/10 transition cursor-pointer" aria-label="Settings">
            <Icon name="gear" size={19} />
          </button>
          <button onClick={() => nav.push({ kind: 'profile' })} className="cursor-pointer" aria-label="Profile">
            <Avatar p={me} size={44} />
          </button>
        </div>
      </div>

      {/* score */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => nav.push({ kind: 'scoreInfo' })}
        onKeyDown={(e) => e.key === 'Enter' && nav.push({ kind: 'scoreInfo' })}
        className="relative rounded-[28px] surface-hero p-5 overflow-hidden cursor-pointer active:scale-[.985] transition duration-150"
      >
        <GlowBorder spread={55} width={1.5} speed={10} />
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-[.16em] text-sky/80">Locked-In Score</span>
          <span className="text-sky/70 flex items-center gap-1 text-xs">How it works <Icon name="right" size={12} /></span>
        </div>
        <div className="flex items-end gap-3 mt-2">
          <div className="text-[92px] leading-[.8] font-black italic num text-gradient pr-1">
            <CountUp value={sc.total} />
          </div>
          <div className="pb-2 space-y-1.5">
            <div className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold num ${delta >= 0 ? 'bg-accent/20 text-sky' : 'bg-white/10 text-zinc-300'}`}>
              <Icon name={delta >= 0 ? 'chart' : 'minimize'} size={12} stroke={2.6} />
              {delta >= 0 ? '+' : ''}
              {delta} this week
            </div>
          </div>
          {rank > 0 && (
            <div className="ml-auto text-right pb-2">
              <div className="text-4xl font-black italic num leading-none">#{rank}</div>
              <div className="text-[11px] text-sky/70 uppercase tracking-wider mt-1">{g.name}</div>
            </div>
          )}
        </div>
        <div className="mt-5 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-[#3b8ef0] via-[#6db6ff] to-[#b9e1ff] transition-all duration-1000" style={{ width: `${sc.total}%` }} />
        </div>
        <div className="flex justify-between text-[11px] text-sky/60 mt-1.5 num"><span>0</span><span>100</span></div>
      </div>

      <BattlesWidget />

      {/* streak + calories */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="flex flex-col">
          <Label>Streak</Label>
          <div className="flex-1 flex items-center gap-3">
            <span className="h-12 w-12 rounded-2xl grid place-items-center bg-gradient-to-b from-orange-500/25 to-red-600/10 border border-orange-400/30">
              <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden className="animate-flame drop-shadow-[0_0_8px_rgba(251,146,60,.55)]">
                <defs>
                  <linearGradient id="fireGrad" x1="0" y1="1" x2="0" y2="0">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="55%" stopColor="#f97316" />
                    <stop offset="100%" stopColor="#fbbf24" />
                  </linearGradient>
                </defs>
                <path fill="url(#fireGrad)" d="M12 2c.6 3.2 3 5 4.6 7.1C18 11 19 12.8 19 15a7 7 0 1 1-14 0c0-2 .8-3.6 2-4.9.2 1.6 1 2.9 2.4 3.4C8.7 9.4 10.4 5.4 12 2z" />
                <path fill="#fde68a" d="M12 22a3.2 3.2 0 0 1-3.2-3.2c0-1.6 1.1-2.6 2-3.6.2.9.7 1.5 1.4 1.8.1-1.4.6-2.7 1.6-3.7.4 1.6 1.4 2.4 1.4 4.1A3.2 3.2 0 0 1 12 22z" />
              </svg>
            </span>
            <div>
              <div className="text-4xl font-black italic num leading-none">{st}</div>
              <div className="text-xs text-mute">days</div>
            </div>
          </div>
        </Card>
        <Card onClick={() => nav.setTab('fuel')}>
          <Label>Calories</Label>
          <div className="flex items-center gap-3">
            <Ring value={eaten} max={tgt.kcal} size={64} stroke={5} ticks={false}>
              <span className="text-[11px] font-bold num">{Math.round((eaten / tgt.kcal) * 100)}%</span>
            </Ring>
            <div className="min-w-0">
              <div className="text-4xl font-black italic num leading-none">{Math.abs(Math.round(tgt.kcal - eaten))}</div>
              <div className="text-xs text-mute">{eaten > tgt.kcal ? 'kcal over' : 'kcal left'}</div>
            </div>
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
            <div className="h-12 w-12 rounded-2xl btn-primary grid place-items-center"><Icon name="check" size={26} stroke={3} /></div>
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
            {!s.activeWorkout && <button onClick={() => nav.setTab('train')} className="w-full mt-3 text-xs font-bold text-accent cursor-pointer">Pick a workout from your split ›</button>}
          </div>
        ) : (
          <div>
            <div className="text-3xl font-black italic uppercase tracking-tight">{plan.label} day</div>
            <div className="text-sm text-mute mt-1 mb-4">{plan.exIds.map((id) => exName(s, id)).join(' · ')}</div>
            <Btn size="lg" className="w-full uppercase italic font-black text-lg sheen" onClick={start}>
              <span className="relative inline-flex items-center gap-2"><Icon name="bolt" size={18} stroke={2.4} />{s.activeWorkout ? 'Resume workout' : 'Start workout'}</span>
            </Btn>
            {!s.activeWorkout && <button onClick={() => nav.setTab('train')} className="w-full mt-3 text-xs font-bold text-accent cursor-pointer">Doing a different workout today? ›</button>}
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
    <Card className="!p-0 overflow-hidden relative">
      <GlowBorder spread={40} width={1.2} speed={14} />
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
                        <div className={`text-3xl font-black italic num leading-none ${up ? 'text-gradient' : ''}`}>{st.fmt(st.mine)}</div>
                      </div>
                    </div>
                    <div className="px-2"><span className="grid place-items-center h-9 w-9 rounded-full bg-white/[.05] border border-white/10 text-xs font-black italic text-zinc-300">VS</span></div>
                    <div className="flex items-center gap-2.5 justify-end">
                      <div className="text-right">
                        <div className="text-xs text-mute">{opp.name}</div>
                        <div className={`text-3xl font-black italic num leading-none ${!up ? 'text-white' : 'text-zinc-400'}`}>{st.fmt(st.theirs)}</div>
                      </div>
                      <Avatar p={opp} size={44} />
                    </div>
                  </div>
                  <div className="mt-4 h-1.5 rounded-full bg-white/10 overflow-hidden flex">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#3b8ef0] to-[#8ccaff] transition-all duration-700" style={{ width: `${Math.max(6, Math.min(94, (st.mine + st.theirs > 0 && st.mine >= 0 && st.theirs >= 0 ? st.mine / (st.mine + st.theirs) : up ? 0.6 : 0.4) * 100))}%` }} />
                  </div>
                  <div className={`mt-2.5 text-sm font-semibold ${up ? 'text-sky' : 'text-zinc-300'}`}>{st.text.split(',')[0]}</div>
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
