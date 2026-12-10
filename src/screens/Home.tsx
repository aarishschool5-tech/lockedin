import { useStore } from '../lib/store'
import { useNav, Card, Btn, Avatar, Ring, CountUp, Label } from '../components/ui'
import { Icon } from '../components/Icon'
import { computeScore, scoreChange, streak, kcalOn, targetsFor, battleActive, weeklyScores, didWorkout, exName } from '../lib/score'
import { battleStatus, startWorkout } from '../lib/actions'
import { todayStr, dayIdx, fmtDate } from '../lib/util'
import { ResponsiveContainer, AreaChart, Area } from 'recharts'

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
  const trainedToday = didWorkout(s, s.meId, today)
  const active = s.battles.filter((b) => battleActive(b) && (b.a === s.meId || b.b === s.meId))
  const weekly = weeklyScores(s, s.meId, 8)

  // squad rank
  const g = s.groups[0]
  const ranked = g ? [...g.memberIds].sort((a, b) => computeScore(s, b).total - computeScore(s, a).total) : []
  const rank = ranked.indexOf(s.meId) + 1

  const start = () => {
    if (!s.activeWorkout) set((x) => startWorkout(x))
    nav.push({ kind: 'workout' })
  }

  return (
    <div className="px-4 pt-[max(env(safe-area-inset-top),16px)] space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[11px] text-mute font-bold uppercase tracking-[.18em]">{fmtDate(today, { weekday: 'long', month: 'short', day: 'numeric' })}</div>
          <div className="text-2xl font-black italic tracking-tighter">
            LOCKED<span className="text-accent">IN</span>
          </div>
        </div>
        <button onClick={() => nav.push({ kind: 'profile' })} className="cursor-pointer" aria-label="Profile">
          <Avatar p={me} size={42} ring />
        </button>
      </div>

      {/* Score hero */}
      <Card className="relative overflow-hidden !p-0 animate-glow" onClick={() => nav.push({ kind: 'scoreInfo' })}>
        <div className="absolute inset-0 opacity-40 pointer-events-none">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={weekly} margin={{ top: 60, bottom: 0, left: 0, right: 0 }}>
              <defs>
                <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c6ff3d" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#c6ff3d" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="score" stroke="#c6ff3d" strokeWidth={2} fill="url(#sg)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="relative p-5">
          <div className="flex items-center justify-between">
            <Label>Locked-In Score</Label>
            <span className="text-mute flex items-center gap-1 text-[11px] -mt-2">How it works <Icon name="info" size={14} /></span>
          </div>
          <div className="flex items-end gap-3">
            <div className="text-[84px] leading-[.85] font-black italic tracking-tighter num text-accent drop-shadow-[0_0_30px_rgba(198,255,61,.35)]">
              <CountUp value={sc.total} />
            </div>
            <div className="pb-2">
              <div className={`inline-flex items-center rounded-full px-2 py-0.5 text-sm font-black num ${delta >= 0 ? 'bg-accent/15 text-accent' : 'bg-foe/15 text-foe'}`}>
                {delta >= 0 ? '▲ +' : '▼ '}
                {delta}
              </div>
              <div className="text-xs text-mute mt-1">vs last week</div>
            </div>
            {rank > 0 && (
              <div className="ml-auto text-right pb-2">
                <div className="text-3xl font-black italic num">#{rank}</div>
                <div className="text-[10px] text-mute uppercase tracking-wider">in {g.name}</div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-4 gap-2 mt-4">
            {[
              ['Consist.', sc.consistency, 40],
              ['Progress', sc.progress, 30],
              ['Nutrition', sc.nutrition, 15],
              ['Volume', sc.volume, 15],
            ].map(([l, v, m]) => (
              <div key={l as string}>
                <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div className="h-full bg-accent rounded-full" style={{ width: `${((v as number) / (m as number)) * 100}%` }} />
                </div>
                <div className="text-[10px] text-mute mt-1 font-semibold">
                  {l} <span className="text-white num">{Math.round(v as number)}</span>/{m}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Streak + calories */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="flex flex-col justify-between">
          <Label>Streak</Label>
          <div className="flex items-center gap-2">
            <span className="text-4xl animate-flame inline-block">🔥</span>
            <div>
              <div className="text-4xl font-black italic num leading-none">{st}</div>
              <div className="text-xs text-mute">days</div>
            </div>
          </div>
          <div className="text-[11px] text-mute mt-2">{st >= 7 ? "Don't break the chain." : 'Build it back up.'}</div>
        </Card>
        <Card onClick={() => nav.setTab('fuel')} className="flex flex-col items-center">
          <div className="self-start"><Label>Calories</Label></div>
          <Ring value={eaten} max={tgt.kcal} size={104} stroke={10}>
            <div>
              <div className="text-xl font-black num leading-none">{Math.round(eaten)}</div>
              <div className="text-[10px] text-mute">/ {tgt.kcal}</div>
            </div>
          </Ring>
          <div className="text-[11px] text-mute mt-1">{Math.max(0, tgt.kcal - eaten)} left</div>
        </Card>
      </div>

      {/* Today */}
      <Card>
        <div className="flex items-center justify-between">
          <Label>Today's workout</Label>
          <button className="text-[11px] text-mute -mt-2 cursor-pointer hover:text-white" onClick={() => nav.setTab('train', 'schedule')}>Edit split ›</button>
        </div>
        {trainedToday && !s.activeWorkout ? (
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-accent text-black grid place-items-center"><Icon name="check" size={28} stroke={3} /></div>
            <div className="flex-1">
              <div className="text-xl font-black italic uppercase">Done. Locked in.</div>
              <div className="text-xs text-mute">Score updated with today's session.</div>
            </div>
          </div>
        ) : plan.label === 'Rest' ? (
          <div>
            <div className="text-2xl font-black italic uppercase">Rest day 😴</div>
            <div className="text-xs text-mute mb-3">Recovery counts toward your streak.</div>
            <Btn variant="dark" className="w-full" onClick={start}>{s.activeWorkout ? 'Resume workout' : 'Train anyway'}</Btn>
          </div>
        ) : (
          <div>
            <div className="text-3xl font-black italic uppercase tracking-tight">{plan.label} Day</div>
            <div className="flex flex-wrap gap-1.5 mt-2 mb-4">
              {plan.exIds.map((id) => (
                <span key={id} className="text-[11px] rounded-full bg-card2 border border-line px-2.5 py-1 text-zinc-300">{exName(s, id)}</span>
              ))}
            </div>
            <Btn size="lg" className="w-full text-lg uppercase italic font-black" onClick={start}>
              {s.activeWorkout ? 'Resume workout' : 'Start workout ⚡'}
            </Btn>
          </div>
        )}
      </Card>

      {/* Battles */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <Label>Active battles</Label>
          <button className="text-[11px] text-accent font-bold -mt-2 cursor-pointer" onClick={() => nav.push({ kind: 'newBattle' })}>+ Challenge</button>
        </div>
        <div className="space-y-2">
          {active.length === 0 && <Card className="text-sm text-mute text-center">No active battles. Call someone out.</Card>}
          {active.map((b) => {
            const st = battleStatus(s, b)
            const opp = s.people[st.opp]
            const up = st.diff >= 0
            return (
              <Card key={b.id} onClick={() => nav.push({ kind: 'battle', id: b.id })} className="!p-3 flex items-center gap-3">
                <div className="relative">
                  <Avatar p={opp} size={44} />
                  <span className="absolute -bottom-1 -right-1 text-sm">{st.meta.emoji}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] text-mute font-bold uppercase tracking-wider">{st.meta.name} · vs {opp.name}</div>
                  <div className={`text-sm font-bold ${up ? 'text-accent' : 'text-foe'}`}>{st.text}</div>
                </div>
                <Icon name="right" className="text-zinc-600" />
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}
