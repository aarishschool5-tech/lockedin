import { useState } from 'react'
import { useStore } from '../lib/store'
import { Sheet, Input, Chips, Btn, Label } from './ui'
import { MUSCLES } from '../lib/data'
import { allExercises } from '../lib/score'
import type { Muscle } from '../lib/types'
import { uid } from '../lib/util'
import { Icon } from './Icon'
import { RenameExercise } from './RenameExercise'

export default function ExercisePicker({ open, onClose, onPick, exclude = [] }: { open: boolean; onClose: () => void; onPick: (id: string) => void; exclude?: string[] }) {
  const { s, set } = useStore()
  const [q, setQ] = useState('')
  const [m, setM] = useState<'All' | Muscle>('All')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [muscle, setMuscle] = useState<Muscle>('Chest')
  const [renaming, setRenaming] = useState<string | null>(null)

  const list = allExercises(s).filter((e) => (m === 'All' || e.muscle === m) && e.name.toLowerCase().includes(q.toLowerCase()) && !exclude.includes(e.id))
  const groups = MUSCLES.map((mu) => ({ mu, items: list.filter((e) => e.muscle === mu) })).filter((g) => g.items.length)

  const create = () => {
    if (!name.trim()) return
    const id = 'c_' + uid()
    set((x) => ({ ...x, customExercises: [...x.customExercises, { id, name: name.trim(), muscle, custom: true }] }))
    onPick(id)
    setName('')
    setCreating(false)
    onClose()
  }

  return (
    <>
    <Sheet open={open} onClose={onClose} title="Add exercise">
      <div className="space-y-3 sticky top-0 bg-[#0e1219] pb-2 z-10">
        <Input autoFocus placeholder="Search 40+ lifts…" value={q} onChange={(e) => setQ(e.target.value)} />
        <Chips options={[{ v: 'All' as const, label: 'All' }, ...MUSCLES.map((x) => ({ v: x, label: x }))]} value={m} onChange={setM} />
      </div>
      {creating ? (
        <div className="space-y-3 py-3">
          <Label>New custom exercise</Label>
          <Input placeholder="e.g. Landmine Press" value={name} onChange={(e) => setName(e.target.value)} />
          <Chips options={MUSCLES.map((x) => ({ v: x, label: x }))} value={muscle} onChange={setMuscle} />
          <div className="flex gap-2">
            <Btn variant="ghost" className="flex-1" onClick={() => setCreating(false)}>Cancel</Btn>
            <Btn className="flex-1" onClick={create} disabled={!name.trim()}>Create & add</Btn>
          </div>
        </div>
      ) : (
        <button onClick={() => { setCreating(true); setName(q) }} className="w-full text-left rounded-xl border border-dashed border-zinc-700 px-3 py-3 my-2 text-sm text-accent font-bold cursor-pointer">
          + Create custom exercise{q ? ` "${q}"` : ''}
        </button>
      )}
      {groups.map((g) => (
        <div key={g.mu} className="mt-3">
          <Label>{g.mu}</Label>
          <div className="divide-y divide-white/[.06] rounded-2xl surface overflow-hidden">
            {g.items.map((e) => (
              <div key={e.id} className="flex items-center hover:bg-white/[.04]">
                <button onClick={() => { onPick(e.id); onClose() }} className="flex-1 min-w-0 text-left pl-3 py-3 flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-sm font-semibold truncate">{e.name}</span>
                  <span className="text-[10px] text-mute shrink-0">{e.custom ? 'CUSTOM' : e.bw ? 'BODYWEIGHT' : ''}</span>
                </button>
                <button onClick={() => setRenaming(e.id)} aria-label={`Rename ${e.name}`} className="h-8 w-8 shrink-0 grid place-items-center rounded-full text-zinc-500 hover:text-white hover:bg-white/10 cursor-pointer mx-1.5">
                  <Icon name="edit" size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
    <RenameExercise exId={renaming} onClose={() => setRenaming(null)} />
    </>
  )
}
