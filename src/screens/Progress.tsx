import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { Card, Btn, Segmented, ScreenHeader, Label, Chips, Empty, chartTooltip, Toggle, Sheet } from '../components/ui'
import ExercisePicker from '../components/ExercisePicker'
import { pickImage, readImage } from '../lib/image'
import { Icon } from '../components/Icon'
import NumField from '../components/NumField'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, ReferenceLine, CartesianGrid, ComposedChart, Scatter, Legend } from 'recharts'
import { exerciseHistory, prBoard, exName, weightSeries, weightOn, dotsScore, allExercises } from '../lib/score'
import { MAIN_LIFTS } from '../lib/data'
import { roundW, fromDisp, toDisp, fmtW, fmtDate, todayStr, addDays, relDay, uid } from '../lib/util'

type View = 'lifts' | 'prs' | 'weight'

export default function Progress() {
  const [v, setV] = useState<View>('lifts')
  return (
    <div>
      <ScreenHeader title="Progress" />
      <div className="px-5 pt-5 space-y-5 stagger">
        <Segmented options={[{ v: 'lifts', label: 'Lifts' }, { v: 'prs', label: 'PR Board' }, { v: 'weight', label: 'Weight' }]} value={v} onChange={setV} />
        {v === 'lifts' && <Lifts />}
        {v === 'prs' && <PRs />}
        {v === 'weight' && <Weight />}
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
                <Line name="Est. 1RM" type="monotone" dataKey="e1rm" stroke="#4da3ff" strokeWidth={2.5} dot={false} />
                <Line name="Top set" type="monotone" dataKey="top" stroke="#8b9bb4" strokeWidth={2} dot={{ r: 2 }} strokeDasharray="4 3" />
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
  const { s, set, toast } = useStore()
  const u = s.settings.unit
  const prs = prBoard(s, s.meId)
  const featured = s.settings.featuredLifts
  const [editing, setEditing] = useState(false)
  const [picker, setPicker] = useState(false)
  const [allOpen, setAllOpen] = useState(false)
  const days = Array.from(new Set(s.schedules[s.meId].days.filter((d) => d.label !== 'Rest').map((d) => d.label)))
  const [day, setDay] = useState<string>(days[0] ?? 'All')
  const [setting, setSetting] = useState<string | null>(null)

  const setFeatured = (ids: string[]) => set((x) => ({ ...x, settings: { ...x.settings, featuredLifts: ids } }))
  const dayEx = day === 'All'
    ? Array.from(new Set([...s.schedules[s.meId].days.flatMap((d) => d.exIds), ...prs.map((p) => p.exId)]))
    : Array.from(new Set(s.schedules[s.meId].days.filter((d) => d.label === day).flatMap((d) => d.exIds)))

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between">
          <Label>Featured PRs</Label>
          <button className="text-xs font-semibold text-accent -mt-2 cursor-pointer" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {featured.map((id) => {
            const p = prs.find((x) => x.exId === id)
            return (
              <Card key={id} className={`!p-4 relative ${editing ? 'animate-shake' : ''}`}>
                {editing && (
                  <button onClick={() => setFeatured(featured.filter((x) => x !== id))} className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-zinc-700 grid place-items-center cursor-pointer" aria-label={`Remove ${exName(s, id)}`}>
                    <Icon name="x" size={13} stroke={3} />
                  </button>
                )}
                <div className="text-xs text-mute font-semibold truncate">{exName(s, id)}</div>
                {p ? (
                  <>
                    <div className="text-3xl font-black italic num mt-1">{fmtW(p.w, u, false)}<span className="text-sm text-mute not-italic font-semibold"> {u} × {p.r}</span></div>
                    <div className="text-[11px] text-mute mt-1">{fmtDate(p.date, { month: 'short', day: 'numeric', year: 'numeric' })}</div>
                  </>
                ) : (
                  <button className="text-sm text-accent font-semibold mt-2 cursor-pointer" onClick={() => setSetting(id)}>Set a PR</button>
                )}
              </Card>
            )
          })}
          {featured.length < 4 && (
            <button onClick={() => setPicker(true)} className="rounded-2xl border border-dashed border-zinc-700 grid place-items-center min-h-[104px] text-sm font-semibold text-mute hover:border-accent hover:text-accent cursor-pointer">
              <span className="flex flex-col items-center gap-1"><Icon name="plus" /> Add PR widget</span>
            </button>
          )}
        </div>
        <div className="text-[11px] text-mute mt-2">Up to 4. Tap Edit to remove one.</div>
      </div>

      <div className="rounded-2xl border border-line bg-card overflow-hidden">
        <button onClick={() => setAllOpen(!allOpen)} className="w-full flex items-center justify-between px-4 py-4 cursor-pointer">
          <span className="font-bold">All lifts</span>
          <span className={`transition ${allOpen ? 'rotate-180' : ''}`}><Icon name="minimize" size={18} /></span>
        </button>
        {allOpen && (
          <div className="px-4 pb-4 animate-fadein">
            <select value={day} onChange={(e) => setDay(e.target.value)} className="w-full rounded-xl bg-card2 border border-line px-3 py-2.5 text-sm font-semibold outline-none mb-3">
              {days.map((d) => <option key={d} value={d}>{d} day</option>)}
              <option value="All">All exercises</option>
            </select>
            <div className="divide-y divide-line">
              {dayEx.map((id) => {
                const p = prs.find((x) => x.exId === id)
                return (
                  <button key={id} onClick={() => setSetting(id)} className="w-full flex items-center py-3 text-left cursor-pointer">
                    <span className="flex-1 text-sm font-semibold">{exName(s, id)}</span>
                    {p ? <span className="text-sm font-bold num">{fmtW(p.w, u)} × {p.r}</span> : <span className="text-xs text-accent font-semibold">Set PR</span>}
                    <Icon name="right" size={14} className="text-zinc-600 ml-2" />
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <ExercisePicker open={picker} onClose={() => setPicker(false)} exclude={featured} onPick={(id) => setFeatured([...featured, id].slice(0, 4))} />
      <SetPRSheet exId={setting} onClose={() => setSetting(null)} onSave={(w, r, date) => {
        if (!setting) return
        set((x) => ({ ...x, manualPRs: [...x.manualPRs, { id: uid(), exId: setting, w: fromDisp(w, u), r, date }] }))
        toast('PR saved')
        setSetting(null)
      }} />
    </div>
  )
}

function SetPRSheet({ exId, onClose, onSave }: { exId: string | null; onClose: () => void; onSave: (w: number, r: number, date: string) => void }) {
  const { s } = useStore()
  const u = s.settings.unit
  const cur = exId ? prBoard(s, s.meId).find((p) => p.exId === exId) : undefined
  const [w, setW] = useState<number | undefined>()
  const [r, setR] = useState<number | undefined>(1)
  const [date, setDate] = useState(todayStr())
  return (
    <Sheet open={!!exId} onClose={onClose} title={exId ? exName(s, exId) : ''}>
      <div className="space-y-4 pt-1">
        <div className="rounded-xl bg-card2 px-4 py-3 text-sm">
          <span className="text-mute">Current best: </span>
          <b>{cur ? `${fmtW(cur.w, u)} × ${cur.r}` : 'none yet'}</b>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><div className="text-xs font-bold text-mute mb-1.5">Weight ({u})</div><NumField value={w} onCommit={setW} className="!text-lg !py-3" /></div>
          <div><div className="text-xs font-bold text-mute mb-1.5">Reps</div><NumField value={r} onCommit={setR} className="!text-lg !py-3" /></div>
        </div>
        <div>
          <div className="text-xs font-bold text-mute mb-1.5">Date</div>
          <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className="w-full rounded-xl bg-card2 border border-line px-3 py-3 text-sm outline-none [color-scheme:dark]" />
        </div>
        <Btn size="lg" className="w-full" disabled={!w || !r} onClick={() => w && r && onSave(w, Math.round(r), date)}>Save PR</Btn>
        <div className="text-[11px] text-mute text-center">PRs you log in workouts are tracked automatically. Use this for lifts done before LockedIn.</div>
      </div>
    </Sheet>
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
              <ReferenceLine y={goalD} stroke="#8b9bb4" strokeDasharray="5 4" label={{ value: 'Goal', fill: '#8b9bb4', fontSize: 10, position: 'insideTopRight' }} />
              <Scatter name="Daily" dataKey="w" fill="#52525b" />
              <Line name="7-day avg" type="monotone" dataKey="ma" stroke="#4da3ff" strokeWidth={2.5} dot={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Photos />
      <Label>Recent entries</Label>
      <div className="rounded-3xl surface overflow-hidden divide-y divide-white/[.06]">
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

function Photos() {
  const { s, set, toast } = useStore()
  const shared = s.settings.privacy.photos
  const add = async () => {
    const f = await pickImage()
    if (!f) return
    try {
      const img = await readImage(f, 720, 0.72)
      set((x) => ({ ...x, progressPhotos: [...x.progressPhotos, { id: uid(), date: todayStr(), img }] }))
      toast('Photo added')
    } catch {
      toast("Couldn't read that image")
    }
  }
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <Label>Progress photos</Label>
        <div className="flex items-center gap-2 text-xs text-mute -mt-2">
          {shared ? 'Friends can see' : <><Icon name="lock" size={13} /> Private</>}
          <Toggle on={!shared} onChange={(v) => set((x) => ({ ...x, settings: { ...x.settings, privacy: { ...x.settings.privacy, photos: !v } } }))} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {s.progressPhotos.map((p) => (
          <div key={p.id} className="relative aspect-[3/4] rounded-xl overflow-hidden bg-card2 group">
            <img src={p.img} alt={`Progress ${p.date}`} className="h-full w-full object-cover" />
            <span className="absolute bottom-1 left-1 text-[10px] font-bold bg-black/60 rounded px-1.5 py-0.5">{fmtDate(p.date)}</span>
            <button onClick={() => set((x) => ({ ...x, progressPhotos: x.progressPhotos.filter((y) => y.id !== p.id) }))} className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/60 grid place-items-center cursor-pointer" aria-label="Delete photo">
              <Icon name="x" size={12} stroke={3} />
            </button>
          </div>
        ))}
        <button onClick={add} className="aspect-[3/4] rounded-xl border border-dashed border-zinc-700 bg-card2 grid place-items-center text-mute cursor-pointer hover:border-accent hover:text-accent">
          <div className="text-center"><Icon name="camera" className="mx-auto" /><div className="text-[11px] mt-1 font-semibold">Add photo</div></div>
        </button>
      </div>
      <div className="text-[11px] text-mute mt-2">Photos stay on this device.</div>
    </Card>
  )
}
