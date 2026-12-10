import { useState, useCallback, useEffect } from 'react'
import { Nav, useSlidingPill, type Tab, type Overlay } from './components/ui'
import { Icon } from './components/Icon'
import { useStore, ONBOARD_BODY_KEY } from './lib/store'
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
import ImportWorkout from './screens/ImportWorkout'
import { Notifications } from './screens/Settings'
import { useNotifications } from './lib/useNotifications'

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
    case 'notifications': return <Notifications />
    case 'legal': return <Legal doc={o.doc} />
    case 'bodyGoal': return <BodyGoal />
    case 'history': return <History />
    case 'splitEditor': return <SplitEditor />
    case 'importWorkout': return <ImportWorkout />
  }
}

export default function App({ onExitDemo }: { onExitDemo?: () => void } = {}) {
  const { s, toastMsg } = useStore()
  useNotifications()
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
  // first sign-in: step 2 of set-up is body & goal
  useEffect(() => {
    if (localStorage.getItem(ONBOARD_BODY_KEY)) {
      localStorage.removeItem(ONBOARD_BODY_KEY)
      push({ kind: 'bodyGoal' })
    }
  }, [push])

  return (
    <Nav.Provider value={{ tab, setTab, sub, stack, push, pop, onExitDemo }}>
      <div className="h-full w-full flex items-center justify-center sm:py-6">
        <div id="phone" className="relative h-full sm:h-[min(860px,100%)] w-full sm:w-[400px] bg-ink sm:rounded-[2.6rem] sm:border sm:border-zinc-800 sm:shadow-[0_30px_120px_-20px_rgba(77,163,255,.15)] overflow-hidden flex flex-col">
          <div className="aurora" aria-hidden />
          <main key={tab + (sub ?? '')} className="relative z-10 flex-1 overflow-y-auto no-scrollbar animate-fadein pb-4">
            {tab === 'home' && <Home />}
            {tab === 'train' && <Train />}
            {tab === 'progress' && <Progress />}
            {tab === 'battles' && <Battles />}
            {tab === 'squad' && <Squad />}
            {tab === 'fuel' && <Fuel />}
          </main>

          {s.activeWorkout && !workoutOpen && (
            <button onClick={() => push({ kind: 'workout' })} className="relative z-10 mx-3 mb-2 rounded-2xl btn-primary px-4 py-3 flex items-center gap-3 font-bold animate-slideup cursor-pointer">
              <span className="h-2.5 w-2.5 rounded-full bg-black animate-pulse" />
              <span className="flex-1 text-left">{s.activeWorkout.name} in progress</span>
              <span className="text-xs uppercase tracking-wider">Resume ›</span>
            </button>
          )}

          <TabBar tab={tab} setTab={setTab} />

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

function TabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const { wrap, box } = useSlidingPill(tab)
  return (
    <nav className="relative z-10 border-t border-white/[.06] bg-[#05070c]/80 backdrop-blur-xl px-1.5 pt-1.5 pb-[max(env(safe-area-inset-bottom),8px)]" aria-label="Main">
      <div ref={wrap} className="relative grid grid-cols-6">
        {box && (
          <span
            aria-hidden
            className="absolute rounded-2xl bg-gradient-to-b from-accent/25 to-accent/[.06] border border-accent/25 shadow-[0_6px_20px_-8px_rgba(77,163,255,.6)] transition-all duration-[450ms] ease-[cubic-bezier(.34,1.4,.5,1)]"
            style={{ left: box.x + 4, width: box.w - 8, top: box.y, height: box.h }}
          />
        )}
        {TABS.map((t) => {
          const on = tab === t.id
          return (
            <button key={t.id} data-active={on} onClick={() => setTab(t.id)} aria-current={on ? 'page' : undefined} className={`relative z-10 flex flex-col items-center gap-1 py-1.5 min-h-12 rounded-2xl transition-colors duration-200 cursor-pointer ${on ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>
              <span className={`transition-transform duration-300 ${on ? 'text-accent -translate-y-px scale-110' : ''}`}><Icon name={t.icon} size={22} stroke={on ? 2.3 : 1.9} /></span>
              <span className="text-[11px] font-semibold">{t.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
