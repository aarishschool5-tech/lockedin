import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { createGroup, joinGroup, leaveGroup } from '../lib/cloud'
import { useNav, Card, Btn, ScreenHeader, Label, Avatar, Chips, Sheet, Input, Segmented } from '../components/ui'
import { Icon } from '../components/Icon'
import { computeScore, weeklyScores, dotsScore, consistencyPct, improvementPct, missedThisWeek, userWorkouts, workoutVolume, detectPRs, exName, streak, prBoard, weightOn, scoreChange } from '../lib/score'
import { REACTIONS, MAIN_LIFTS } from '../lib/data'
import { addDays, todayStr, fmtVol, fmtW, uid, avg, relDay } from '../lib/util'
import type { State } from '../lib/types'
import { record } from './Battles'

type Board = 'week' | 'all' | 'strong' | 'consistent' | 'improved'
const BOARDS: { v: Board; label: string; unit: string }[] = [
  { v: 'week', label: 'This Week', unit: 'score' },
  { v: 'all', label: 'All Time', unit: 'avg score' },
  { v: 'strong', label: 'Strongest', unit: 'DOTS' },
  { v: 'consistent', label: 'Most Consistent', unit: '% sessions' },
  { v: 'improved', label: 'Most Improved', unit: '% e1RM' },
]

function boardValue(s: State, id: string, b: Board) {
  switch (b) {
    case 'week': return computeScore(s, id).total
    case 'all': return avg(weeklyScores(s, id, 8).map((x) => x.score))
    case 'strong': return dotsScore(s, id)
    case 'consistent': return consistencyPct(s, id)
    case 'improved': return improvementPct(s, id)
  }
}
const fmtBoard = (v: number, b: Board) => (b === 'improved' ? `${v >= 0 ? '+' : ''}${v.toFixed(1)}%` : b === 'consistent' ? `${Math.round(v)}%` : b === 'all' ? v.toFixed(1) : String(Math.round(v)))

export default function Squad() {
  const { s, set, toast, mode: acct, refresh } = useStore()
  const nav = useNav()
  const [gid, setGid] = useState<string | undefined>(s.groups[0]?.id)
  const [board, setBoard] = useState<Board>('week')
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null)
  const g = s.groups.find((x) => x.id === gid) ?? s.groups[0]

  const rows = useMemo(
    () => (g ? g.memberIds.map((id) => ({ id, v: boardValue(s, id, board) })).sort((a, b) => b.v - a.v) : []),
    [s, g, board],
  )
  const weekLeader = useMemo(() => (g ? [...g.memberIds].sort((a, b) => computeScore(s, b).total - computeScore(s, a).total)[0] : null), [s, g])

  return (
    <div>
      <ScreenHeader title="Squad" sub={g ? `${g.emoji} ${g.name} · ${g.memberIds.length} members` : 'No group yet'} right={<Btn size="sm" variant="dark" onClick={() => setSheet('create')}>+ Group</Btn>} />
      <div className="px-5 pt-5 space-y-5">
        <Chips options={[...s.groups.map((x) => ({ v: x.id, label: `${x.emoji} ${x.name}` })), { v: '__join', label: '+ Join with code' }]} value={g?.id ?? ''} onChange={(v) => (v === '__join' ? setSheet('join') : setGid(v))} />

        {!g && (
          <Card className="text-center">
            <div className="font-bold">No squad yet</div>
            <div className="text-sm text-mute mt-1">Make one for your gym crew or roommates, or join with an invite code.</div>
            <div className="mt-3 flex gap-2 justify-center">
              <Btn onClick={() => setSheet('create')}>Create squad</Btn>
              <Btn variant="dark" onClick={() => setSheet('join')}>Join with code</Btn>
            </div>
          </Card>
        )}
        {g?.code && (
          <div className="rounded-2xl surface px-4 py-3 flex items-center gap-3">
            <div className="flex-1">
              <div className="text-xs text-mute">Invite code</div>
              <div className="text-xl font-black tracking-[.25em] num">{g.code}</div>
            </div>
            <Btn size="sm" variant="dark" onClick={async () => {
              const text = `Join my LockedIn squad "${g.name}" with code ${g.code}\n${window.location.origin + window.location.pathname}`
              try { if (navigator.share) await navigator.share({ title: 'LockedIn squad', text }); else { await navigator.clipboard.writeText(text); toast('Invite copied') } } catch { /* cancelled */ }
            }}>Share</Btn>
            {acct.kind === 'account' && (
              <Btn size="sm" variant="ghost" onClick={async () => { await leaveGroup(acct.uid, g.id).catch(() => toast('Could not leave')); await refresh(); setGid(undefined) }}>Leave</Btn>
            )}
          </div>
        )}
        {g && (
          <>
            {/* podium */}
            <div className="flex items-end justify-center gap-2 pt-2">
              {[1, 0, 2].map((rank) => {
                const r = rows[rank]
                if (!r) return <div key={rank} className="flex-1" />
                const p = s.people[r.id]
                const h = rank === 0 ? 'h-24' : rank === 1 ? 'h-16' : 'h-12'
                return (
                  <button key={r.id} onClick={() => r.id !== s.meId && nav.push({ kind: 'person', id: r.id })} className="flex-1 flex flex-col items-center cursor-pointer animate-slideup" style={{ animationDelay: `${rank * 90}ms`, animationFillMode: 'backwards' }}>
                    {rank === 0 && <span className="text-accent mb-1 animate-pop"><Icon name="trophy" size={22} /></span>}
                    <Avatar p={p} size={rank === 0 ? 60 : 48} ring={rank === 0} />
                    <div className="text-xs font-black mt-1 truncate max-w-full">{p.name}</div>
                    <div className="text-sm font-black num text-accent">{fmtBoard(r.v, board)}</div>
                    <div className={`w-full mt-1 rounded-t-xl ${h} grid place-items-start justify-center pt-1 ${rank === 0 ? 'btn-primary' : 'bg-white/[.05] border border-white/10 text-zinc-400'}`}>
                      <span className="text-xl font-black italic">{rank + 1}</span>
                    </div>
                  </button>
                )
              })}
            </div>

            <Chips options={BOARDS.map((b) => ({ v: b.v, label: b.label }))} value={board} onChange={setBoard} />

            <div className="rounded-3xl surface overflow-hidden divide-y divide-white/[.06]">
              {rows.map((r, i) => {
                const p = s.people[r.id]
                const isMe = r.id === s.meId
                const missed = missedThisWeek(s, r.id)
                const d = board === 'week' ? scoreChange(s, r.id) : null
                return (
                  <button key={r.id} onClick={() => !isMe && nav.push({ kind: 'person', id: r.id })} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left cursor-pointer ${isMe ? 'bg-accent/10' : 'hover:bg-white/[.04]'}`}>
                    <span className={`w-5 text-center font-black italic ${i === 0 ? 'text-accent' : 'text-zinc-500'}`}>{i + 1}</span>
                    <Avatar p={p} size={36} />
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-sm flex items-center gap-1.5 flex-wrap">
                        {isMe ? 'You' : p.name}
                        {r.id === weekLeader && <span className="text-[9px] font-black rounded-full btn-primary px-1.5 py-0.5">MOST LOCKED IN</span>}
                        {missed >= 2 && <span className="text-[9px] font-black rounded-full bg-foe/20 text-foe px-1.5 py-0.5">SLACKING</span>}
                      </div>
                       <div className="text-xs text-mute">{streak(s, r.id)}-day streak · {missed ? `${missed} missed this week` : 'no misses'}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-black num">{fmtBoard(r.v, board)}</div>
                      {d !== null ? (
                        <div className={`text-[10px] font-bold num ${d >= 0 ? 'text-accent' : 'text-foe'}`}>{d >= 0 ? '▲' : '▼'} {Math.abs(d)}</div>
                      ) : (
                        <div className="text-[10px] text-mute">{BOARDS.find((b) => b.v === board)!.unit}</div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
            {board === 'strong' && <div className="text-[11px] text-mute -mt-2">DOTS adjusts squat + bench + deadlift for body weight and sex, so bigger lifters don't win by default.</div>}

            <Feed memberIds={g.memberIds} />
          </>
        )}
      </div>

      <GroupSheet mode={sheet} onClose={() => setSheet(null)} onCreated={(id) => { setGid(id); setSheet(null) }} />
    </div>
  )
}

function GroupSheet({ mode, onClose, onCreated }: { mode: 'create' | 'join' | null; onClose: () => void; onCreated: (id: string) => void }) {
  const { s, set, toast, mode: acct, refresh } = useStore()
  const cloud = acct.kind === 'account'
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('🔥')
  const [members, setMembers] = useState<string[]>([])
  const [code, setCode] = useState('')
  const create = async () => {
    if (cloud) {
      setBusy(true)
      try {
        const g = await createGroup(acct.uid, name.trim(), emoji)
        toast(`${emoji} ${name} created. Invite code: ${g.code}`)
        setName(''); setMembers([])
        await refresh()
        onCreated(g.id)
      } catch { toast('Could not create the squad') } finally { setBusy(false) }
      return
    }
    const id = 'g_' + uid()
    set((x) => ({ ...x, groups: [...x.groups, { id, name: name.trim(), emoji, memberIds: [x.meId, ...members] }] }))
    toast(`${emoji} ${name} created`)
    setName(''); setMembers([])
    onCreated(id)
  }
  const join = async () => {
    if (cloud) {
      setBusy(true)
      try {
        const gid = await joinGroup(code)
        toast('Joined the squad')
        setCode('')
        await refresh()
        onCreated(gid)
      } catch (e) { toast(/No squad/.test((e as Error).message) ? 'No squad with that code' : 'Could not join') } finally { setBusy(false) }
      return
    }
    const id = 'g_' + uid()
    const pool = s.friendIds.filter(() => Math.random() > 0.35)
    set((x) => ({ ...x, groups: [...x.groups, { id, name: `Crew ${code.toUpperCase()}`, emoji: '⚡', memberIds: [x.meId, ...(pool.length ? pool : x.friendIds.slice(0, 2))] }] }))
    toast(`Joined Crew ${code.toUpperCase()}`)
    setCode('')
    onCreated(id)
  }
  return (
    <Sheet open={!!mode} onClose={onClose} title={mode === 'join' ? 'Join a group' : 'Create a group'}>
      {mode === 'join' ? (
        <div className="space-y-3 pt-2">
          <div className="text-sm text-mute">{cloud ? 'Enter the 6-character invite code a squad member shared with you.' : 'Enter an invite code from a friend (any code works in the demo).'}</div>
          <Input placeholder="e.g. IRON42" value={code} onChange={(e) => setCode(e.target.value)} className="!text-lg uppercase tracking-widest text-center font-black" />
          <Btn className="w-full" disabled={code.length < (cloud ? 6 : 3) || busy} onClick={() => void join()}>{busy ? 'Joining…' : 'Join'}</Btn>
        </div>
      ) : (
        <div className="space-y-4 pt-2">
          <div className="flex gap-2">
            <select value={emoji} onChange={(e) => setEmoji(e.target.value)} className="rounded-xl bg-card2 border border-line px-2 text-xl">
              {['🔥', '🏋️', '🏠', '💀', '⚡', '🦍', '🐺', '🎯'].map((e) => <option key={e}>{e}</option>)}
            </select>
            <Input placeholder="Group name (e.g. 6AM Club)" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {cloud ? (
            <div className="text-sm text-mute">You'll get an invite code to share. Anyone with it can join.</div>
          ) : (
          <div>
            <Label>Add friends</Label>
            <div className="space-y-1.5">
              {s.friendIds.map((id) => {
                const p = s.people[id]
                const on = members.includes(id)
                return (
                  <button key={id} onClick={() => setMembers((m) => (on ? m.filter((x) => x !== id) : [...m, id]))} className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 border cursor-pointer ${on ? 'border-accent bg-accent/10' : 'border-line bg-card'}`}>
                    <Avatar p={p} size={32} />
                    <span className="flex-1 text-left text-sm font-bold">{p.name}</span>
                    {on && <Icon name="check" className="text-accent" />}
                  </button>
                )
              })}
            </div>
          </div>
          )}
          <Btn className="w-full" disabled={!name.trim() || busy} onClick={() => void create()}>{busy ? 'Creating…' : 'Create group'}</Btn>
        </div>
      )}
    </Sheet>
  )
}

function hash(str: string) {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0
  return Math.abs(h)
}

function Feed({ memberIds }: { memberIds: string[] }) {
  const { s, set } = useStore()
  const nav = useNav()
  const u = s.settings.unit
  const since = addDays(todayStr(), -6)
  const items = useMemo(() => {
    const out: { id: string; userId: string; ts: number; date: string; kind: 'workout' | 'pr'; text: string; sub: string; workoutId: string }[] = []
    for (const id of memberIds) {
      for (const w of userWorkouts(s, id)) {
        if (w.date < since) continue
        out.push({ id: w.id, userId: id, ts: w.startedAt, date: w.date, kind: 'workout', text: `finished ${w.name}`, sub: `${fmtVol(workoutVolume(w), u)} · ${w.durationMin} min · ${w.exercises.length} exercises`, workoutId: w.id })
        for (const pr of detectPRs(s, w)) {
          out.push({ id: `${w.id}_${pr.exId}`, userId: id, ts: w.startedAt + 1, date: w.date, kind: 'pr', text: `hit a ${exName(s, pr.exId)} PR`, sub: `${fmtW(pr.w, u)} × ${pr.r} · e1RM ${fmtW(pr.e1rm, u)}`, workoutId: w.id })
        }
      }
    }
    return out.sort((a, b) => b.ts - a.ts).slice(0, 25)
  }, [s, memberIds, since, u])

  const toggle = (fid: string, emoji: string) =>
    set((x) => {
      const cur = x.reactions[fid]?.[emoji] ?? []
      const has = cur.includes(x.meId)
      return { ...x, reactions: { ...x.reactions, [fid]: { ...(x.reactions[fid] ?? {}), [emoji]: has ? cur.filter((y) => y !== x.meId) : [...cur, x.meId] } } }
    })

  return (
    <div>
      <Label>Activity</Label>
      <div className="space-y-2">
        {items.map((it) => {
          const p = s.people[it.userId]
          const h = hash(it.id)
          const seeded: Record<string, number> = { [REACTIONS[h % 6]]: 1 + (h % 3), [REACTIONS[(h >> 3) % 6]]: (h >> 5) % 2 }
          if (it.kind === 'pr') seeded['🔥'] = (seeded['🔥'] ?? 0) + 2
          return (
            <Card key={it.id} className={`!p-3 ${it.kind === 'pr' ? 'border-accent/40 bg-gradient-to-br from-accent/10 to-card' : ''}`}>
              <button className="flex items-start gap-3 w-full text-left cursor-pointer" onClick={() => nav.push({ kind: 'workoutDetail', id: it.workoutId })}>
                <Avatar p={p} size={36} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm">
                    <b>{it.userId === s.meId ? 'You' : p.name}</b> {it.text} {it.kind === 'pr' ? '🏆' : '💪'}
                  </div>
                  <div className="text-xs text-mute">{it.sub}</div>
                </div>
                <span className="text-[10px] text-mute whitespace-nowrap">{relDay(it.date)}</span>
              </button>
              <div className="flex gap-1.5 mt-2 ml-12 flex-wrap">
                {REACTIONS.map((r) => {
                  const mine = s.reactions[it.id]?.[r]?.includes(s.meId) ?? false
                  const n = (seeded[r] ?? 0) + (mine ? 1 : 0)
                  if (!n && !mine) return (
                    <button key={r} onClick={() => toggle(it.id, r)} className="rounded-full px-2 py-0.5 text-sm opacity-30 hover:opacity-100 active:scale-125 transition cursor-pointer">{r}</button>
                  )
                  return (
                    <button key={r} onClick={() => toggle(it.id, r)} className={`rounded-full px-2 py-0.5 text-xs font-bold border active:scale-125 transition cursor-pointer ${mine ? 'border-accent bg-accent/15 text-accent' : 'border-line bg-card2'}`}>
                      {r} {n}
                    </button>
                  )
                })}
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

export function PersonView({ id }: { id: string }) {
  const { s } = useStore()
  const nav = useNav()
  const p = s.people[id]
  const sc = computeScore(s, id)
  const u = s.settings.unit
  const prs = prBoard(s, id).filter((x) => MAIN_LIFTS.includes(x.exId))
  const bw = weightOn(s, id)
  const rec = record(s, id)
  const [tab, setTab] = useState<'lifts' | 'recent'>('lifts')
  return (
    <div className="pb-10">
      <ScreenHeader title={p.name} sub={p.handle} onBack={nav.pop} />
      <div className="px-4 pt-5 space-y-4">
        <div className="flex items-center gap-4">
          <Avatar p={p} size={80} ring />
          <div className="flex-1">
            <div className="text-sm text-zinc-300 italic">"{p.tagline}"</div>
            <div className="flex gap-4 mt-2">
              <div><div className="text-3xl font-black italic num text-accent">{sc.total}</div><div className="text-[10px] text-mute uppercase">Score</div></div>
              <div><div className="text-3xl font-black italic num">🔥{streak(s, id)}</div><div className="text-[10px] text-mute uppercase">Streak</div></div>
              <div><div className="text-3xl font-black italic num">{rec.W}-{rec.L}</div><div className="text-[10px] text-mute uppercase">Record</div></div>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Btn variant="foe" className="uppercase italic font-black" onClick={() => nav.push({ kind: 'newBattle', opponentId: id })}>Challenge ⚔️</Btn>
          <Btn variant="dark" onClick={() => nav.push({ kind: 'scoreInfo', userId: id })}>Score breakdown</Btn>
        </div>
        <Segmented options={[{ v: 'lifts', label: 'Big lifts' }, { v: 'recent', label: 'Recent workouts' }]} value={tab} onChange={setTab} />
        {tab === 'lifts' ? (
          <div className="grid grid-cols-2 gap-2">
            {prs.map((pr) => (
              <Card key={pr.exId} className="!p-3">
                <div className="text-[11px] text-mute font-bold uppercase">{exName(s, pr.exId)}</div>
                <div className="text-2xl font-black italic num">{fmtW(pr.e1rm, u)}</div>
                <div className="text-[11px] text-zinc-400">{(pr.e1rm / bw).toFixed(2)}× body weight</div>
              </Card>
            ))}
            <Card className="!p-3 col-span-2 flex justify-between items-center">
              <span className="text-sm text-mute">Body weight</span>
              <span className="font-black">{fmtW(bw, u)}</span>
            </Card>
          </div>
        ) : (
          <div className="space-y-2">
            {[...userWorkouts(s, id)].reverse().slice(0, 8).map((w) => (
              <Card key={w.id} className="!p-3 flex justify-between" onClick={() => nav.push({ kind: 'workoutDetail', id: w.id })}>
                <div>
                  <div className="font-bold">{w.name}</div>
                  <div className="text-xs text-mute">{relDay(w.date)} · {w.durationMin} min</div>
                </div>
                <div className="text-sm font-black num">{fmtVol(workoutVolume(w), u)}</div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
