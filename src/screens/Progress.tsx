import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { Card, Btn, Segmented, ScreenHeader, Label, Chips, Empty, chartTooltip, Toggle } from '../components/ui'
import { Icon } from '../components/Icon'
import NumField from '../components/NumField'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, CartesianGrid, ComposedChart, Scatter, Legend } from 'recharts'
import { exerciseHistory, prBoard, exName, weightSeries, weightOn, dotsScore, allExercises } from '../lib/score'
import { MAIN_LIFTS } from '../lib/data'
import { roundW, fromDisp, toDisp, fmtW, fmtDate, todayStr, addDays, cmToIn, relDay } from '../lib/util'

type View = 'lifts' | 'prs' | 'weight' | 'body'

export default function Progress() {
  const [v, setV] = useState<View>('lifts')
  return (
    <div>
      <ScreenHeader title="Progress" sub="Numbers don't lie" />
      <div className="px-4 pt-4 space-y-4">
        <Segmented options={[{ v: 'lifts', label: 'Lifts' }, { v: 'prs', label: 'PR Board' }, { v: 'weight', label: 'Weight' }, { v: 'body', label: 'Body' }]} value={v} onChange={setV} />
        {v === 'lifts' && <Lifts />}
        {v === 'prs' && <PRs />}
        {v === 'weight' && <Weight />}
        {v === 'body' && <Body />}
      </div>
    </div>
  )
}

function Lifts() {
  const { s } = useStore()
  const u = s.settings.unit
  const prs = prBoard(s, s.meId)
  const options = [...prs].sort((a, b) => (MAIN_LIFTS.indexOf(b.exId) >= 0 ? 1 : 0) - (MAIN_LIFTS.indexOf(a.exId) >= 0 ? 1 : 0)).filter((p) => p.e1rm > 0)
  const [ex, setEx] = useState(options[0]?.exId ?? 'bench')
  const hist = exerciseHistory(s, s.meId, ex).map((h) => ({ date: fmtDate(h.date), e1rm: roundW(h.e1rm, u), top: roundW(h.top, u) }))
  const first = hist[0]?.e1rm ?? 0
  const lastV = hist[hist.length - 1]?.e1rm ?? 0
  const pct = first ? ((lastV - first) / first) * 100 : 0
  const bw = weightOn(s, s.meId)
  const pr = prs.find((p) => p.exId === ex)
  return (
    <div className="space-y-3">
      <Chips options={options.map((p) => ({ v: p.exId, label: exName(s, p.exId) }))} value={ex} onChange={setEx} />
      <Card>
        <div className="flex items-end justify-between">
          <div>
            <Label>Est. 1RM</Label>
            <div className="text-5xl font-black italic num leading-none text-accent">{lastV}<span className="text-lg text-mute not-italic"> {u}</span></div>
          </div>
          <div className="text-right">
            <div className={`text-xl font-black num ${pct >= 0 ? 'text-accent' : 'text-foe'}`}>{pct >= 0 ? '+' : ''}{pct.toFixed(1)}%</div>
            <div className="text-[10px] text-mute uppercase">since {hist[0]?.date ?? '—'}</div>
          </div>
        </div>
        <div className="h-52 mt-4 -ml-3">
          {hist.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={hist}>
                <CartesianGrid stroke="#1f1f25" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} domain={['dataMin - 10', 'dataMax + 5']} width={40} />
                <Tooltip {...chartTooltip} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
                <Line name="Est. 1RM" type="monotone" dataKey="e1rm" stroke="#c6ff3d" strokeWidth={2.5} dot={false} />
                <Line name="Top set" type="monotone" dataKey="top" stroke="#ff6a2b" strokeWidth={2} dot={{ r: 2 }} strokeDasharray="4 3" />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <Empty>Log this lift a few times to see a trend.</Empty>
          )}
        </div>
      </Card>
      {pr && (
        <div className="grid grid-cols-3 gap-2">
          <Card className="!p-3 text-center"><div className="text-lg font-black num">{fmtW(pr.heaviest, u, false)}</div><div className="text-[10px] text-mute uppercase">Heaviest</div></Card>
          <Card className="!p-3 text-center"><div className="text-lg font-black num">{(pr.e1rm / bw).toFixed(2)}×</div><div className="text-[10px] text-mute uppercase">Body wt</div></Card>
          <Card className="!p-3 text-center"><div className="text-lg font-black num">{hist.length}</div><div className="text-[10px] text-mute uppercase">Sessions</div></Card>
        </div>
      )}
    </div>
  )
}

function PRs() {
  const { s } = useStore()
  const u = s.settings.unit
  const bw = weightOn(s, s.meId)
  const prs = prBoard(s, s.meId).filter((p) => p.w > 0)
  const main = MAIN_LIFTS.map((id) => prs.find((p) => p.exId === id)).filter(Boolean) as typeof prs
  const rest = prs.filter((p) => !MAIN_LIFTS.includes(p.exId)).sort((a, b) => b.e1rm - a.e1rm)
  const dots = dotsScore(s, s.meId)
  const recent = (d: string) => d >= addDays(todayStr(), -7)
  const muscle = (id: string) => allExercises(s).find((e) => e.id === id)?.muscle
  return (
    <div className="space-y-3">
      <Card className="flex items-center justify-between">
        <div>
          <Label>DOTS score</Label>
          <div className="text-4xl font-black italic num text-accent leading-none">{dots.toFixed(0)}</div>
        </div>
        <div className="text-right text-xs text-mute max-w-[55%]">Squat + bench + deadlift, adjusted for body weight. This is how "Strongest" is ranked.</div>
      </Card>
      <div className="grid grid-cols-2 gap-2">
        {main.map((p) => (
          <Card key={p.exId} className="!p-3 relative overflow-hidden">
            {recent(p.date) && <span className="absolute top-2 right-2 text-[9px] font-black bg-accent text-black rounded-full px-1.5 py-0.5">NEW</span>}
            <div className="text-[11px] text-mute font-bold uppercase tracking-wider">{exName(s, p.exId)}</div>
            <div className="text-3xl font-black italic num">{fmtW(p.w, u, false)}<span className="text-sm text-mute not-italic">×{p.r}</span></div>
            <div className="text-[11px] text-zinc-400 num">e1RM {fmtW(p.e1rm, u)} · {(p.e1rm / bw).toFixed(2)}×BW</div>
            <div className="text-[10px] text-mute mt-1">{fmtDate(p.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
          </Card>
        ))}
      </div>
      <Label>All lifts</Label>
      <div className="rounded-2xl border border-line overflow-hidden divide-y divide-line">
        {rest.map((p) => (
          <div key={p.exId} className="flex items-center px-3 py-2.5 bg-card">
            <div className="flex-1">
              <div className="text-sm font-bold">{exName(s, p.exId)}</div>
              <div className="text-[10px] text-mute">{muscle(p.exId)} · {relDay(p.date)}</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-black num">{fmtW(p.w, u)} × {p.r}</div>
              <div className="text-[10px] text-mute num">e1RM {fmtW(p.e1rm, u, false)}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Weight() {
  const { s, set, toast } = useStore()
  const u = s.settings.unit
  const series = weightSeries(s, s.meId)
  const today = todayStr()
  const todayEntry = series.find((e) => e.date === today)
  const [val, setVal] = useState<number | undefined>(roundW(todayEntry?.kg ?? weightOn(s, s.meId), u))
  const [range, setRange] = useState<'30' | '56' | 'all'>('56')
  const goal = s.people[s.meId].goalWeightKg

  const data = useMemo(() => {
    const from = range === 'all' ? '0000' : addDays(today, -Number(range))
    return series
      .map((e, i) => {
        const win = series.filter((x) => x.date <= e.date && x.date > addDays(e.date, -7))
        const ma = win.reduce((a, b) => a + b.kg, 0) / win.length
        return { date: e.date, label: fmtDate(e.date), w: +toDisp(e.kg, u).toFixed(1), ma: +toDisp(ma, u).toFixed(1), i }
      })
      .filter((d) => d.date >= from)
  }, [series, range, u, today])

  const log = () => {
    if (!val) return
    const kg = Math.round(fromDisp(val, u) * 10) / 10
    set((x) => ({ ...x, weights: [...x.weights.filter((w) => !(w.userId === x.meId && w.date === today)), { userId: x.meId, date: today, kg }] }))
    toast(`Logged ${val} ${u} ✓`)
  }

  const cur = data[data.length - 1]
  const first = data[0]
  const change = cur && first ? cur.ma - first.ma : 0
  const goalD = +toDisp(goal, u).toFixed(1)

  return (
    <div className="space-y-3">
      <Card>
        <Label>Log today's weight</Label>
        <div className="flex gap-2 items-center">
          <button className="h-12 w-12 rounded-xl bg-card2 text-xl font-black cursor-pointer" onClick={() => setVal((v) => +((v ?? 0) - (u === 'lb' ? 0.2 : 0.1)).toFixed(1))}>−</button>
          <div className="flex-1 relative">
            <NumField value={val} onCommit={setVal} className="!text-2xl !py-2.5" step={0.1} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mute">{u}</span>
          </div>
          <button className="h-12 w-12 rounded-xl bg-card2 text-xl font-black cursor-pointer" onClick={() => setVal((v) => +((v ?? 0) + (u === 'lb' ? 0.2 : 0.1)).toFixed(1))}>+</button>
          <Btn className="h-12" onClick={log}>{todayEntry ? 'Update' : 'Log'}</Btn>
        </div>
      </Card>
      <Card>
        <div className="flex items-start justify-between mb-2">
          <div>
            <Label>7-day average</Label>
            <div className="text-4xl font-black italic num leading-none">{cur?.ma ?? '—'}<span className="text-base text-mute not-italic"> {u}</span></div>
          </div>
          <div className="text-right">
            <div className={`text-lg font-black num ${change >= 0 ? 'text-accent' : 'text-sky-400'}`}>{change >= 0 ? '+' : ''}{change.toFixed(1)} {u}</div>
            <div className="text-[10px] text-mute uppercase">Goal {goalD} {u}</div>
          </div>
        </div>
        <div className="flex justify-end mb-1">
          <div className="w-44"><Segmented options={[{ v: '30', label: '30d' }, { v: '56', label: '8w' }, { v: 'all', label: 'All' }]} value={range} onChange={setRange} /></div>
        </div>
        <div className="h-56 -ml-3">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data}>
              <CartesianGrid stroke="#1f1f25" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={28} />
              <YAxis tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} domain={[(min: number) => Math.floor(Math.min(min, goalD) - 1), (max: number) => Math.ceil(Math.max(max, goalD) + 1)]} width={40} />
              <Tooltip {...chartTooltip} />
              <ReferenceLine y={goalD} stroke="#ff6a2b" strokeDasharray="5 4" label={{ value: 'Goal', fill: '#ff6a2b', fontSize: 10, position: 'insideTopRight' }} />
              <Scatter name="Daily" dataKey="w" fill="#52525b" />
              <Line name="7-day avg" type="monotone" dataKey="ma" stroke="#c6ff3d" strokeWidth={2.5} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Label>Recent entries</Label>
      <div className="rounded-2xl border border-line overflow-hidden divide-y divide-line">
        {[...series].reverse().slice(0, 7).map((e) => (
          <div key={e.date} className="flex justify-between px-3 py-2.5 bg-card text-sm">
            <span className="text-mute">{relDay(e.date)}</span>
            <span className="font-bold num">{fmtW(e.kg, u)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Body() {
  const { s, set, toast } = useStore()
  const imperial = s.settings.unit === 'lb'
  const conv = (cm?: number) => (cm === undefined ? undefined : +(imperial ? cmToIn(cm) : cm).toFixed(1))
  const back = (v?: number) => (v === undefined ? undefined : imperial ? v * 2.54 : v)
  const last = s.measurements[s.measurements.length - 1]
  const [arm, setArm] = useState(conv(last?.armCm))
  const [chest, setChest] = useState(conv(last?.chestCm))
  const [waist, setWaist] = useState(conv(last?.waistCm))
  const [photoPrivate, setPhotoPrivate] = useState(!s.settings.privacy.photos)
  const ul = imperial ? 'in' : 'cm'
  const data = s.measurements.map((m) => ({ label: fmtDate(m.date), Arm: conv(m.armCm), Chest: conv(m.chestCm), Waist: conv(m.waistCm) }))
  const save = () => {
    const today = todayStr()
    set((x) => ({ ...x, measurements: [...x.measurements.filter((m) => m.date !== today), { date: today, armCm: back(arm), chestCm: back(chest), waistCm: back(waist) }] }))
    toast('Measurements saved')
  }
  return (
    <div className="space-y-3">
      <Card>
        <Label>Measurements ({ul})</Label>
        <div className="grid grid-cols-3 gap-2">
          {([['Arm', arm, setArm], ['Chest', chest, setChest], ['Waist', waist, setWaist]] as const).map(([l, v, fn]) => (
            <div key={l}>
              <div className="text-[10px] text-mute mb-1 uppercase font-bold">{l}</div>
              <NumField value={v} onCommit={fn} step={0.1} />
            </div>
          ))}
        </div>
        <Btn className="w-full mt-3" onClick={save}>Save today</Btn>
      </Card>
      <Card>
        <Label>Over time</Label>
        <div className="h-48 -ml-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid stroke="#1f1f25" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis yAxisId="a" tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} width={36} domain={['dataMin - 1', 'dataMax + 1']} />
              <YAxis yAxisId="b" orientation="right" tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} width={36} domain={['dataMin - 2', 'dataMax + 2']} />
              <Tooltip {...chartTooltip} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconType="circle" iconSize={8} />
              <Line yAxisId="a" dataKey="Arm" stroke="#c6ff3d" strokeWidth={2} dot={false} />
              <Line yAxisId="b" dataKey="Chest" stroke="#38bdf8" strokeWidth={2} dot={false} />
              <Line yAxisId="b" dataKey="Waist" stroke="#ff6a2b" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card>
        <div className="flex items-center justify-between mb-3">
          <Label>Progress photos</Label>
          <div className="flex items-center gap-2 text-xs text-mute -mt-2">
            <Icon name="lock" size={14} /> Private
            <Toggle on={photoPrivate} onChange={(v) => { setPhotoPrivate(v); set((x) => ({ ...x, settings: { ...x.settings, privacy: { ...x.settings.privacy, photos: !v } } })) }} />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {['Week 1', 'Week 4', 'Now'].map((l) => (
            <button key={l} onClick={() => toast('Photo upload is mocked in this prototype')} className="aspect-[3/4] rounded-xl border border-dashed border-zinc-700 bg-card2 grid place-items-center text-mute cursor-pointer hover:border-accent">
              <div className="text-center">
                <Icon name="camera" className="mx-auto" />
                <div className="text-[10px] mt-1">{l}</div>
              </div>
            </button>
          ))}
        </div>
        <div className="text-[11px] text-mute mt-2">{photoPrivate ? '🔒 Only you can see these.' : '👀 Friends can see these.'}</div>
      </Card>
    </div>
  )
}
