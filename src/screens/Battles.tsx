import { useEffect, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { useNav, Card, Btn, ScreenHeader, Label, Avatar, Confetti, Segmented, chartTooltip } from '../components/ui'
import { Icon } from '../components/Icon'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { BATTLE_META, battleActive, battleEnd, battleResult, battleScore, battleSeries, daysLeft, exName, sharedLifts } from '../lib/score'
import { battleStatus } from '../lib/actions'
import { TRASH_TALK, MAIN_LIFTS } from '../lib/data'
import { pickImage, readImage } from '../lib/image'
import { fmtDate, todayStr, uid } from '../lib/util'
import type { Battle, BattleType, State } from '../lib/types'

export function record(s: State, id = s.meId) {
  const r = { W: 0, L: 0, D: 0 }
  for (const b of s.battles) {
    if (b.a !== id && b.b !== id) continue
    const res = battleResult(s, b, id)
    if (res) r[res]++
  }
  return r
}

export default function Battles() {
  const { s } = useStore()
  const nav = useNav()
  const mine = s.battles.filter((b) => b.a === s.meId || b.b === s.meId)
  const active = mine.filter(battleActive)
  const past = mine.filter((b) => !battleActive(b)).sort((a, b) => (battleEnd(b) > battleEnd(a) ? 1 : -1))
  const r = record(s)
  const total = r.W + r.L + r.D
  return (
    <div>
      <ScreenHeader title="Battles" right={<Btn size="sm" onClick={() => nav.push({ kind: 'newBattle' })}>+ Challenge</Btn>} />
      <div className="px-5 pt-5 space-y-6 stagger">
        <div>
          <Label>Live ({active.length})</Label>
          <div className="space-y-2">
            {active.map((b) => <BattleRow key={b.id} b={b} />)}
            {!active.length && <Card className="text-center text-sm text-mute">No live battles. Pick a fight.</Card>}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label>Past results</Label>
            {total > 0 && <span className="text-xs text-mute -mt-2">Record {r.W}–{r.L}{r.D ? `–${r.D}` : ''}</span>}
          </div>
          <div className="space-y-2">
            {past.map((b) => <BattleRow key={b.id} b={b} />)}
          </div>
        </div>
      </div>
    </div>
  )
}

function BattleRow({ b }: { b: Battle }) {
  const { s } = useStore()
  const nav = useNav()
  const st = battleStatus(s, b)
  const opp = s.people[st.opp]
  const res = battleResult(s, b, s.meId)
  const live = battleActive(b)
  return (
    <Card onClick={() => nav.push({ kind: 'battle', id: b.id })} className="!p-3">
      <div className="flex items-center gap-3">
        <Avatar p={opp} size={42} />
        <div className="flex-1 min-w-0">
          <div className="text-[11px] text-mute font-bold uppercase tracking-wider truncate">
            {st.meta.name}{b.type === 'liftoff' ? ` · ${exName(s, b.liftId ?? 'bench')}` : ''}
          </div>
          <div className="font-black">vs {opp.name}</div>
          <div className="text-xs text-mute">{live ? st.text : `Ended ${fmtDate(battleEnd(b))} · ${b.weeks}w`}</div>
        </div>
        <div className="text-right">
          <div className="text-sm font-black num">
            <span className={st.diff >= 0 ? 'text-accent' : ''}>{st.fmt(st.mine)}</span>
            <span className="text-zinc-600"> – </span>
            <span className={st.diff < 0 ? 'text-white' : 'text-zinc-500'}>{st.fmt(st.theirs)}</span>
          </div>
          {res ? (
            <span className={`inline-block mt-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${res === 'W' ? 'bg-accent/15 text-accent' : 'bg-white/5 text-zinc-400'}`}>{res === 'W' ? 'WIN' : res === 'L' ? 'LOSS' : 'DRAW'}</span>
          ) : (
            <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-black text-accent"><span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />LIVE · {daysLeft(b)}d</span>
          )}
        </div>
      </div>
    </Card>
  )
}

export function BattleDetail({ id }: { id: string }) {
  const { s, set } = useStore()
  const nav = useNav()
  const b = s.battles.find((x) => x.id === id)
  const feedRef = useRef<HTMLDivElement>(null)
  const [typing, setTyping] = useState(false)
  const [draft, setDraft] = useState('')
  const [draftImg, setDraftImg] = useState<string | null>(null)
  useEffect(() => {
    const el = feedRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [b?.messages.length])
  if (!b) return null
  const me = s.meId
  const st = battleStatus(s, b)
  const opp = s.people[st.opp]
  const mePerson = s.people[me]
  const live = battleActive(b)
  const res = battleResult(s, b, me)
  const meIsA = b.a === me
  const series = b.type === 'prshowdown' ? [] : battleSeries(s, b).map((p) => ({ date: fmtDate(p.date), me: meIsA ? p.a : p.b, opp: meIsA ? p.b : p.a }))
  const sc = battleScore(s, b)
  const share = st.mine + st.theirs > 0 && st.mine >= 0 && st.theirs >= 0 ? st.mine / (st.mine + st.theirs) : st.diff > 0 ? 0.65 : st.diff < 0 ? 0.35 : 0.5
  const u = s.settings.unit

  const attach = async () => {
    const f = await pickImage()
    if (f) setDraftImg(await readImage(f, 720, 0.72).catch(() => null))
  }
  const submit = () => {
    if (!draft.trim() && !draftImg) return
    send(draft.trim(), draftImg ?? undefined)
    setDraft('')
    setDraftImg(null)
  }
  const send = (text: string, img?: string) => {
    set((x) => ({ ...x, battles: x.battles.map((y) => (y.id === id ? { ...y, messages: [...y.messages, { id: uid(), userId: me, text, img, ts: Date.now() }] } : y)) }))
    if (!live) return
    setTyping(true)
    setTimeout(() => {
      const pool = img && !text ? ['Okay that\'s actually clean 👀', 'Form check passed. Barely.', 'Lighting doing a lot of work there'] : TRASH_TALK
      const reply = pool[Math.floor(Math.random() * pool.length)]
      setTyping(false)
      set((x) => ({ ...x, battles: x.battles.map((y) => (y.id === id ? { ...y, messages: [...y.messages, { id: uid(), userId: st.opp, text: reply, ts: Date.now() }] } : y)) }))
    }, 1400 + Math.random() * 1400)
  }

  return (
    <div className="pb-8 relative">
      {res === 'W' && <Confetti n={40} />}
      <ScreenHeader title={st.meta.name} sub={b.type === 'liftoff' ? `${exName(s, b.liftId ?? 'bench')} · ${b.liftMetric === 'ratio' ? 'best ratio to body weight' : 'biggest % improvement'}` : st.meta.desc} onBack={nav.pop} />

      {/* VS */}
      <div className="mx-5 mt-5 mb-5 rounded-[28px] surface-hero px-4 py-6 grid grid-cols-[1fr_auto_1fr] items-center">
        <div className="flex flex-col items-center animate-vsin-l">
          <Avatar p={mePerson} size={72} ring={st.diff >= 0} />
          <div className="mt-2 text-sm font-semibold text-mute">You</div>
          <div className={`text-5xl font-black italic num leading-none mt-1 ${st.diff >= 0 ? 'text-gradient' : ''}`}>{st.fmt(st.mine)}</div>
        </div>
        <div className="grid place-items-center h-11 w-11 rounded-full bg-white/[.06] border border-white/15 text-sm font-black italic text-zinc-200 animate-pop">VS</div>
        <div className="flex flex-col items-center animate-vsin-r">
          <Avatar p={opp} size={72} ring={st.diff < 0} />
          <div className="mt-2 text-sm font-semibold text-mute">{opp.name}</div>
          <div className={`text-5xl font-black italic num leading-none mt-1 ${st.diff < 0 ? 'text-white' : 'text-zinc-400'}`}>{st.fmt(st.theirs)}</div>
        </div>
      </div>

      <div className="px-5 space-y-5">
        <div>
          <div className="h-2 rounded-full bg-zinc-700 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-[#3b8ef0] to-[#8ccaff] transition-all duration-1000" style={{ width: `${Math.max(4, Math.min(96, share * 100))}%` }} />
          </div>
          <div className="flex justify-between text-xs mt-2">
            <span className="text-mute">{fmtDate(b.startDate)} – {fmtDate(battleEnd(b))}</span>
            {live ? <span className="font-semibold text-accent">{daysLeft(b)} days left</span> : <span className="text-mute">Final</span>}
          </div>
        </div>

        {res && (
          <div className={`rounded-2xl p-4 text-center animate-pop ${res === 'W' ? 'btn-primary' : 'bg-card border border-line'}`}>
            <div className="text-2xl font-black italic uppercase">{res === 'W' ? 'Victory' : res === 'L' ? 'Defeat' : 'Draw'}</div>
            <div className="text-sm opacity-80">{res === 'W' ? `You beat ${opp.name}.` : res === 'L' ? 'Run it back.' : 'Dead even.'}</div>
          </div>
        )}
        {!live && <Btn variant="dark" className="w-full" onClick={() => { nav.pop(); nav.push({ kind: 'newBattle', opponentId: opp.id }) }}>Rematch</Btn>}

        {b.type === 'prshowdown' ? (
          <Card>
            <Label>Lift by lift (× body weight)</Label>
            <div className="space-y-3">
              {(sc.rows ?? []).map((r) => {
                const mineV = meIsA ? r.a : r.b
                const theirV = meIsA ? r.b : r.a
                const max = Math.max(mineV, theirV)
                return (
                  <div key={r.exId}>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span className={mineV >= theirV ? 'text-accent' : 'text-mute'}>{mineV.toFixed(2)}×</span>
                      <span>{exName(s, r.exId)}</span>
                      <span className={theirV > mineV ? 'text-white' : 'text-mute'}>{theirV.toFixed(2)}×</span>
                    </div>
                    <div className="flex gap-1 h-1.5">
                      <div className="flex-1 flex justify-end bg-zinc-800 rounded-l-full overflow-hidden"><div className="bg-accent h-full" style={{ width: `${(mineV / max) * 100}%` }} /></div>
                      <div className="flex-1 bg-zinc-800 rounded-r-full overflow-hidden"><div className="bg-zinc-400 h-full" style={{ width: `${(theirV / max) * 100}%` }} /></div>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        ) : (
          <Card>
            <Label>{b.type === 'lockedin' ? 'Locked-In Score, daily' : b.type === 'consistency' ? 'Workouts completed' : b.liftMetric === 'ratio' ? `Best ${exName(s, b.liftId ?? '')} ÷ body weight` : `${exName(s, b.liftId ?? '')} change (%)`}</Label>
            <div className="h-44 -ml-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series}>
                  <CartesianGrid stroke="#1c2330" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: '#6b7689', fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis tick={{ fill: '#6b7689', fontSize: 10 }} tickLine={false} axisLine={false} width={34} domain={['auto', 'auto']} />
                  <Tooltip {...chartTooltip} />
                  <Line name="You" type={b.type === 'consistency' ? 'stepAfter' : 'monotone'} dataKey="me" stroke="#4da3ff" strokeWidth={2.5} dot={false} />
                  <Line name={opp.name} type={b.type === 'consistency' ? 'stepAfter' : 'monotone'} dataKey="opp" stroke="#8b9bb4" strokeWidth={2} dot={false} strokeDasharray="5 4" />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="flex gap-4 text-xs text-mute">
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-accent" />You</span>
              <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-foe" />{opp.name}</span>
            </div>
          </Card>
        )}

        {/* chat */}
        <Card className="!p-0 overflow-hidden">
          <div className="px-4 pt-4"><Label>Chat</Label></div>
          <div ref={feedRef} className="px-4 space-y-2.5 max-h-80 overflow-y-auto no-scrollbar pb-3">
            {b.messages.length === 0 && <div className="text-sm text-mute text-center py-4">No messages yet.</div>}
            {b.messages.map((m) => {
              const mine = m.userId === me
              const p = s.people[m.userId]
              return (
                <div key={m.id} className={`flex items-end gap-2 animate-slideup ${mine ? 'flex-row-reverse' : ''}`}>
                  <Avatar p={p} size={26} />
                  <div className={`max-w-[75%] rounded-2xl overflow-hidden text-sm ${mine ? 'btn-primary rounded-br-sm' : 'bg-card2 rounded-bl-sm'}`}>
                    {m.img && <img src={m.img} alt="Shared photo" className="w-full max-h-64 object-cover" />}
                    {m.text && <div className="px-3 py-2">{m.text}</div>}
                  </div>
                </div>
              )
            })}
            {typing && (
              <div className="flex items-end gap-2">
                <Avatar p={opp} size={26} />
                <div className="rounded-2xl px-3 py-2 bg-card2 text-sm text-mute animate-pulse">typing…</div>
              </div>
            )}
          </div>
          {draftImg && (
            <div className="px-4 pb-2 flex items-center gap-2">
              <img src={draftImg} alt="Attachment preview" className="h-14 w-14 rounded-lg object-cover" />
              <button className="text-xs text-mute cursor-pointer" onClick={() => setDraftImg(null)}>Remove</button>
            </div>
          )}
          <div className="border-t border-line flex items-center gap-2 p-2">
            <button onClick={attach} className="h-10 w-10 rounded-xl grid place-items-center text-zinc-400 hover:text-white hover:bg-card2 cursor-pointer" aria-label="Attach a photo">
              <Icon name="image" size={20} />
            </button>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder={`Message ${opp.name}…`}
              maxLength={280}
              className="flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-600"
            />
            <button onClick={submit} disabled={!draft.trim() && !draftImg} className="h-10 w-10 rounded-xl btn-primary grid place-items-center disabled:opacity-30 cursor-pointer" aria-label="Send">
              <Icon name="send" size={17} />
            </button>
          </div>
        </Card>
      </div>
    </div>
  )
}

export function NewBattle({ opponentId }: { opponentId?: string }) {
  const { s, set, toast } = useStore()
  const nav = useNav()
  const [opp, setOpp] = useState<string | undefined>(opponentId)
  const [type, setType] = useState<BattleType>('lockedin')
  const [weeks, setWeeks] = useState<'1' | '2' | '4'>('2')
  const [lift, setLift] = useState('bench')
  const [metric, setMetric] = useState<'pct' | 'ratio'>('pct')
  const lifts = opp ? Array.from(new Set([...MAIN_LIFTS, ...sharedLifts(s, s.meId, opp)])) : MAIN_LIFTS

  const create = () => {
    if (!opp) return
    const b: Battle = {
      id: 'b_' + uid(), type, a: s.meId, b: opp, startDate: todayStr(), weeks: Number(weeks),
      ...(type === 'liftoff' ? { liftId: lift, liftMetric: metric } : {}),
      messages: [{ id: uid(), userId: opp, text: 'Challenge accepted. 😤', ts: Date.now() }],
    }
    set((x) => ({ ...x, battles: [b, ...x.battles] }))
    toast(`${s.people[opp].name} accepted! ⚔️`)
    nav.pop()
    nav.push({ kind: 'battle', id: b.id })
  }

  return (
    <div className="pb-10">
      <ScreenHeader title="New battle" sub="Pick your opponent and your weapon" onBack={nav.pop} />
      <div className="px-4 pt-4 space-y-5">
        <div>
          <Label>Opponent</Label>
          <div className="grid grid-cols-5 gap-2">
            {s.friendIds.map((id) => {
              const p = s.people[id]
              return (
                <button key={id} onClick={() => setOpp(id)} className={`flex flex-col items-center gap-1 rounded-2xl py-2 border transition cursor-pointer ${opp === id ? 'border-accent bg-accent/10' : 'border-transparent'}`}>
                  <Avatar p={p} size={44} ring={opp === id} />
                  <span className="text-[11px] font-bold truncate w-full text-center">{p.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <Label>Battle type</Label>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(BATTLE_META) as BattleType[]).map((t) => (
              <button key={t} onClick={() => setType(t)} className={`text-left rounded-2xl p-3 border transition cursor-pointer ${type === t ? 'border-accent bg-accent/10' : 'border-line bg-card'}`}>
                <div className="font-black text-sm">{BATTLE_META[t].name}</div>
                <div className="text-[11px] text-mute leading-tight mt-0.5">{BATTLE_META[t].desc}</div>
              </button>
            ))}
          </div>
        </div>

        {type === 'liftoff' && (
          <div className="space-y-3 animate-fadein">
            <div>
              <Label>Lift</Label>
              <div className="flex flex-wrap gap-2">
                {lifts.map((l) => (
                  <button key={l} onClick={() => setLift(l)} className={`rounded-full px-3 py-1.5 text-xs font-bold border cursor-pointer ${lift === l ? 'btn-primary border-accent' : 'border-line bg-card'}`}>{exName(s, l)}</button>
                ))}
              </div>
            </div>
            <div>
              <Label>Win condition</Label>
              <Segmented options={[{ v: 'pct', label: 'Biggest % gain' }, { v: 'ratio', label: 'Best × body weight' }]} value={metric} onChange={setMetric} />
            </div>
          </div>
        )}

        <div>
          <Label>Duration</Label>
          <Segmented options={[{ v: '1', label: '1 week' }, { v: '2', label: '2 weeks' }, { v: '4', label: '4 weeks' }]} value={weeks} onChange={setWeeks} />
        </div>

        <Btn size="lg" className="w-full uppercase italic font-black text-lg" disabled={!opp} onClick={create}>
          {opp ? `Challenge ${s.people[opp].name}` : 'Pick an opponent'}
        </Btn>
        <div className="flex items-start gap-2 text-[11px] text-mute">
          <Icon name="info" size={14} className="shrink-0 mt-0.5" />
          Strength comparisons use ratios to body weight, so a 60 kg lifter can beat a 100 kg lifter.
        </div>
      </div>
    </div>
  )
}
