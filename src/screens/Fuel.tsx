import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { Card, Btn, ScreenHeader, Label, Ring, Bar, Sheet, Input, Segmented, chartTooltip } from '../components/ui'
import { Icon } from '../components/Icon'
import NumField from '../components/NumField'
import { ResponsiveContainer, BarChart, Bar as RBar, XAxis, YAxis, Tooltip, ReferenceLine, Cell } from 'recharts'
import { FOODS } from '../lib/data'
import { targetsFor, kcalOn, hitCalories } from '../lib/score'
import { todayStr, addDays, fmtDate, uid, relDay } from '../lib/util'
import type { Food, Meal, Micros } from '../lib/types'
import { searchUsda, searchOff } from '../lib/foodSearch'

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
      <div className="px-5 pt-5 space-y-4 stagger">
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
              ['Protein', tot.p, tgt.protein, '#4da3ff'],
              ['Carbs', tot.c, tgt.carbs, '#9dd0ff'],
              ['Fat', tot.f, tgt.fat, '#2563eb'],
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
          const mt = items.reduce((a, b) => ({ kcal: a.kcal + b.kcal, p: a.p + b.p, c: a.c + b.c, f: a.f + b.f }), { kcal: 0, p: 0, c: 0, f: 0 })
          return (
            <Card key={m} className="!p-3">
              <div className="flex items-center justify-between">
                <div className="font-black text-lg">{m}</div>
                <div className="flex items-center gap-2">
                  {items.length === 0 && <span className="text-xs text-mute">Nothing logged</span>}
                  <button onClick={() => setAdding(m)} className="h-8 w-8 rounded-lg btn-primary grid place-items-center active:scale-90 transition cursor-pointer" aria-label={`Add to ${m}`}><Icon name="plus" size={18} stroke={3} /></button>
                </div>
              </div>
              {items.length > 0 && (
                <div className="mt-3 grid grid-cols-4 gap-1.5">
                  {([
                    ['Calories', Math.round(mt.kcal), '', 'text-white'],
                    ['Protein', Math.round(mt.p), 'g', 'text-[#4da3ff]'],
                    ['Carbs', Math.round(mt.c), 'g', 'text-[#9dd0ff]'],
                    ['Fat', Math.round(mt.f), 'g', 'text-[#6f9dff]'],
                  ] as const).map(([l, v, u, col]) => (
                    <div key={l} className="rounded-xl bg-white/[.04] border border-white/[.06] px-2 py-2 text-center">
                      <div className={`text-lg font-black num leading-none ${col}`}>{v}<span className="text-xs font-bold">{u}</span></div>
                      <div className="text-[11px] text-mute mt-1">{l}</div>
                    </div>
                  ))}
                </div>
              )}
              {items.length > 0 && (
                <div className="mt-2 divide-y divide-line">
                  {items.map((it) => (
                    <div key={it.id} className="flex items-center py-2 text-sm group">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate">{it.name}</div>
                        <div className="text-[11px] text-mute">
                          {it.serving ? `${it.serving} · ` : it.qty !== 1 ? `${it.qty} servings · ` : ''}Protein {Math.round(it.p)}g · Carbs {Math.round(it.c)}g · Fat {Math.round(it.f)}g
                        </div>
                      </div>
                      <span className="num font-bold mr-2 text-right">{it.kcal}<span className="block text-[10px] text-mute font-normal">kcal</span></span>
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
                <ReferenceLine y={tgt.kcal} stroke="#8b9bb4" strokeDasharray="4 4" />
                <RBar dataKey="kcal" radius={[6, 6, 0, 0]}>
                  {week.map((w) => <Cell key={w.d} fill={w.hit ? '#4da3ff' : '#3f3f46'} />)}
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="!p-4 text-xs text-mute leading-relaxed">
          You burn about {tgt.tdee.toLocaleString()} kcal a day. Your goal {tgt.adj >= 0 ? 'adds' : 'removes'} {Math.abs(tgt.adj)} kcal, for a target of {tgt.kcal.toLocaleString()}. Change it under Profile → Daily target → Edit.
        </Card>
      </div>
      <AddFood meal={adding} date={date} onClose={() => setAdding(null)} onAdded={(n) => toast(`Added ${n}`)} />
    </div>
  )
}

const MICRO_FIELDS: { k: keyof Micros; label: string; unit: string }[] = [
  { k: 'fiber', label: 'Fiber', unit: 'g' },
  { k: 'sugar', label: 'Sugar', unit: 'g' },
  { k: 'satFat', label: 'Saturated fat', unit: 'g' },
  { k: 'sodium', label: 'Sodium', unit: 'mg' },
]

function macroLine(f: { kcal: number; p: number; c: number; f: number }, k = 1) {
  return `${Math.round(f.kcal * k)} kcal · Protein ${Math.round(f.p * k)}g · Carbs ${Math.round(f.c * k)}g · Fat ${Math.round(f.f * k)}g`
}

// ---- amounts & units ----
const MASS: Record<string, number> = { g: 1, oz: 28.3495, lb: 453.592, kg: 1000 }
const VOL: Record<string, number> = { ml: 1, 'fl oz': 29.5735, cup: 240, tbsp: 14.787, tsp: 4.929 }
const STEP: Record<string, number> = { serving: 0.5, g: 10, oz: 1, lb: 0.25, kg: 0.05, ml: 25, 'fl oz': 1, cup: 0.25, tbsp: 1, tsp: 1 }
type Unit = 'serving' | keyof typeof MASS | keyof typeof VOL

/** grams / ml in one serving: from the food itself, or read from its serving text (e.g. "150 g", "6 oz", "1 cup") */
function sizeOf(f: Food): { g?: number; ml?: number } {
  let g = f.grams, ml = f.ml
  const m = f.serving.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(g|grams?|oz|ounces?|lb|kg|ml|cups?|tbsp|tsp|fl oz)\b/)
  if (m && !g && !ml) {
    const n = parseFloat(m[1]), u = m[2]
    if (/^g|gram/.test(u)) g = n
    else if (/^oz|ounce/.test(u)) g = n * MASS.oz
    else if (u === 'lb') g = n * MASS.lb
    else if (u === 'kg') g = n * 1000
    else if (u === 'ml') ml = n
    else if (u.startsWith('cup')) ml = n * VOL.cup
    else if (u === 'tbsp') ml = n * VOL.tbsp
    else if (u === 'tsp') ml = n * VOL.tsp
    else if (u === 'fl oz') ml = n * VOL['fl oz']
  }
  return { g, ml }
}
const tidy = (n: number) => (Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 100) / 100)
const unitName = (u: Unit, n: number) => (u === 'serving' ? (n === 1 ? 'serving' : 'servings') : u === 'cup' && n !== 1 ? 'cups' : u)

function FoodRow({ f, onAdd }: { f: Food; onAdd: (food: Food, mult: number, servingText: string) => void }) {
  const { s, set } = useStore()
  const size = sizeOf(f)
  const units: Unit[] = ['serving', ...(size.g ? (['g', 'oz', 'lb', 'kg'] as Unit[]) : []), ...(size.ml ? (['cup', 'tbsp', 'tsp', 'ml', 'fl oz'] as Unit[]) : [])]
  const startG = size.g && (f.source === 'usda' || f.source === 'off')
  const [unit, setUnit] = useState<Unit>(startG ? 'g' : 'serving')
  const [amt, setAmt] = useState<number | undefined>(startG ? tidy(size.g!) : 1)
  // how many servings the chosen amount is
  const toServings = (a: number, u: Unit) => (u === 'serving' ? a : u in MASS ? (a * MASS[u]) / size.g! : (a * VOL[u]) / size.ml!)
  const mult = toServings(amt ?? 0, unit)
  const changeUnit = (u: Unit) => {
    const srv = toServings(amt ?? 0, unit)
    const next = u === 'serving' ? srv : u in MASS ? (srv * size.g!) / MASS[u] : (srv * size.ml!) / VOL[u]
    setUnit(u)
    setAmt(tidy(next) || (u === 'serving' ? 1 : 0))
  }
  const step = STEP[unit] ?? 1
  const saved = s.savedFoods.some((x) => x.id === f.id)
  const toggleSave = () => set((x) => ({ ...x, savedFoods: saved ? x.savedFoods.filter((y) => y.id !== f.id) : [...x.savedFoods, f] }))
  const a = amt ?? 0
  const servingText = unit === 'serving' ? (a === 1 ? f.serving : `${a} × ${f.serving}`) : `${a} ${unitName(unit, a)}`
  const gramsHint = unit !== 'g' && unit !== 'serving' && size.g && mult > 0 ? `≈ ${Math.round(mult * size.g)} g` : ''
  return (
    <div className="px-3 py-3 bg-card">
      <div className="flex items-start gap-2">
        <button onClick={toggleSave} className={`text-lg leading-none mt-0.5 cursor-pointer ${saved ? 'text-accent' : 'text-zinc-600'}`} aria-label={saved ? 'Unsave food' : 'Save food'}>{saved ? '★' : '☆'}</button>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold leading-tight">{f.name}</div>
          <div className="text-[11px] text-mute">{f.brand ? `${f.brand} · ` : ''}1 serving = {f.serving}{size.g && !/\bg\b/.test(f.serving) ? ` (${Math.round(size.g)} g)` : ''}</div>
          <div className="text-[11px] text-zinc-300 mt-0.5 num">{gramsHint && <span className="text-sky">{gramsHint} · </span>}{macroLine(f, mult || 0)}</div>
        </div>
      </div>
      <div className="flex items-center gap-2 mt-2 ml-7">
        <div className="flex items-center rounded-lg bg-card2 border border-line">
          <button className="px-2.5 py-1.5 text-mute cursor-pointer" onClick={() => setAmt(tidy(Math.max(step, a - step)))} aria-label="Less">−</button>
          <NumField value={amt} onCommit={setAmt} className="!w-14 !px-1 !py-1 !text-center !text-xs !font-bold !bg-transparent !border-0" />
          <button className="px-2.5 py-1.5 text-mute cursor-pointer" onClick={() => setAmt(tidy(a + step))} aria-label="More">+</button>
        </div>
        <select
          value={unit}
          onChange={(e) => changeUnit(e.target.value as Unit)}
          aria-label="Unit"
          className="h-8 rounded-lg bg-card2 border border-line px-2 text-xs font-bold text-white cursor-pointer outline-none focus:border-accent"
        >
          {units.map((u) => <option key={u} value={u}>{u === 'serving' ? 'servings' : u}</option>)}
        </select>
        <div className="flex-1" />
        <button disabled={!mult} onClick={() => onAdd(f, mult, servingText)} className="h-8 px-3 rounded-lg btn-primary text-xs font-bold flex items-center gap-1 active:scale-95 transition disabled:opacity-30 cursor-pointer shrink-0" aria-label={`Add ${f.name}`}>
          <Icon name="plus" size={14} stroke={3} /> Add
        </button>
      </div>
    </div>
  )
}

function AddFood({ meal, date, onClose, onAdded }: { meal: Meal | null; date: string; onClose: () => void; onAdded: (name: string) => void }) {
  const { s, set } = useStore()
  const [mode, setMode] = useState<'search' | 'saved' | 'quick'>('search')
  const [q, setQ] = useState('')
  const [online, setOnline] = useState<Food[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const activeMeal = meal ?? 'Snacks'

  // quick add form
  const [name, setName] = useState('')
  const [serving, setServing] = useState('')
  const [kcal, setKcal] = useState<number | undefined>()
  const [p, setP] = useState<number | undefined>()
  const [c, setC] = useState<number | undefined>()
  const [f, setF] = useState<number | undefined>()
  const [micros, setMicros] = useState<Micros>({})
  const [showMicros, setShowMicros] = useState(false)
  const [saveIt, setSaveIt] = useState(false)
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (mode !== 'search' || q.trim().length < 3) {
      setOnline([])
      setErr(null)
      return
    }
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      setLoading(true)
      setErr(null)
      const [u, o] = await Promise.allSettled([searchUsda(q.trim(), s.settings.usdaKey, ctl.signal), searchOff(q.trim(), ctl.signal)])
      if (ctl.signal.aborted) return
      const res = [...(u.status === 'fulfilled' ? u.value : []), ...(o.status === 'fulfilled' ? o.value : [])]
      setOnline(res)
      if (u.status === 'rejected' && o.status === 'rejected') setErr('Online search is unavailable right now.')
      else if (u.status === 'rejected' && String(u.reason).includes('limit')) setErr('USDA limit reached for this hour. Showing branded results only. Add a free key in Settings.')
      setLoading(false)
    }, 450)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q, mode, s.settings.usdaKey])

  const add = (food: Food, mult: number, servingText: string) => {
    const scale = (v?: number) => (v === undefined ? undefined : Math.round(v * mult * 10) / 10)
    set((x) => ({
      ...x,
      foods: [...x.foods, {
        id: 'f_' + uid(), userId: x.meId, date, meal: activeMeal, name: food.brand ? `${food.name} (${food.brand})` : food.name, qty: Math.round(mult * 100) / 100, serving: servingText,
        kcal: Math.round(food.kcal * mult), p: Math.round(food.p * mult), c: Math.round(food.c * mult), f: Math.round(food.f * mult),
        micros: food.micros ? { fiber: scale(food.micros.fiber), sugar: scale(food.micros.sugar), satFat: scale(food.micros.satFat), sodium: scale(food.micros.sodium) } : undefined,
      }],
    }))
    onAdded(food.name)
  }

  const quickValid = name.trim() && kcal !== undefined && p !== undefined && c !== undefined && f !== undefined
  const quickAdd = () => {
    setTried(true)
    if (!quickValid) return
    const food: Food = { id: 'c_' + uid(), name: name.trim(), serving: serving.trim() || '1 serving', kcal: kcal!, p: p!, c: c!, f: f!, micros, source: 'custom' }
    if (saveIt) set((x) => ({ ...x, savedFoods: [...x.savedFoods, food] }))
    add(food, 1, serving.trim() || '1 serving')
    setName(''); setServing(''); setKcal(undefined); setP(undefined); setC(undefined); setF(undefined); setMicros({}); setTried(false)
    onClose()
  }

  const local = (mode === 'saved' ? s.savedFoods : FOODS).filter((x) => x.name.toLowerCase().includes(q.toLowerCase()))
  const req = (v: unknown) => (tried && (v === undefined || v === '') ? '!border-bad' : '')

  return (
    <Sheet open={!!meal} onClose={onClose} title={`Add to ${activeMeal}`}>
      <div className="space-y-3 sticky top-0 bg-[#0e1219] pb-2 z-10">
        <Segmented options={[{ v: 'search', label: 'Search' }, { v: 'saved', label: `Saved (${s.savedFoods.length})` }, { v: 'quick', label: 'Quick add' }]} value={mode} onChange={setMode} />
        {mode !== 'quick' && <Input autoFocus placeholder={mode === 'search' ? 'Search any food or brand…' : 'Search saved foods…'} value={q} onChange={(e) => setQ(e.target.value)} />}
      </div>

      {mode === 'quick' ? (
        <div className="space-y-4 pt-1">
          <div>
            <div className="text-xs font-bold text-mute mb-1.5">Food name <span className="text-bad">*</span></div>
            <Input placeholder="e.g. Mom's lasagna" value={name} onChange={(e) => setName(e.target.value)} className={req(name.trim())} />
          </div>
          <div>
            <div className="text-xs font-bold text-mute mb-1.5">Serving size <span className="font-normal">(optional)</span></div>
            <Input placeholder="e.g. 1 plate, 250 g" value={serving} onChange={(e) => setServing(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {([['Calories', 'kcal', kcal, setKcal], ['Protein', 'g', p, setP], ['Carbs', 'g', c, setC], ['Fat', 'g', f, setF]] as const).map(([l, u, v, fn]) => (
              <div key={l}>
                <div className="text-xs font-bold text-mute mb-1.5">{l} ({u}) <span className="text-bad">*</span></div>
                <NumField value={v} onCommit={fn} className={`!py-2.5 ${req(v)}`} />
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-line">
            <button onClick={() => setShowMicros(!showMicros)} className="w-full flex items-center justify-between px-3 py-3 text-sm font-semibold cursor-pointer">
              <span>More nutrients <span className="text-mute font-normal">(optional)</span></span>
              <span className={`transition ${showMicros ? 'rotate-180' : ''}`}><Icon name="minimize" size={16} /></span>
            </button>
            {showMicros && (
              <div className="grid grid-cols-2 gap-3 px-3 pb-3">
                {MICRO_FIELDS.map((m) => (
                  <div key={m.k}>
                    <div className="text-xs text-mute mb-1">{m.label} ({m.unit})</div>
                    <NumField value={micros[m.k]} onCommit={(v) => setMicros({ ...micros, [m.k]: v })} className="!py-2" />
                  </div>
                ))}
              </div>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={saveIt} onChange={(e) => setSaveIt(e.target.checked)} className="accent-[#4da3ff] h-4 w-4" />
            Save to my foods for next time
          </label>
          {tried && !quickValid && <div className="text-xs text-bad">Name, calories, protein, carbs and fat are required.</div>}
          <Btn size="lg" className="w-full" onClick={quickAdd}>Add {kcal ? `${kcal} kcal` : 'food'}</Btn>
        </div>
      ) : (
        <div className="space-y-4 mt-1">
          {local.length > 0 && (
            <div>
              {mode === 'search' && <Label>Common foods</Label>}
              <div className="divide-y divide-white/[.06] rounded-2xl surface overflow-hidden">
                {local.slice(0, q ? 20 : 12).map((x) => <FoodRow key={x.id} f={x} onAdd={add} />)}
              </div>
            </div>
          )}
          {mode === 'saved' && local.length === 0 && <div className="p-4 text-sm text-mute text-center">Tap the star on any food to save it here.</div>}
          {mode === 'search' && (
            <div>
              <Label>Food database</Label>
              {q.trim().length < 3 ? (
                <div className="text-sm text-mute py-3">Type 3+ letters to search thousands of foods and brands.</div>
              ) : loading ? (
                <div className="text-sm text-mute py-3 animate-pulse">Searching…</div>
              ) : (
                <>
                  {err && <div className="text-xs text-mute mb-2">{err}</div>}
                  {online.length > 0 ? (
                    <div className="divide-y divide-white/[.06] rounded-2xl surface overflow-hidden">
                      {online.map((x) => <FoodRow key={x.id} f={x} onAdd={add} />)}
                    </div>
                  ) : (
                    !err && <div className="text-sm text-mute py-3">No matches. Try different words or use Quick add.</div>
                  )}
                  <div className="text-[10px] text-mute mt-2">Data: USDA FoodData Central and Open Food Facts (ODbL). Crowdsourced values can be off; check the label.</div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}
