import { useStore } from '../lib/store'
import { useNav, Card, ScreenHeader, Label, Bar, Avatar } from '../components/ui'
import { computeScore, weeklyScores, exName } from '../lib/score'
import { fmtVol, fmtDate } from '../lib/util'
import { ResponsiveContainer, BarChart, Bar as RBar, XAxis, Tooltip, Cell } from 'recharts'
import { chartTooltip } from '../components/ui'

export default function ScoreInfo({ userId }: { userId?: string }) {
  const { s } = useStore()
  const nav = useNav()
  const id = userId ?? s.meId
  const p = s.people[id]
  const sc = computeScore(s, id)
  const d = sc.detail
  const u = s.settings.unit
  const weekly = weeklyScores(s, id, 8).map((w) => ({ ...w, label: fmtDate(w.date) }))
  const pillars = [
    {
      name: 'Consistency', v: sc.consistency, max: 40, emoji: '📅',
      how: 'Workouts completed ÷ workouts scheduled over the last 7 days (75%), plus your current streak up to 21 days (25%). Rest days never hurt you.',
      now: `${d.done}/${d.scheduled} scheduled sessions · 🔥 ${d.streak}-day streak`,
    },
    {
      name: 'Progress', v: sc.progress, max: 30, emoji: '📈',
      how: 'Average % change in estimated 1-rep max (Epley: weight × (1 + reps/30)) on bench, squat, deadlift and OHP: best of the last 2 weeks vs. 4–6 weeks ago. Holding steady = 35%; +8% or more = full marks. Percentages make it fair for every size.',
      now: d.liftPct.length ? d.liftPct.map((l) => `${exName(s, l.exId)} ${l.pct >= 0 ? '+' : ''}${(l.pct * 100).toFixed(1)}%`).join(' · ') : 'Not enough lift history yet',
    },
    {
      name: 'Nutrition', v: sc.nutrition, max: 15, emoji: '🥩',
      how: 'Days in the last week where logged calories landed within ±10% of your target.',
      now: `${d.calDays}/${d.calOf} days on target`,
    },
    {
      name: 'Volume', v: sc.volume, max: 15, emoji: '🏋️',
      how: 'This week’s total volume (sets × reps × weight) vs. your own 4-week average. You compete only with yourself here. 115% of your average = full marks.',
      now: `${fmtVol(d.vol, u)} vs ${fmtVol(d.avgVol, u)} avg`,
    },
  ]
  return (
    <div className="pb-10">
      <ScreenHeader title="Locked-In Score" sub={id === s.meId ? 'How your score works' : `${p.name}'s breakdown`} onBack={nav.pop} />
      <div className="px-4 pt-4 space-y-4">
        <Card className="flex items-center gap-4">
          <Avatar p={p} size={56} ring />
          <div className="flex-1">
            <div className="text-[11px] text-mute uppercase font-bold tracking-wider">Current score</div>
            <div className="text-6xl font-black italic num text-accent leading-none">{sc.total}</div>
          </div>
          <div className="text-xs text-mute text-right">0–100<br />rolling 7 days<br />updated live</div>
        </Card>
        <Card>
          <Label>Last 8 weeks</Label>
          <div className="h-32 -mx-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekly}>
                <XAxis dataKey="label" tick={{ fill: '#71717a', fontSize: 9 }} tickLine={false} axisLine={false} />
                <Tooltip {...chartTooltip} cursor={{ fill: '#ffffff08' }} />
                <RBar dataKey="score" radius={[5, 5, 0, 0]}>
                  {weekly.map((w, i) => <Cell key={w.date} fill={i === weekly.length - 1 ? '#c6ff3d' : '#3f3f46'} />)}
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        {pillars.map((pl) => (
          <Card key={pl.name}>
            <div className="flex items-center justify-between mb-2">
              <div className="font-black text-lg">{pl.emoji} {pl.name} <span className="text-mute text-xs font-bold">{Math.round((pl.max / 100) * 100)}%</span></div>
              <div className="font-black num"><span className="text-accent text-xl">{pl.v.toFixed(1)}</span><span className="text-mute">/{pl.max}</span></div>
            </div>
            <Bar value={pl.v} max={pl.max} />
            <div className="text-xs text-zinc-300 mt-2 font-semibold">{pl.now}</div>
            <div className="text-xs text-mute mt-1 leading-relaxed">{pl.how}</div>
          </Card>
        ))}
        <Card className="text-xs text-mute leading-relaxed">
          <div className="font-black text-white text-sm mb-1">⚖️ Fair for every body</div>
          The score never compares raw weight lifted. Progress uses percentages, volume compares you to yourself, and "Strongest" leaderboards and Lift-Off battles use ratios to body weight or the DOTS formula, which adjusts squat + bench + deadlift for body weight and sex.
        </Card>
      </div>
    </div>
  )
}
