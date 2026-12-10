import { useState } from 'react'
import { useStore } from '../lib/store'
import { useNav, Card, Btn, ScreenHeader, Label, Avatar, Toggle, Segmented, Input, Sheet } from '../components/ui'
import { Icon } from '../components/Icon'
import NumField from '../components/NumField'
import { AVATARS, MOCK_DISCOVER } from '../lib/data'
import { weightOn, targetsFor, computeScore } from '../lib/score'
import { roundW, fromDisp, todayStr, cmToIn } from '../lib/util'
import type { Goal, Person } from '../lib/types'

const ACTIVITY: [number, string][] = [[1.2, 'Desk'], [1.375, 'Light'], [1.55, 'Active'], [1.725, 'Very']]

export default function Profile() {
  const { s, set, reset, toast } = useStore()
  const nav = useNav()
  const me = s.people[s.meId]
  const u = s.settings.unit
  const [addOpen, setAddOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const tgt = targetsFor(s, s.meId)

  const updMe = (patch: Partial<Person>) => set((x) => ({ ...x, people: { ...x.people, [x.meId]: { ...x.people[x.meId], ...patch } } }))
  const setPriv = (k: keyof typeof s.settings.privacy, v: boolean) => set((x) => ({ ...x, settings: { ...x.settings, privacy: { ...x.settings.privacy, [k]: v } } }))
  const imperial = u === 'lb'

  return (
    <div className="pb-12">
      <ScreenHeader title="Profile" sub="Settings & friends" onBack={nav.pop} />
      <div className="px-4 pt-4 space-y-5">
        <Card>
          <div className="flex items-center gap-3">
            <Avatar p={me} size={64} ring />
            <div className="flex-1 space-y-2">
              <Input value={me.name} onChange={(e) => updMe({ name: e.target.value || 'You' })} className="!font-black !text-lg" />
              <div className="text-xs text-mute">Score {computeScore(s, s.meId).total} · {me.handle}</div>
            </div>
          </div>
          <div className="flex gap-1.5 mt-3 overflow-x-auto no-scrollbar">
            {AVATARS.map((a) => (
              <button key={a} onClick={() => updMe({ avatar: a })} className={`shrink-0 h-10 w-10 rounded-full text-xl cursor-pointer ${me.avatar === a ? 'bg-accent/25 ring-2 ring-accent' : 'bg-card2'}`}>{a}</button>
            ))}
          </div>
        </Card>

        <div>
          <Label>Body & goal</Label>
          <Card className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="text-[10px] uppercase font-bold text-mute mb-1">Height ({imperial ? 'in' : 'cm'})</div>
                <NumField value={imperial ? Math.round(cmToIn(me.heightCm)) : me.heightCm} onCommit={(v) => v && updMe({ heightCm: imperial ? v * 2.54 : v })} />
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-mute mb-1">Weight ({u})</div>
                <NumField
                  value={roundW(weightOn(s, s.meId), u)}
                  onCommit={(v) => v && set((x) => ({ ...x, weights: [...x.weights.filter((w) => !(w.userId === x.meId && w.date === todayStr())), { userId: x.meId, date: todayStr(), kg: Math.round(fromDisp(v, u) * 10) / 10 }] }))}
                />
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-mute mb-1">Age</div>
                <NumField value={me.age} onCommit={(v) => v && updMe({ age: Math.round(v) })} />
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-mute mb-1">Goal weight ({u})</div>
              <NumField value={roundW(me.goalWeightKg, u)} onCommit={(v) => v && updMe({ goalWeightKg: fromDisp(v, u) })} />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-mute mb-1">Sex (for BMR & DOTS)</div>
              <Segmented options={[{ v: 'M', label: 'Male' }, { v: 'F', label: 'Female' }]} value={me.sex} onChange={(v) => updMe({ sex: v })} />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-mute mb-1">Goal</div>
              <Segmented options={[{ v: 'cut', label: 'Cut' }, { v: 'maintain', label: 'Maintain' }, { v: 'bulk', label: 'Bulk' }]} value={me.goal} onChange={(v: Goal) => updMe({ goal: v })} />
            </div>
            <div>
              <div className="text-[10px] uppercase font-bold text-mute mb-1">Activity level</div>
              <Segmented options={ACTIVITY.map(([v, l]) => ({ v: String(v), label: l }))} value={String(me.activity)} onChange={(v) => updMe({ activity: Number(v) })} />
            </div>
            <div className="rounded-xl bg-card2 p-3 text-xs flex justify-between">
              <span className="text-mute">Daily target</span>
              <span className="font-bold num">{tgt.kcal} kcal · P{tgt.protein} C{tgt.carbs} F{tgt.fat}</span>
            </div>
          </Card>
        </div>

        <div>
          <Label>Preferences</Label>
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Units</span>
              <div className="w-32"><Segmented options={[{ v: 'lb', label: 'lb' }, { v: 'kg', label: 'kg' }]} value={u} onChange={(v) => set((x) => ({ ...x, settings: { ...x.settings, unit: v } }))} /></div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Default rest timer</span>
              <div className="w-44"><Segmented options={['60', '90', '120', '180'].map((v) => ({ v, label: `${v}s` }))} value={String(s.settings.restSec)} onChange={(v) => set((x) => ({ ...x, settings: { ...x.settings, restSec: Number(v) } }))} /></div>
            </div>
            <button onClick={() => nav.setTab('train', 'schedule')} className="w-full flex items-center justify-between text-sm font-semibold cursor-pointer">
              <span>Training split</span>
              <span className="text-mute flex items-center gap-1">{s.schedules[s.meId].template} <Icon name="right" size={16} /></span>
            </button>
          </Card>
        </div>

        <div>
          <Label>Privacy: what friends can see</Label>
          <Card className="space-y-3">
            {([['weight', 'Body weight'], ['photos', 'Progress photos'], ['calories', 'Calories & meals']] as const).map(([k, l]) => (
              <div key={k} className="flex items-center justify-between">
                <span className="text-sm font-semibold flex items-center gap-2">{!s.settings.privacy[k] && <Icon name="lock" size={14} className="text-mute" />}{l}</span>
                <Toggle on={s.settings.privacy[k]} onChange={(v) => setPriv(k, v)} />
              </div>
            ))}
            <div className="text-[11px] text-mute">Lifts, workouts and your Locked-In Score are always visible to your squad. That's the game.</div>
          </Card>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label>Friends ({s.friendIds.length})</Label>
            <button className="text-xs text-accent font-bold -mt-2 cursor-pointer" onClick={() => setAddOpen(true)}>+ Add friend</button>
          </div>
          <div className="rounded-2xl border border-line overflow-hidden divide-y divide-line">
            {s.friendIds.map((id) => {
              const p = s.people[id]
              return (
                <button key={id} onClick={() => nav.push({ kind: 'person', id })} className="w-full flex items-center gap-3 px-3 py-2.5 bg-card hover:bg-card2 text-left cursor-pointer">
                  <Avatar p={p} size={36} />
                  <div className="flex-1">
                    <div className="font-bold text-sm">{p.name}</div>
                    <div className="text-[11px] text-mute">{p.handle}</div>
                  </div>
                  <span className="font-black num text-accent">{computeScore(s, id).total}</span>
                  <Icon name="right" size={16} className="text-zinc-600" />
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <Label>Demo</Label>
          {confirmReset ? (
            <div className="flex gap-2">
              <Btn variant="ghost" className="flex-1" onClick={() => setConfirmReset(false)}>Cancel</Btn>
              <Btn variant="danger" className="flex-1" onClick={() => { reset(); toast('Demo data restored'); nav.setTab('home') }}>Yes, wipe & reseed</Btn>
            </div>
          ) : (
            <Btn variant="danger" className="w-full" onClick={() => setConfirmReset(true)}>Reset demo data</Btn>
          )}
          <div className="text-[11px] text-mute mt-2 text-center">Everything is stored in this browser (localStorage). Reset restores the seeded friends and 8 weeks of history.</div>
        </div>
      </div>
      <AddFriend open={addOpen} onClose={() => setAddOpen(false)} />
    </div>
  )
}

function AddFriend({ open, onClose }: { open: boolean; onClose: () => void }) {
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
