import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { builtInName, exName, renameExercise } from '../lib/score'
import { Btn, Input, Sheet } from './ui'

/** Sheet for renaming one exercise. Open it by passing an exercise id; close with null. */
export function RenameExercise({ exId, onClose }: { exId: string | null; onClose: () => void }) {
  const { s, set, toast } = useStore()
  const [name, setName] = useState('')
  useEffect(() => {
    if (exId) setName(exName(s, exId))
    // only when a new exercise is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exId])
  const original = exId ? builtInName(exId) : undefined
  const renamed = !!exId && !!original && !!s.exerciseNames?.[exId]
  const save = (value: string) => {
    if (!exId) return
    set((x) => renameExercise(x, exId, value))
    toast(value.trim() && value.trim() !== original ? `Renamed to ${value.trim()}` : 'Name reset')
    onClose()
  }
  return (
    <Sheet open={!!exId} onClose={onClose} title="Rename exercise">
      <div className="space-y-3 pt-1" onKeyDown={(e) => e.key === 'Enter' && name.trim() && save(name)}>
        <Input value={name} maxLength={40} autoFocus placeholder="Exercise name" onChange={(e) => setName(e.target.value)} />
        <div className="text-xs text-mute">
          Your history, PRs and battles stay linked. {original ? 'Only you see this name.' : 'Friends will see the new name too.'}
        </div>
        <Btn className="w-full" disabled={!name.trim()} onClick={() => save(name)}>Save name</Btn>
        {renamed && (
          <Btn variant="ghost" className="w-full" onClick={() => save('')}>Reset to "{original}"</Btn>
        )}
      </div>
    </Sheet>
  )
}
