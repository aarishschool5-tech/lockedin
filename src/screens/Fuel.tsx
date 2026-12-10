import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { Card, Btn, ScreenHeader, Label, Ring, Bar, Sheet, Input, Chips, Segmented, chartTooltip } from '../components/ui'
import { Icon } from '../components/Icon'
import NumField from '../components/NumField'
import { ResponsiveContainer, BarChart, Bar as RBar, XAxis, YAxis, Tooltip, ReferenceLine, Cell } from 'recharts'
import { FOODS } from '../lib/data'
import { targetsFor, kcalOn, hitCalories } from '../lib/score'
import { todayStr, addDays, fmtDate, uid, relDay } from '../lib/util'
import type { Food, Meal } from '../lib/types'

const MEALS: Meal[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks']
const MEAL_ICON: Record<Meal, string> = { Breakfast: '🍳', Lunch: '🥗', Dinner: '🍽️', Snacks: '🍫' }

export default function Fuel() {
  const { s, set, toast } = useStore()
  const [date, setDate] = useState(todayStr())
  const [adding, setAdding] = useState<Meal | null>(null)
  const me = s.meId
  const tgt = targetsFor(s, me, date)
  const entries = s.foods.filter((f) => f.userId === me && f.date === date)
  const tot = entries.reduce((a, f) => ({ kcal: a.kcal + f.kcal, p: a.p + f.p, c: a.c + f.c, f: a.f + f.f }), { kcal: 0, p: 0, c: 0, f: 0 })
  const left = tgt.kcal - tot.kcal

  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const d = addDays(todayStr(), i - 6)
        return { d, label: fmtDate(d, { weekday: 'narrow' }), kcal: Math.round(kcalOn(s, me, d)), hit: hitCalories(s, me, d) }
      }),
    [s, me],
  )
  const hits = week.filter((w) => w.hit).length

  return (
    <div>
      <ScreenHeader title="Fuel" sub={`${s.people[me].goal.toUpperCase()} · ${tgt.kcal} kcal target`} />
      <div className="px-4 pt-4 space-y-4">
        <div className="flex items-center justify-between">
          <button className="p-2 rounded-lg bg-card border border-line cursor-pointer" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><Icon name="back" size={16} /></button>
          <div className="font-black uppercase italic">{relDay(date)}{date !== todayStr() ? '' : ''} <span className="text-mute not-italic text-xs font-semibold">{fmtDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>
          <button className="p-2 rounded-lg bg-card border border-line cursor-pointer disabled:opacity-30" disabled={date >= todayStr()} onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><Icon name="right" size={16} /></button>
        </div>

        <Card className="flex items-center gap-4">
          <Ring value={tot.kcal} max={tgt.kcal} size={128} stroke={12}>
            <div>
              <div className="text-3xl font-black num leading-none">{Math.abs(Math.round(left))}</div>
              <div className="text-[10px] text-mute uppercase font-bold">{left >= 0 ? 'kcal left' : 'kcal over'}</div>
            </div>
          </Ring>
          <div className="flex-1 space-y-2.5">
            {[
              ['Protein', tot.p, tgt.protein, '#c6ff3d'],
              ['Carbs', tot.c, tgt.carbs, '#38bdf8'],
              ['Fat', tot.f, tgt.fat, '#facc15'],
            ].map(([l, v, m, c]) => (
              <div key={l as string}>
                <div className="flex justify-between text-[11px] font-bold mb-1">
                  <span>{l}</span>
                  <span className="text-mute num">{Math.round(v as number)} / {m as number}g</span>
                </div>
                <Bar value={v as number} max={m as number} color={c as string} h={7} />
              </div>
            ))}
          </div>
        </Card>
        <div className={`text-xs text-center font-bold -mt-2 ${Math.abs(left) <= tgt.kcal * 0.1 ? 'text-accent' : 'text-mute'}`}>
          {Math.abs(left) <= tgt.kcal * 0.1 ? '✓ Within ±10%, counts toward your Locked-In Score' : `Land within ±10% (${Math.round(tgt.kcal * 0.9)}–${Math.round(tgt.kcal * 1.1)}) to score`}
        </div>

        {MEALS.map((m) => {
          const items = entries.filter((e) => e.meal === m)
          const kcal = items.reduce((a, b) => a + b.kcal, 0)
          return (
            <Card key={m} className="!p-3">
              <div className="flex items-center justify-between">
                <div className="font-black flex items-center gap-2"><span>{MEAL_ICON[m]}</span>{m}</div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-mute num">{Math.round(kcal)} kcal</span>
                  <button onClick={() => setAdding(m)} className="h-8 w-8 rounded-lg bg-accent text-black grid place-items-center active:scale-90 transition cursor-pointer" aria-label={`Add to ${m}`}><Icon name="plus" size={18} stroke={3} /></button>
                </div>
              </div>
              {items.length > 0 && (
                <div className="mt-2 divide-y divide-line">
                  {items.map((it) => (
                    <div key={it.id} className="flex items-center py-2 text-sm group">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate">{it.name}{it.qty !== 1 ? <span className="text-mute font-normal"> × {it.qty}</span> : null}</div>
                        <div className="text-[10px] text-mute">P {it.p} · C {it.c} · F {it.f}</div>
                      </div>
                      <span className="num font-bold mr-2">{it.kcal}</span>
                      <button className="text-zinc-600 hover:text-red-400 cursor-pointer" onClick={() => set((x) => ({ ...x, foods: x.foods.filter((f) => f.id !== it.id) }))} aria-label="Remove"><Icon name="x" size={14} /></button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )
        })}

        <Card>
          <div className="flex justify-between items-start">
            <Label>This week</Label>
            <span className="text-xs font-bold text-accent -mt-1">{hits}/7 days on target</span>
          </div>
          <div className="h-40 -ml-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={week}>
                <XAxis dataKey="label" tick={{ fill: '#71717a', fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fill: '#71717a', fontSize: 10 }} tickLine={false} axisLine={false} width={40} />
                <Tooltip {...chartTooltip} cursor={{ fill: '#ffffff08' }} />
                <ReferenceLine y={tgt.kcal} stroke="#ff6a2b" strokeDasharray="4 4" />
                <RBar dataKey="kcal" radius={[6, 6, 0, 0]}>
                  {week.map((w) => <Cell key={w.d} fill={w.hit ? '#c6ff3d' : '#3f3f46'} />)}
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="!p-3 text-xs text-mute">
          Targets use Mifflin-St Jeor: BMR {tgt.bmr} × activity = TDEE {tgt.tdee}, then {s.people[me].goal === 'cut' ? '−500' : s.people[me].goal === 'bulk' ? '+300' : '±0'} for your goal. Protein {s.people[me].goal === 'cut' ? '2.2' : '2.0'} g/kg, fat 25% of calories, carbs fill the rest. Change these in Profile.
        </Card>
      </div>
      <AddFood meal={adding} date={date} onClose={() => setAdding(null)} onAdded={(n) => toast(`Added ${n}`)} />
    </div>
  )
}

function AddFood({ meal, date, onClose, onAdded }: { meal: Meal | null; date: string; onClose: () => void; onAdded: (name: string) => void }) {
  const { s, set } = useStore()
  const [mode, setMode] = useState<'search' | 'saved' | 'quick'>('search')
  const [q, setQ] = useState('')
  const [qty, setQty] = useState<Record<string, number>>({})
  const [quick, setQuick] = useState<{ name: string; kcal?: number; p?: number; c?: number; f?: number }>({ name: '' })
  const [m, setM] = useState<Meal>('Breakfast')
  const activeMeal = meal ?? m

  const add = (food: Food, n = qty[food.id] ?? 1) => {
    set((x) => ({
      ...x,
      foods: [...x.foods, { id: 'f_' + uid(), userId: x.meId, date, meal: activeMeal, name: food.name, qty: n, kcal: Math.round(food.kcal * n), p: Math.round(food.p * n), c: Math.round(food.c * n), f: Math.round(food.f * n) }],
    }))
    onAdded(food.name)
  }
  const toggleSave = (food: Food) =>
    set((x) => ({ ...x, savedFoods: x.savedFoods.some((f) => f.id === food.id) ? x.savedFoods.filter((f) => f.id !== food.id) : [...x.savedFoods, food] }))

  const list = (mode === 'saved' ? s.savedFoods : FOODS).filter((f) => f.name.toLowerCase().includes(q.toLowerCase()))

  return (
    <Sheet open={!!meal} onClose={onClose} title={`Add to ${activeMeal}`}>
      <div className="space-y-3 sticky top-0 bg-[#111114] pb-2 z-10">
        <Segmented options={[{ v: 'search', label: 'Search' }, { v: 'saved', label: `Saved (${s.savedFoods.length})` }, { v: 'quick', label: 'Quick add' }]} value={mode} onChange={setMode} />
        {meal === null && <Chips options={MEALS.map((x) => ({ v: x, label: x }))} value={m} onChange={setM} />}
        {mode !== 'quick' && <Input autoFocus placeholder="Search foods…" value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>
      {mode === 'quick' ? (
        <div className="space-y-3 pt-1">
          <Input placeholder="Name (optional)" value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} />
          <div className="grid grid-cols-4 gap-2">
            {(['kcal', 'p', 'c', 'f'] as const).map((k) => (
              <div key={k}>
                <div className="text-[10px] uppercase text-mute font-bold mb-1">{k === 'kcal' ? 'Calories' : k === 'p' ? 'Protein' : k === 'c' ? 'Carbs' : 'Fat'}</div>
                <NumField value={quick[k]} onCommit={(v) => setQuick({ ...quick, [k]: v })} />
              </div>
            ))}
          </div>
          <Btn
            className="w-full"
            disabled={!quick.kcal}
            onClick={() => {
              const food: Food = { id: 'q_' + uid(), name: quick.name || 'Quick add', serving: '1', kcal: quick.kcal ?? 0, p: quick.p ?? 0, c: quick.c ?? 0, f: quick.f ?? 0 }
              add(food, 1)
              setQuick({ name: '' })
              onClose()
            }}
          >
            Add {quick.kcal ?? 0} kcal
          </Btn>
          {quick.name && quick.kcal ? (
            <button className="w-full text-xs text-accent font-bold cursor-pointer" onClick={() => toggleSave({ id: 'q_' + uid(), name: quick.name, serving: '1 serving', kcal: quick.kcal ?? 0, p: quick.p ?? 0, c: quick.c ?? 0, f: quick.f ?? 0 })}>☆ Save "{quick.name}" for reuse</button>
          ) : null}
        </div>
      ) : (
        <div className="divide-y divide-line rounded-xl border border-line overflow-hidden mt-1">
          {list.length === 0 && <div className="p-4 text-sm text-mute text-center">{mode === 'saved' ? 'Star foods to save them here.' : 'No match. Try Quick add.'}</div>}
          {list.map((f) => {
            const saved = s.savedFoods.some((x) => x.id === f.id)
            const n = qty[f.id] ?? 1
            return (
              <div key={f.id} className="flex items-center gap-2 px-3 py-2.5 bg-card">
                <button onClick={() => toggleSave(f)} className={`text-lg cursor-pointer ${saved ? 'text-accent' : 'text-zinc-600'}`} aria-label="Save food">{saved ? '★' : '☆'}</button>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{f.name}</div>
                  <div className="text-[10px] text-mute">{f.serving} · {Math.round(f.kcal * n)} kcal · P{Math.round(f.p * n)} C{Math.round(f.c * n)} F{Math.round(f.f * n)}</div>
                </div>
                <div className="flex items-center rounded-lg bg-card2 border border-line">
                  <button className="px-2 py-1 text-mute cursor-pointer" onClick={() => setQty({ ...qty, [f.id]: Math.max(0.5, n - 0.5) })}>−</button>
                  <span className="text-xs font-bold num w-6 text-center">{n}</span>
                  <button className="px-2 py-1 text-mute cursor-pointer" onClick={() => setQty({ ...qty, [f.id]: n + 0.5 })}>+</button>
                </div>
                <button onClick={() => add(f)} className="h-8 w-8 rounded-lg bg-accent text-black grid place-items-center active:scale-90 transition cursor-pointer" aria-label={`Add ${f.name}`}><Icon name="plus" size={16} stroke={3} /></button>
              </div>
            )
          })}
        </div>
      )}
    </Sheet>
  )
}
