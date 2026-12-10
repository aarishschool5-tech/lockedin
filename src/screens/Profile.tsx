import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { useNav, Card, Btn, ScreenHeader, Label, Avatar, Input, Sheet } from '../components/ui'
import { Icon } from '../components/Icon'
import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { AVATARS, MOCK_DISCOVER } from '../lib/data'
import { weightOn, targetsFor, computeScore } from '../lib/score'
import { roundW, fromDisp } from '../lib/util'
import { pickImage } from '../lib/image'
import { PhotoCropper } from '../components/PhotoCropper'
import type { Person } from '../lib/types'
import { acceptRequest, listRequests, removeFriendship, searchUsers, sendRequest, type FriendRequest } from '../lib/cloud'

export default function Profile() {
  const { s, set, toast } = useStore()
  const nav = useNav()
  const me = s.people[s.meId]
  const [addOpen, setAddOpen] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const updMe = (patch: Partial<Person>) => set((x) => ({ ...x, people: { ...x.people, [x.meId]: { ...x.people[x.meId], ...patch } } }))

  const [cropFile, setCropFile] = useState<File | null>(null)
  const upload = async () => {
    const f = await pickImage()
    if (f) setCropFile(f)
  }
  const cropped = (url: string | null) => {
    setCropFile(null)
    if (!url) return
    updMe({ photo: url })
    toast('Profile photo updated')
  }

  return (
    <div className="pb-12">
      <ScreenHeader title="Profile" onBack={nav.pop} right={<button onClick={() => nav.push({ kind: 'settings' })} className="p-1.5 rounded-lg hover:bg-card2 cursor-pointer" aria-label="Settings"><Icon name="gear" /></button>} />
      <div className="px-5 pt-6 space-y-6">
        <div className="flex flex-col items-center">
          <button onClick={upload} className="relative cursor-pointer group" aria-label="Change profile photo">
            <Avatar p={me} size={104} ring />
            <span className="absolute bottom-0 right-0 h-9 w-9 rounded-full btn-primary grid place-items-center border-4 border-ink group-active:scale-90 transition">
              <Icon name="camera" size={16} stroke={2.4} />
            </span>
          </button>
          <div className="flex gap-4 mt-3 text-xs font-semibold">
            <button className="text-accent cursor-pointer" onClick={upload}>{me.photo ? 'Change photo' : 'Upload photo'}</button>
            {me.photo && <button className="text-mute cursor-pointer" onClick={() => updMe({ photo: undefined })}>Remove</button>}
            {!me.photo && <button className="text-mute cursor-pointer" onClick={() => setEmojiOpen(!emojiOpen)}>Pick emoji</button>}
          </div>
          {emojiOpen && !me.photo && (
            <div className="flex gap-1.5 mt-3 flex-wrap justify-center animate-fadein">
              {AVATARS.map((a) => (
                <button key={a} onClick={() => updMe({ avatar: a })} className={`h-10 w-10 rounded-full text-xl cursor-pointer ${me.avatar === a ? 'bg-accent/25 ring-2 ring-accent' : 'bg-card2'}`}>{a}</button>
              ))}
            </div>
          )}
          <input value={me.name} onChange={(e) => updMe({ name: e.target.value })} onBlur={(e) => !e.target.value.trim() && updMe({ name: 'You' })} className="mt-4 bg-transparent text-center text-2xl font-black outline-none border-b border-transparent focus:border-line w-full" />
          <div className="text-sm text-mute">{me.handle} · Score {computeScore(s, s.meId).total}</div>
        </div>

        <TargetDashboard />

        <div>
          <div className="flex items-center justify-between">
            <Label>Friends ({s.friendIds.length})</Label>
            <button className="text-xs text-accent font-bold -mt-2 cursor-pointer" onClick={() => setAddOpen(true)}>+ Add friend</button>
          </div>
          <Requests />
          {s.friendIds.length === 0 && (
            <Card className="text-center">
              <div className="font-bold">No friends yet</div>
              <div className="text-sm text-mute mt-1">Add friends by username to battle them and see their progress.</div>
              <Btn className="mt-3" onClick={() => setAddOpen(true)}>Find friends</Btn>
            </Card>
          )}
          <div className={`rounded-3xl surface overflow-hidden divide-y divide-white/[.06] ${s.friendIds.length ? '' : 'hidden'}`}>
            {s.friendIds.map((id) => {
              const p = s.people[id]
              return (
                <button key={id} onClick={() => nav.push({ kind: 'person', id })} className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[.04] text-left cursor-pointer">
                  <Avatar p={p} size={38} />
                  <div className="flex-1">
                    <div className="font-bold text-sm">{p.name}</div>
                    <div className="text-xs text-mute">{p.handle}</div>
                  </div>
                  <span className="font-black num">{computeScore(s, id).total}</span>
                  <Icon name="right" size={16} className="text-zinc-600" />
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <AddFriend open={addOpen} onClose={() => setAddOpen(false)} />
      {cropFile && <PhotoCropper file={cropFile} onDone={cropped} />}
    </div>
  )
}

const ACT_LABEL: Record<string, string> = { '1.2': 'Not very active', '1.375': 'Lightly active', '1.55': 'Active', '1.725': 'Very active' }
const MACRO_COLORS = ['#4da3ff', '#9dd0ff', '#2563eb']

/** MyFitnessPal-style daily target card */
export function TargetDashboard() {
  const { s } = useStore()
  const nav = useNav()
  const me = s.people[s.meId]
  const u = s.settings.unit
  const t = targetsFor(s, s.meId)
  const bw = weightOn(s, s.meId)
  const macros = [
    { name: 'Protein', g: t.protein, kcal: t.protein * 4 },
    { name: 'Carbs', g: t.carbs, kcal: t.carbs * 4 },
    { name: 'Fat', g: t.fat, kcal: t.fat * 9 },
  ]
  const total = macros.reduce((a, m) => a + m.kcal, 0)
  const goalLabel = me.goal === 'cut' ? 'Lose weight' : me.goal === 'bulk' ? 'Gain weight' : 'Maintain'
  const rateKg = Math.abs(t.rate)
  const rateTxt = u === 'lb' ? `${+(rateKg * 2.20462).toFixed(2)} lb` : `${+rateKg.toFixed(2)} kg`
  const weeks = rateKg ? Math.round(Math.abs(me.goalWeightKg - bw) / rateKg) : 0

  return (
    <Card className="!p-0 overflow-hidden relative">
      <button onClick={() => nav.push({ kind: 'bodyGoal' })} className="absolute top-3 right-3 h-8 rounded-full bg-card2 border border-line px-3 text-xs font-semibold text-zinc-300 flex items-center gap-1.5 hover:text-white cursor-pointer" aria-label="Edit body and goal">
        <Icon name="edit" size={13} /> Edit
      </button>
      <div className="p-5 pb-4">
        <div className="text-[11px] font-bold uppercase tracking-[.14em] text-mute">Daily target</div>
        <div className="flex items-baseline gap-2 mt-1">
          <span className="text-5xl font-black italic num">{t.kcal.toLocaleString()}</span>
          <span className="text-sm text-mute">kcal</span>
        </div>
        {/* the math, MFP style */}
        <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center text-center mt-4 rounded-xl bg-card2 py-3">
          <div><div className="font-black num">{t.tdee.toLocaleString()}</div><div className="text-[10px] text-mute uppercase">Burn</div></div>
          <div className="text-mute">{t.adj >= 0 ? '+' : '−'}</div>
          <div><div className="font-black num">{Math.abs(t.adj).toLocaleString()}</div><div className="text-[10px] text-mute uppercase">{t.adj >= 0 ? 'Surplus' : 'Deficit'}</div></div>
          <div className="text-mute">=</div>
          <div><div className="font-black num text-accent">{t.kcal.toLocaleString()}</div><div className="text-[10px] text-mute uppercase">Target</div></div>
        </div>
      </div>

      <div className="border-t border-line p-5 flex items-center gap-5">
        <div className="h-28 w-28 shrink-0 relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={macros} dataKey="kcal" innerRadius={38} outerRadius={54} paddingAngle={3} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={false}>
                {macros.map((m, i) => <Cell key={m.name} fill={MACRO_COLORS[i]} />)}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 grid place-items-center text-[10px] text-mute font-semibold">MACROS</div>
        </div>
        <div className="flex-1 space-y-2.5">
          {macros.map((m, i) => (
            <div key={m.name} className="flex items-center gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: MACRO_COLORS[i] }} />
              <span className="flex-1 text-sm">{m.name}</span>
              <span className="text-sm font-black num">{m.g}g</span>
              <span className="text-xs text-mute num w-9 text-right">{Math.round((m.kcal / total) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-line grid grid-cols-3 divide-x divide-line text-center">
        <div className="py-3"><div className="text-sm font-black">{goalLabel}</div><div className="text-[10px] text-mute uppercase">Goal</div></div>
        <div className="py-3"><div className="text-sm font-black num">{roundW(bw, u)} → {roundW(me.goalWeightKg, u)}</div><div className="text-[10px] text-mute uppercase">{u}</div></div>
        <div className="py-3"><div className="text-sm font-black num">{me.goal === 'maintain' ? '—' : `${rateTxt}/wk`}</div><div className="text-[10px] text-mute uppercase">{weeks ? `~${weeks} weeks` : 'Pace'}</div></div>
      </div>
      <div className="border-t border-line px-5 py-2.5 text-[11px] text-mute">{ACT_LABEL[String(me.activity)] ?? 'Custom activity'} · {me.age} yrs{me.experience ? ` · ${me.experience[0].toUpperCase() + me.experience.slice(1)} lifter` : ''}</div>
    </Card>
  )
}

/** Incoming and outgoing friend requests (accounts only) */
function Requests() {
  const { s, mode, refresh, toast } = useStore()
  const [reqs, setReqs] = useState<FriendRequest[]>([])
  const load = () => {
    if (mode.kind === 'account') void listRequests(mode.uid).then(setReqs).catch(() => {})
  }
  useEffect(load, [mode, s.friendIds.length])
  if (mode.kind !== 'account' || !reqs.length) return null
  const incoming = reqs.filter((r) => !r.outgoing)
  const outgoing = reqs.filter((r) => r.outgoing)
  return (
    <div className="mb-3 space-y-2">
      {incoming.map((r) => (
        <div key={r.id} className="rounded-3xl surface p-3 flex items-center gap-3 border-accent/30">
          <Avatar p={r.person} size={38} />
          <div className="flex-1 min-w-0">
            <div className="font-bold text-sm truncate">{r.person.name}</div>
            <div className="text-xs text-mute">{r.person.handle} wants to be friends</div>
          </div>
          <Btn size="sm" onClick={async () => { await acceptRequest(mode.uid, r.id).catch(() => toast('Could not accept')); toast(`You and ${r.person.name} are friends`); load(); await refresh() }}>Accept</Btn>
          <button aria-label="Decline" className="h-9 w-9 grid place-items-center text-zinc-500 hover:text-white cursor-pointer" onClick={async () => { await removeFriendship(mode.uid, r.id).catch(() => {}); load() }}><Icon name="x" size={16} /></button>
        </div>
      ))}
      {outgoing.length > 0 && (
        <div className="text-xs text-mute px-1">Waiting on: {outgoing.map((r) => r.person.handle).join(', ')}</div>
      )}
    </div>
  )
}

function AddFriend({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { mode } = useStore()
  return mode.kind === 'account' ? <AddFriendCloud open={open} onClose={onClose} uid={mode.uid} /> : <AddFriendDemo open={open} onClose={onClose} />
}

function AddFriendCloud({ open, onClose, uid }: { open: boolean; onClose: () => void; uid: string }) {
  const { s, toast, refresh } = useStore()
  const [q, setQ] = useState('')
  const [res, setRes] = useState<Person[]>([])
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<string[]>([])
  const me = s.people[s.meId]
  useEffect(() => {
    if (q.trim().length < 2) return setRes([])
    setBusy(true)
    const t = setTimeout(() => void searchUsers(q, uid).then(setRes).catch(() => setRes([])).finally(() => setBusy(false)), 300)
    return () => clearTimeout(t)
  }, [q, uid])
  const share = async () => {
    const text = `Add me on LockedIn: ${me.handle}\n${window.location.origin + window.location.pathname}`
    try {
      if (navigator.share) await navigator.share({ title: 'LockedIn', text })
      else { await navigator.clipboard.writeText(text); toast('Invite copied') }
    } catch { /* cancelled */ }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Add friend">
      <div className="space-y-3 pt-1">
        <Input placeholder="Search by @username or name" autoCapitalize="none" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="rounded-xl bg-card2 border border-line p-3 flex items-center gap-3">
          <Icon name="copy" className="text-accent" />
          <div className="flex-1 text-xs"><div className="font-bold">Your username</div><div className="text-mute">{me.handle}</div></div>
          <Btn size="sm" variant="dark" onClick={() => void share()}>Share</Btn>
        </div>
        {q.trim().length >= 2 && !busy && !res.length && <div className="text-sm text-mute text-center py-4">No one found. Check the spelling, or share your username.</div>}
        {res.map((p) => {
          const already = s.friendIds.includes(p.id)
          const pending = sent.includes(p.id)
          return (
            <div key={p.id} className="flex items-center gap-3">
              <Avatar p={p} size={40} />
              <div className="flex-1 min-w-0"><div className="font-bold text-sm truncate">{p.name}</div><div className="text-[11px] text-mute">{p.handle}</div></div>
              <Btn
                size="sm"
                variant={already || pending ? 'ghost' : 'primary'}
                disabled={already || pending}
                onClick={async () => {
                  try {
                    const r = await sendRequest(uid, p.id)
                    setSent((x) => [...x, p.id])
                    if (r === 'accepted') { toast(`You and ${p.name} are friends`); await refresh() }
                    else toast(`Request sent to ${p.name}`)
                  } catch { toast('Could not send request') }
                }}
              >
                {already ? 'Friends' : pending ? 'Sent' : 'Add'}
              </Btn>
            </div>
          )
        })}
      </div>
    </Sheet>
  )
}

function AddFriendDemo({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { s, set, toast } = useStore()
  const [q, setQ] = useState('')
  const [sent, setSent] = useState<string[]>([])
  const res = MOCK_DISCOVER.filter((p) => (p.name + p.handle).toLowerCase().includes(q.toLowerCase()))
  return (
    <Sheet open={open} onClose={onClose} title="Add friend">
      <div className="space-y-3 pt-1">
        <Input placeholder="Search by name or @handle" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="rounded-xl bg-card2 border border-line p-3 flex items-center gap-3">
          <Icon name="copy" className="text-accent" />
          <div className="flex-1 text-xs"><div className="font-bold">Your invite link</div><div className="text-mute">lockedin.app/u/you</div></div>
          <Btn size="sm" variant="dark" onClick={() => toast('Link copied (mock)')}>Copy</Btn>
        </div>
        <Label>Suggested</Label>
        {res.map((p) => {
          const already = s.friendIds.includes(p.id)
          const pending = sent.includes(p.id)
          return (
            <div key={p.id} className="flex items-center gap-3">
              <Avatar p={p} size={40} />
              <div className="flex-1"><div className="font-bold text-sm">{p.name}</div><div className="text-[11px] text-mute">{p.handle}</div></div>
              <Btn
                size="sm"
                variant={already || pending ? 'ghost' : 'primary'}
                disabled={already || pending}
                onClick={() => {
                  setSent((x) => [...x, p.id])
                  toast(`Request sent to ${p.name}`)
                  setTimeout(() => {
                    set((x) => ({
                      ...x,
                      friendIds: x.friendIds.includes(p.id) ? x.friendIds : [...x.friendIds, p.id],
                      people: { ...x.people, [p.id]: { ...p, tagline: 'Just joined LockedIn', sex: 'M', age: 26, heightCm: 178, activity: 1.55, goal: 'maintain', goalWeightKg: 78 } },
                      schedules: { ...x.schedules, [p.id]: { template: 'Full Body', days: x.schedules[x.meId].days.map((d, i) => (i % 2 ? { label: 'Rest', exIds: [] } : d)) } },
                    }))
                    toast(`${p.name} accepted 🤝`)
                  }, 1500)
                }}
              >
                {already ? 'Friends' : pending ? 'Pending' : 'Add'}
              </Btn>
            </div>
          )
        })}
      </div>
    </Sheet>
  )
}
