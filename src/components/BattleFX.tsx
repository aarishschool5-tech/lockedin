import { useEffect, useState } from 'react'
import { Avatar, PhonePortal } from './ui'
import { Icon } from './Icon'
import type { Person } from '../lib/types'

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Runs a timeline: returns the current step index, calls onDone at the end. Tap anywhere skips. */
function useTimeline(steps: number[], onDone: () => void) {
  const [step, setStep] = useState(0)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (reduced()) {
      const t = setTimeout(onDone, 600)
      setStep(steps.length)
      return () => clearTimeout(t)
    }
    const timers: number[] = []
    let at = 0
    steps.forEach((ms, i) => {
      at += ms
      timers.push(window.setTimeout(() => setStep(i + 1), at))
    })
    timers.push(window.setTimeout(() => setLeaving(true), at + 150))
    timers.push(window.setTimeout(onDone, at + 500))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const skip = () => {
    setLeaving(true)
    setTimeout(onDone, 250)
  }
  return { step, leaving, skip }
}

/* ------------------------------------------------------------------ */
/* Arena intro: plays when you open the Battles tab (once per visit)   */
/* ------------------------------------------------------------------ */
export function ArenaIntro({ onDone }: { onDone: () => void }) {
  // 0: dark + slashes, 1: swords slam, 2: "ARENA" slam, 3: tagline, then out
  const { step, leaving, skip } = useTimeline([250, 350, 450, 900], onDone)
  return (
    <PhonePortal>
      <div
        onClick={skip}
        role="dialog"
        aria-label="Enter the arena"
        className={`absolute inset-0 z-[80] overflow-hidden bg-[#03060c] grid place-items-center cursor-pointer transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}
      >
        {/* light burst */}
        <div className="absolute inset-0 fx-radial" />
        {/* diagonal slashes */}
        <div className="fx-slash" style={{ top: '34%', animationDelay: '0ms' }} />
        <div className="fx-slash fx-slash-2" style={{ top: '58%', animationDelay: '120ms' }} />
        {/* shockwave rings when the swords land */}
        {step >= 1 && (
          <>
            <div className="fx-ring" />
            <div className="fx-ring" style={{ animationDelay: '120ms' }} />
            <div className="fx-flash" />
          </>
        )}
        <div className={`relative flex flex-col items-center text-center px-8 ${step >= 1 ? 'fx-shake' : ''}`}>
          {step >= 1 && (
            <div className="fx-slam h-24 w-24 rounded-[28px] btn-primary grid place-items-center shadow-[0_0_60px_rgba(77,163,255,.7)]">
              <Icon name="swords" size={52} stroke={2.4} />
            </div>
          )}
          {step >= 2 && (
            <div className="mt-6 fx-slam">
              <div className="text-sm font-bold tracking-[.5em] text-sky/80 uppercase pl-[.5em]">Enter the</div>
              <div className="text-[84px] leading-[.85] font-black italic uppercase text-gradient pr-2">Arena</div>
            </div>
          )}
          {step >= 3 && (
            <div className="mt-5 animate-rise">
              <div className="text-base font-semibold text-white">Call out your friends.</div>
              <div className="text-sm text-mute mt-1">Train harder. Prove who's more locked in.</div>
            </div>
          )}
        </div>
        <div className="absolute bottom-8 text-[11px] text-zinc-500 tracking-wider uppercase">Tap to skip</div>
      </div>
    </PhonePortal>
  )
}

/* ------------------------------------------------------------------ */
/* VS intro: plays when a battle starts                                */
/* ------------------------------------------------------------------ */
export function VsIntro({ me, opp, title, sub, onDone }: { me: Person; opp: Person; title: string; sub: string; onDone: () => void }) {
  // 0: panels slide in, 1: names, 2: VS slam + flash, 3: battle type, 4: FIGHT!
  const { step, leaving, skip } = useTimeline([450, 250, 450, 450, 800], onDone)
  return (
    <PhonePortal>
      <div
        onClick={skip}
        role="dialog"
        aria-label={`Battle starting: you versus ${opp.name}`}
        className={`absolute inset-0 z-[80] overflow-hidden bg-black cursor-pointer transition-opacity duration-300 ${leaving ? 'opacity-0' : 'opacity-100'}`}
      >
        <div className={`absolute inset-0 ${step >= 2 ? 'fx-shake' : ''}`}>
          {/* your side */}
          <div className="absolute inset-0 fx-panel-l" style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}>
            <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_20%_15%,#3b8ef0_0%,#163a73_45%,#070d1a_100%)]" />
            <div className="absolute inset-0 fx-streaks opacity-40" />
            <div className="absolute left-7 top-[13%] flex flex-col items-start">
              <div className="rounded-full p-1 bg-white/10 shadow-[0_0_50px_rgba(77,163,255,.8)]">
                <Avatar p={me} size={112} />
              </div>
              {step >= 1 && (
                <div className="mt-3 animate-rise">
                  <div className="text-xs font-bold tracking-[.3em] text-sky uppercase">Challenger</div>
                  <div className="text-4xl font-black italic uppercase leading-none">You</div>
                </div>
              )}
            </div>
          </div>
          {/* their side */}
          <div className="absolute inset-0 fx-panel-r" style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }}>
            <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_80%_85%,#64748b_0%,#1e293b_45%,#05070c_100%)]" />
            <div className="absolute inset-0 fx-streaks opacity-25" style={{ transform: 'scaleX(-1)' }} />
            <div className="absolute right-7 bottom-[13%] flex flex-col items-end text-right">
              {step >= 1 && (
                <div className="mb-3 animate-rise">
                  <div className="text-xs font-bold tracking-[.3em] text-zinc-400 uppercase">Opponent</div>
                  <div className="text-4xl font-black italic uppercase leading-none">{opp.name}</div>
                </div>
              )}
              <div className="rounded-full p-1 bg-white/10 shadow-[0_0_50px_rgba(148,163,184,.6)]">
                <Avatar p={opp} size={112} />
              </div>
            </div>
          </div>
          {/* the diagonal seam */}
          <div className="absolute inset-0 pointer-events-none fx-seam" />
        </div>

        {/* VS */}
        {step >= 2 && (
          <>
            <div className="fx-flash" />
            <div className="fx-ring" style={{ top: '50%' }} />
            <div className="absolute inset-0 grid place-items-center pointer-events-none">
              <div className={`fx-slam relative transition-all duration-200 ${step >= 4 ? 'opacity-0 scale-75' : ''}`}>
                <div className="text-[120px] leading-none font-black italic text-white drop-shadow-[0_0_30px_rgba(77,163,255,.9)] pr-3">VS</div>
              </div>
            </div>
          </>
        )}

        {/* battle type */}
        {step >= 3 && (
          <div className="absolute inset-x-0 top-[61%] flex justify-center pointer-events-none">
            <div className="animate-rise rounded-full bg-black/60 backdrop-blur border border-white/15 px-4 py-2 text-center">
              <div className="text-sm font-black italic uppercase">{title}</div>
              <div className="text-[11px] text-sky">{sub}</div>
            </div>
          </div>
        )}

        {/* FIGHT */}
        {step >= 4 && (
          <div className="absolute inset-0 grid place-items-center pointer-events-none bg-black/40">
            <div className="fx-stamp text-[96px] font-black italic uppercase text-gradient pr-3 drop-shadow-[0_0_40px_rgba(77,163,255,.9)]">Fight!</div>
          </div>
        )}
      </div>
    </PhonePortal>
  )
}
