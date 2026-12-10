import { useState, useCallback } from 'react'
import { Nav, type Tab, type Overlay } from './components/ui'
import { Icon } from './components/Icon'
import { useStore } from './lib/store'
import Home from './screens/Home'
import Train from './screens/Train'
import Progress from './screens/Progress'
import Battles, { BattleDetail, NewBattle } from './screens/Battles'
import Squad, { PersonView } from './screens/Squad'
import Fuel from './screens/Fuel'
import Profile from './screens/Profile'
import ScoreInfo from './screens/ScoreInfo'
import WorkoutLogger, { WorkoutDetail } from './screens/WorkoutLogger'
import Settings, { Legal } from './screens/Settings'
import BodyGoal from './screens/BodyGoal'
import { History, SplitEditor } from './screens/Train'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'train', label: 'Train', icon: 'dumbbell' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'battles', label: 'Battles', icon: 'swords' },
  { id: 'squad', label: 'Squad', icon: 'users' },
  { id: 'fuel', label: 'Fuel', icon: 'fork' },
]

function OverlayView({ o }: { o: Overlay }) {
  switch (o.kind) {
    case 'profile': return <Profile />
    case 'scoreInfo': return <ScoreInfo userId={o.userId} />
    case 'workout': return <WorkoutLogger />
    case 'workoutDetail': return <WorkoutDetail id={o.id} />
    case 'battle': return <BattleDetail id={o.id} />
    case 'newBattle': return <NewBattle opponentId={o.opponentId} />
    case 'person': return <PersonView id={o.id} />
    case 'settings': return <Settings />
    case 'legal': return <Legal doc={o.doc} />
    case 'bodyGoal': return <BodyGoal />
    case 'history': return <History />
    case 'splitEditor': return <SplitEditor />
  }
}

export default function App() {
  const { s, toastMsg } = useStore()
  const [tab, setTabState] = useState<Tab>('home')
  const [sub, setSub] = useState<string | undefined>()
  const [stack, setStack] = useState<Overlay[]>([])
  const setTab = useCallback((t: Tab, sb?: string) => {
    setTabState(t)
    setSub(sb)
    setStack([])
  }, [])
  const push = useCallback((o: Overlay) => setStack((st) => [...st, o]), [])
  const pop = useCallback(() => setStack((st) => st.slice(0, -1)), [])
  const workoutOpen = stack.some((o) => o.kind === 'workout')

  return (
    <Nav.Provider value={{ tab, setTab, sub, stack, push, pop }}>
      <div className="h-full w-full flex items-center justify-center sm:py-6">
        <div id="phone" className="relative h-full sm:h-[min(860px,100%)] w-full sm:w-[400px] bg-ink sm:rounded-[2.6rem] sm:border sm:border-zinc-800 sm:shadow-[0_30px_120px_-20px_rgba(77,163,255,.15)] overflow-hidden flex flex-col">
          <main key={tab + (sub ?? '')} className="flex-1 overflow-y-auto no-scrollbar animate-fadein pb-4">
            {tab === 'home' && <Home />}
            {tab === 'train' && <Train />}
            {tab === 'progress' && <Progress />}
            {tab === 'battles' && <Battles />}
            {tab === 'squad' && <Squad />}
            {tab === 'fuel' && <Fuel />}
          </main>

          {s.activeWorkout && !workoutOpen && (
            <button onClick={() => push({ kind: 'workout' })} className="mx-3 mb-2 rounded-2xl bg-accent text-black px-4 py-3 flex items-center gap-3 font-bold animate-slideup cursor-pointer">
              <span className="h-2.5 w-2.5 rounded-full bg-black animate-pulse" />
              <span className="flex-1 text-left">{s.activeWorkout.name} in progress</span>
              <span className="text-xs uppercase tracking-wider">Resume ›</span>
            </button>
          )}

          <nav className="border-t border-line bg-[#0c0c0f]/95 backdrop-blur px-1 pt-1.5 pb-[max(env(safe-area-inset-bottom),8px)] grid grid-cols-6">
            {TABS.map((t) => {
              const on = tab === t.id
              return (
                <button key={t.id} onClick={() => setTab(t.id)} className={`flex flex-col items-center gap-0.5 py-1 rounded-xl transition cursor-pointer ${on ? 'text-accent' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <span className={`transition ${on ? 'scale-110 -translate-y-0.5' : ''}`}><Icon name={t.icon} size={22} stroke={on ? 2.4 : 2} /></span>
                  <span className="text-[10px] font-bold tracking-wide">{t.label}</span>
                </button>
              )
            })}
          </nav>

          {stack.map((o, i) => (
            <div key={i} className="absolute inset-0 z-40 bg-ink overflow-y-auto no-scrollbar animate-slideup" style={{ zIndex: 40 + i }}>
              <OverlayView o={o} />
            </div>
          ))}

          {toastMsg && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-[80] rounded-full bg-white text-black text-sm font-bold px-4 py-2 shadow-xl animate-pop whitespace-nowrap">{toastMsg}</div>
          )}
        </div>
      </div>
    </Nav.Provider>
  )
}
