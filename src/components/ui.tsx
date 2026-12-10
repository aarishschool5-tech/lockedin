import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Render into the phone frame so sheets cover the viewport, not the scroll content */
export function PhonePortal({ children }: { children: ReactNode }) {
  const el = document.getElementById('phone')
  return el ? createPortal(children, el) : <>{children}</>
}
import type { Person } from '../lib/types'
import { Icon } from './Icon'

/* ---------- navigation ---------- */
export type Tab = 'home' | 'train' | 'progress' | 'battles' | 'squad' | 'fuel'
export type Overlay =
  | { kind: 'profile' }
  | { kind: 'scoreInfo'; userId?: string }
  | { kind: 'workout' }
  | { kind: 'workoutDetail'; id: string }
  | { kind: 'battle'; id: string }
  | { kind: 'newBattle'; opponentId?: string }
  | { kind: 'person'; id: string }
  | { kind: 'settings' }
  | { kind: 'legal'; doc: 'terms' | 'privacy' | 'health' | 'data' }
  | { kind: 'bodyGoal' }
  | { kind: 'history' }
  | { kind: 'splitEditor' }

interface NavCtx {
  tab: Tab
  setTab: (t: Tab, sub?: string) => void
  sub: string | undefined
  stack: Overlay[]
  push: (o: Overlay) => void
  pop: () => void
}
export const Nav = createContext<NavCtx | null>(null)
export const useNav = () => useContext(Nav)!

/* ---------- primitives ---------- */
export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
      className={`rounded-3xl surface p-4 ${onClick ? 'active:scale-[.985] active:opacity-90 transition duration-150 cursor-pointer hover:border-white/15' : ''} ${className}`}
    >
      {children}
    </div>
  )
}

export function Btn({
  children, onClick, variant = 'primary', className = '', disabled, size = 'md',
}: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'dark' | 'danger' | 'foe'; className?: string; disabled?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const v = {
    primary: 'btn-primary',
    ghost: 'bg-transparent text-zinc-300 border border-line hover:bg-card2',
    dark: 'bg-white/[.06] text-white border border-white/10 hover:bg-white/10',
    danger: 'bg-red-500/15 text-red-400 border border-red-500/30',
    foe: 'bg-foe text-black',
  }[variant]
  const sz = { sm: 'px-3.5 py-2 text-xs min-h-9', md: 'px-4 py-3 text-sm min-h-11', lg: 'px-5 py-4 text-base min-h-14' }[size]
  return (
    <button disabled={disabled} onClick={onClick} className={`rounded-2xl font-bold tracking-tight transition duration-150 active:scale-[.97] disabled:opacity-40 disabled:active:scale-100 cursor-pointer ${v} ${sz} ${className}`}>
      {children}
    </button>
  )
}

export function Avatar({ p, size = 40, ring = false, className = '' }: { p: Pick<Person, 'avatar' | 'color'> & { photo?: string }; size?: number; ring?: boolean; className?: string }) {
  const shadow = ring ? `0 0 0 2px #07090d, 0 0 0 4px ${p.color}` : `inset 0 0 0 1px ${p.color}55`
  if (p.photo)
    return <img src={p.photo} alt="" className={`rounded-full object-cover shrink-0 ${className}`} style={{ width: size, height: size, boxShadow: shadow }} />
  return (
    <div
      className={`rounded-full grid place-items-center shrink-0 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.5, background: `radial-gradient(circle at 30% 25%, ${p.color}55, ${p.color}18 70%)`, boxShadow: shadow }}
    >
      {p.avatar}
    </div>
  )
}

export function Ring({ value, max, size = 120, stroke = 12, color = 'url(#ringGrad)', track = 'rgba(255,255,255,.08)', children }: { value: number; max: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, max ? value / max : 0))
  const over = max && value > max * 1.1
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#b9e1ff" />
            <stop offset="100%" stopColor="#3b8ef0" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle
          cx={size / 2} cy={size / 2} r={r} stroke={over ? '#f87171' : color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.9,.3,1)' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

export function Bar({ value, max, color = '#4da3ff', h = 8 }: { value: number; max: number; color?: string; h?: number }) {
  const pct = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <div className="w-full rounded-full bg-zinc-800 overflow-hidden" style={{ height: h }}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct * 100}%`, background: color }} />
    </div>
  )
}

export function Segmented<T extends string>({ options, value, onChange, className = '' }: { options: { v: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`flex gap-1 rounded-2xl bg-white/[.04] p-1 border border-white/[.07] ${className}`}>
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={`flex-1 rounded-xl py-2 min-h-9 text-xs font-bold whitespace-nowrap px-2 transition duration-200 cursor-pointer ${value === o.v ? 'btn-primary' : 'text-zinc-400 hover:text-white'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Chips<T extends string>({ options, value, onChange }: { options: { v: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold border transition duration-200 cursor-pointer ${value === o.v ? 'btn-primary border-transparent' : 'border-white/10 text-zinc-300 bg-white/[.04] hover:bg-white/[.08]'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ScreenHeader({ title, sub, right, onBack }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; onBack?: () => void }) {
  return (
    <div className="sticky top-0 z-20 bg-ink/70 backdrop-blur-xl px-5 pt-[max(env(safe-area-inset-top),14px)] pb-3 flex items-center gap-3 border-b border-white/[.06]">
      {onBack && (
        <button onClick={onBack} className="-ml-2 h-11 w-11 grid place-items-center rounded-full hover:bg-white/[.06] cursor-pointer" aria-label="Back">
          <Icon name="back" size={22} />
        </button>
      )}
      <div className="flex-1 min-w-0">
        <div className="text-[26px] leading-tight font-black italic uppercase truncate">{title}</div>
        {sub && <div className="text-xs text-mute -mt-0.5 truncate">{sub}</div>}
      </div>
      {right}
    </div>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  if (!open) return null
  return (
    <PhonePortal>
    <div className="absolute inset-0 z-[60] flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm animate-fadein" onClick={onClose} />
      <div className="relative max-h-[88%] flex flex-col rounded-t-[28px] bg-[#0b1019] border-t border-white/10 shadow-[0_-20px_60px_-20px_rgba(37,99,235,.35)] animate-slideup">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-zinc-700" />
        {title && (
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <div className="text-lg font-black italic uppercase tracking-tight">{title}</div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-card2 cursor-pointer" aria-label="Close">
              <Icon name="x" />
            </button>
          </div>
        )}
        <div className="overflow-y-auto px-4 pb-8 no-scrollbar">{children}</div>
      </div>
    </div>
    </PhonePortal>
  )
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="text-xs font-semibold uppercase tracking-[.16em] text-mute mb-2">{children}</div>
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`w-full rounded-2xl bg-white/[.04] border border-white/10 px-4 py-3 text-[15px] outline-none focus:border-accent focus:bg-white/[.06] transition placeholder:text-zinc-500 ${props.className ?? ''}`} />
}

export function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} role="switch" aria-checked={on} className={`w-12 h-7 rounded-full relative transition duration-200 cursor-pointer ${on ? 'btn-primary' : 'bg-zinc-700'}`}>
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${on ? 'left-6' : 'left-1'}`} />
    </button>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="text-center text-sm text-mute py-8">{children}</div>
}

/* ---------- celebration ---------- */
export function Confetti({ n = 70 }: { n?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 0.6,
        dur: 1.6 + Math.random() * 1.4,
        dx: `${(Math.random() - 0.5) * 160}px`,
        rot: `${Math.random() * 900 - 450}deg`,
        color: ['#4da3ff', '#9dd0ff', '#ffffff', '#2563eb', '#cfe6ff'][i % 5],
        w: 6 + Math.random() * 6,
      })),
    [n],
  )
  return (
    <PhonePortal>
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-[90]">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-sm"
          style={{
            left: `${p.left}%`, width: p.w, height: p.w * 0.45, background: p.color,
            animation: `confetti ${p.dur}s ${p.delay}s cubic-bezier(.25,.6,.4,1) forwards`,
            ['--dx' as string]: p.dx, ['--rot' as string]: p.rot,
          }}
        />
      ))}
    </div>
    </PhonePortal>
  )
}

/** Animated number count-up */
export function CountUp({ value, dur = 700, fmt = (v: number) => String(Math.round(v)) }: { value: number; dur?: number; fmt?: (v: number) => string }) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const from = v
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur)
      const e = 1 - Math.pow(1 - k, 3)
      setV(from + (value - from) * e)
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <>{fmt(v)}</>
}

export const chartTooltip = {
  contentStyle: { background: '#141418', border: '1px solid #27272f', borderRadius: 12, fontSize: 12 },
  labelStyle: { color: '#8b8b96' },
  cursor: { stroke: '#3f3f46' },
}
