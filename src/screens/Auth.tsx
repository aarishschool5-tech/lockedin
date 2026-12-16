import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import App from '../App'
import { StoreProvider, DEMO_KEY, ONBOARD_BODY_KEY, type Mode } from '../lib/store'
import { authRedirectError, cachedState, cloudEnabled, createProfile, loadAccount, sb, usernameFree } from '../lib/cloud'
import type { State } from '../lib/types'
import { Avatar, Btn, Input, Label } from '../components/ui'
import { Icon } from '../components/Icon'
import { AVATARS } from '../lib/data'
import { pickImage } from '../lib/image'
import { PhotoCropper } from '../components/PhotoCropper'

const MODE_KEY = 'lockedin.mode'
const COLORS = ['#4da3ff', '#60a5fa', '#22d3ee', '#34d399', '#a78bfa', '#f472b6', '#fb923c', '#facc15']
const redirectTo = () => window.location.origin + window.location.pathname

/** Turns sign-in errors from Supabase or Google into something a person can act on */
function friendlyAuthError(m: string) {
  if (/signups? not allowed|signup.*disabled/i.test(m)) return "New accounts are switched off right now. Ask the LockedIn team to turn sign-ups back on."
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'Google sign-in is not switched on yet. Use email for now.'
  if (/access_denied|access denied/i.test(m)) return 'Google sign-in was cancelled or blocked. Try again, or use email.'
  if (/database error saving new user/i.test(m)) return 'Could not create your account (server error). Try again in a minute, or use email.'
  return m
}

/** Phone-sized frame used by the screens shown before the app opens */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="h-full w-full flex items-center justify-center sm:py-6">
      <div id="phone" className="relative h-full sm:h-[min(860px,100%)] w-full sm:w-[400px] bg-ink sm:rounded-[2.6rem] sm:border sm:border-zinc-800 sm:shadow-[0_30px_120px_-20px_rgba(77,163,255,.15)] overflow-hidden flex flex-col">
        <div className="aurora" aria-hidden />
        <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar">{children}</div>
      </div>
    </div>
  )
}

function Splash({ text = 'Loading…' }: { text?: string }) {
  return (
    <Frame>
      <div className="h-full grid place-items-center">
        <div className="text-center">
          <div className="text-4xl font-black italic uppercase">Locked<span className="text-gradient">In</span></div>
          <div className="mt-3 text-sm text-mute">{text}</div>
        </div>
      </div>
    </Frame>
  )
}

// ======================================================================
// Root: decides between demo, sign-in, first-time set-up and the app
// ======================================================================
export default function Root() {
  const [session, setSession] = useState<Session | null | undefined>(cloudEnabled ? undefined : null)
  const [demo, setDemo] = useState(() => !cloudEnabled || localStorage.getItem(MODE_KEY) === 'demo')
  const [recovering, setRecovering] = useState(false)

  useEffect(() => {
    if (!cloudEnabled) return
    const c = sb()
    void c.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = c.auth.onAuthStateChange((event, sess) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(sess)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return <Splash />
  if (recovering && session) return <NewPassword onDone={() => setRecovering(false)} />
  if (session) return <AccountApp key={session.user.id} session={session} />
  if (demo) {
    return (
      <StoreProvider mode={{ kind: 'demo' }}>
        <App onExitDemo={cloudEnabled ? () => { localStorage.removeItem(MODE_KEY); setDemo(false) } : undefined} />
      </StoreProvider>
    )
  }
  return <Welcome onDemo={() => { localStorage.setItem(MODE_KEY, 'demo'); setDemo(true) }} />
}

// ======================================================================
// Signed in: load the account (or set it up the first time)
// ======================================================================
function AccountApp({ session }: { session: Session }) {
  const uid = session.user.id
  const [state, setState] = useState<State | null>(() => cachedState(uid))
  const [needsProfile, setNeedsProfile] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setError(null)
    try {
      const p = await sb().from('profiles').select('id').eq('id', uid).maybeSingle()
      if (p.error) throw p.error
      if (!p.data) return setNeedsProfile(true)
      setNeedsProfile(false)
      setState(await loadAccount(uid, cachedState(uid)))
    } catch (e) {
      if (!cachedState(uid)) setError((e as Error).message || 'Could not reach the server')
    }
  }
  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  if (needsProfile) return <Onboarding session={session} onDone={() => { localStorage.setItem(ONBOARD_BODY_KEY, '1'); void load() }} />
  if (error && !state)
    return (
      <Frame>
        <div className="h-full grid place-items-center p-8 text-center">
          <div>
            <div className="text-lg font-black">Can't load your account</div>
            <div className="text-sm text-mute mt-2">{error}</div>
            <div className="mt-5 flex gap-2 justify-center">
              <Btn onClick={() => void load()}>Try again</Btn>
              <Btn variant="dark" onClick={() => void sb().auth.signOut()}>Sign out</Btn>
            </div>
          </div>
        </div>
      </Frame>
    )
  if (!state) return <Splash text="Loading your account…" />
  const mode: Mode = { kind: 'account', uid, email: session.user.email ?? undefined }
  return (
    <StoreProvider mode={mode} initial={state}>
      <App />
    </StoreProvider>
  )
}

// ======================================================================
// Welcome / sign in / sign up
// ======================================================================
function Welcome({ onDemo }: { onDemo: () => void }) {
  const [view, setView] = useState<'home' | 'signup' | 'login' | 'forgot'>('home')
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleErr, setGoogleErr] = useState<string | null>(authRedirectError ? friendlyAuthError(authRedirectError) : null)
  if (view !== 'home') return <EmailAuth view={view} setView={setView} />
  const google = async () => {
    if (googleBusy) return
    setGoogleBusy(true)
    setGoogleErr(null)
    const r = await sb().auth.signInWithOAuth({
      provider: 'google',
      // always show Google's account chooser, so any Gmail account can be picked (not just the one the browser is signed in to)
      options: { redirectTo: redirectTo(), queryParams: { prompt: 'select_account' } },
    })
    if (r.error) {
      setGoogleErr(friendlyAuthError(r.error.message))
      setGoogleBusy(false)
    }
  }
  return (
    <Frame>
      <div className="min-h-full flex flex-col px-6 pt-[max(env(safe-area-inset-top),28px)] pb-8">
        <div className="flex-1 flex flex-col justify-center stagger">
          <div className="h-20 w-20 rounded-[26px] btn-primary grid place-items-center shadow-[0_0_60px_rgba(77,163,255,.5)]">
            <Icon name="swords" size={44} stroke={2.4} />
          </div>
          <div className="mt-7 text-[56px] leading-[.85] font-black italic uppercase">
            Locked<span className="text-gradient">In</span>
          </div>
          <div className="mt-4 text-lg text-zinc-300 leading-snug max-w-[300px]">Battle your friends. Track every lift. Find out who's really locked in.</div>
        </div>
        <div className="space-y-3 stagger">
          <button onClick={() => void google()} className="w-full min-h-14 rounded-2xl bg-white text-black font-bold flex items-center justify-center gap-3 active:scale-[.98] transition cursor-pointer">
            <GoogleG /> {googleBusy ? 'Opening Google…' : 'Continue with Google'}
          </button>
          {googleErr && <div className="text-sm rounded-2xl px-4 py-3 bg-bad/10 text-bad">{googleErr}</div>}
          <Btn size="lg" className="w-full" onClick={() => setView('signup')}>Create account with email</Btn>
          <Btn size="lg" variant="dark" className="w-full" onClick={() => setView('login')}>I already have an account</Btn>
          <button onClick={onDemo} className="w-full py-3 text-sm text-mute hover:text-white cursor-pointer">Just looking? <span className="text-accent font-bold">Try the demo</span></button>
          <div className="text-[11px] text-zinc-500 text-center leading-relaxed">By continuing you agree to the Terms and Privacy Policy. You must be 13 or older.</div>
        </div>
      </div>
    </Frame>
  )
}

function EmailAuth({ view, setView }: { view: 'signup' | 'login' | 'forgot'; setView: (v: 'home' | 'signup' | 'login' | 'forgot') => void }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const canGo = validEmail && (view === 'forgot' || pw.length >= (view === 'signup' ? 8 : 1))

  const go = async () => {
    if (!canGo || busy) return
    setBusy(true)
    setMsg(null)
    const c = sb()
    try {
      if (view === 'signup') {
        const r = await c.auth.signUp({ email: email.trim(), password: pw, options: { emailRedirectTo: redirectTo() } })
        if (r.error) throw r.error
        if (!r.data.session) setMsg({ ok: true, text: `Check ${email.trim()} for a confirmation link, then come back and log in.` })
      } else if (view === 'login') {
        const r = await c.auth.signInWithPassword({ email: email.trim(), password: pw })
        if (r.error) throw r.error
      } else {
        const r = await c.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectTo() })
        if (r.error) throw r.error
        setMsg({ ok: true, text: 'If that email has an account, a reset link is on its way.' })
      }
    } catch (e) {
      const m = (e as Error).message
      setMsg({ ok: false, text: /invalid login/i.test(m) ? 'Wrong email or password.' : /not confirmed/i.test(m) ? 'Confirm your email first (check your inbox).' : friendlyAuthError(m) })
    } finally {
      setBusy(false)
    }
  }
  const title = view === 'signup' ? 'Create account' : view === 'login' ? 'Welcome back' : 'Reset password'
  return (
    <Frame>
      <div className="px-6 pt-[max(env(safe-area-inset-top),20px)] pb-8">
        <button onClick={() => setView('home')} className="-ml-2 h-11 w-11 grid place-items-center rounded-full hover:bg-white/[.06] cursor-pointer" aria-label="Back"><Icon name="back" /></button>
        <div className="mt-4 text-[40px] leading-none font-black italic uppercase">{title}</div>
        <div className="mt-8 space-y-4" onKeyDown={(e) => e.key === 'Enter' && void go()}>
          <div>
            <Label>Email</Label>
            <Input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {view !== 'forgot' && (
            <div>
              <Label>Password</Label>
              <Input type="password" autoComplete={view === 'signup' ? 'new-password' : 'current-password'} placeholder={view === 'signup' ? 'At least 8 characters' : 'Your password'} value={pw} onChange={(e) => setPw(e.target.value)} />
              {view === 'signup' && pw.length > 0 && pw.length < 8 && <div className="text-xs text-bad mt-1.5">{8 - pw.length} more characters</div>}
            </div>
          )}
          {msg && <div className={`text-sm rounded-2xl px-4 py-3 ${msg.ok ? 'bg-accent/10 text-sky' : 'bg-bad/10 text-bad'}`}>{msg.text}</div>}
          <Btn size="lg" className="w-full" disabled={!canGo || busy} onClick={() => void go()}>
            {busy ? 'One sec…' : view === 'signup' ? 'Create account' : view === 'login' ? 'Log in' : 'Send reset link'}
          </Btn>
          <div className="text-center text-sm text-mute space-y-2">
            {view === 'login' && <button className="text-accent font-bold cursor-pointer" onClick={() => setView('forgot')}>Forgot password?</button>}
            {view === 'login' && <div>New here? <button className="text-accent font-bold cursor-pointer" onClick={() => setView('signup')}>Create an account</button></div>}
            {view === 'signup' && <div>Have an account? <button className="text-accent font-bold cursor-pointer" onClick={() => setView('login')}>Log in</button></div>}
          </div>
        </div>
      </div>
    </Frame>
  )
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const save = async () => {
    const r = await sb().auth.updateUser({ password: pw })
    if (r.error) setErr(r.error.message)
    else onDone()
  }
  return (
    <Frame>
      <div className="px-6 pt-16 space-y-4">
        <div className="text-[40px] leading-none font-black italic uppercase">New password</div>
        <Input type="password" autoComplete="new-password" placeholder="At least 8 characters" value={pw} onChange={(e) => setPw(e.target.value)} />
        {err && <div className="text-sm text-bad">{err}</div>}
        <Btn size="lg" className="w-full" disabled={pw.length < 8} onClick={() => void save()}>Save password</Btn>
      </div>
    </Frame>
  )
}

// ======================================================================
// First-time set-up: username, name, avatar, bring device data
// ======================================================================
function Onboarding({ session, onDone }: { session: Session; onDone: () => void }) {
  const meta = session.user.user_metadata ?? {}
  const suggested = String(meta.full_name ?? meta.name ?? session.user.email?.split('@')[0] ?? '')
  const [name, setName] = useState(suggested.split(' ')[0] ?? '')
  const [username, setUsername] = useState(suggested.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20))
  const [avatar, setAvatar] = useState('🦁')
  const [color, setColor] = useState(COLORS[0])
  const [photo, setPhoto] = useState<string | undefined>(meta.avatar_url ? undefined : undefined)
  const [free, setFree] = useState<boolean | null>(null)
  const [carry, setCarry] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const hasDeviceData = !!localStorage.getItem(DEMO_KEY)
  const validU = /^[a-z0-9_]{3,20}$/.test(username)

  useEffect(() => {
    setFree(null)
    if (!validU) return
    const t = setTimeout(() => void usernameFree(username).then(setFree).catch(() => setFree(null)), 350)
    return () => clearTimeout(t)
  }, [username, validU])

  const [cropFile, setCropFile] = useState<File | null>(null)
  const upload = async () => {
    const f = await pickImage()
    if (f) setCropFile(f)
  }
  const finish = async () => {
    if (!validU || free === false || !name.trim() || busy) return
    setBusy(true)
    setErr(null)
    try {
      let device: State | null = null
      if (carry) {
        try { device = JSON.parse(localStorage.getItem(DEMO_KEY) ?? 'null') } catch { device = null }
      }
      await createProfile(session.user.id, { username, name: name.trim(), avatar, color, photo }, device)
      onDone()
    } catch (e) {
      const m = (e as Error).message
      setErr(/duplicate|unique/i.test(m) ? 'That username was just taken. Try another.' : m)
      setBusy(false)
    }
  }
  return (
    <Frame>
      <div className="px-6 pt-[max(env(safe-area-inset-top),24px)] pb-10 space-y-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[.16em] text-sky/80">Step 1 of 2</div>
          <div className="mt-1 text-[40px] leading-none font-black italic uppercase">Set up your profile</div>
          <div className="text-sm text-mute mt-2">This is how friends find you and see you on leaderboards.</div>
        </div>

        <div className="flex items-center gap-4">
          <button onClick={() => void upload()} className="relative cursor-pointer" aria-label="Upload a profile photo">
            <Avatar p={{ avatar, color, photo }} size={84} ring />
            <span className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full btn-primary grid place-items-center"><Icon name="camera" size={16} /></span>
          </button>
          <div className="flex-1">
            <div className="flex flex-wrap gap-1.5">
              {AVATARS.slice(0, 8).map((a) => (
                <button key={a} onClick={() => { setAvatar(a); setPhoto(undefined) }} className={`h-9 w-9 rounded-xl text-lg cursor-pointer ${avatar === a && !photo ? 'bg-accent/20 border border-accent' : 'bg-white/[.04]'}`}>{a}</button>
              ))}
            </div>
            <div className="flex gap-1.5 mt-2">
              {COLORS.map((c) => (
                <button key={c} onClick={() => setColor(c)} aria-label={`Color ${c}`} className={`h-6 w-6 rounded-full cursor-pointer ${color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-ink' : ''}`} style={{ background: c }} />
              ))}
            </div>
          </div>
        </div>

        <div>
          <Label>Name</Label>
          <Input value={name} maxLength={30} placeholder="What friends call you" onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label>Username</Label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-mute">@</span>
            <Input value={username} maxLength={20} className="!pl-8" autoCapitalize="none" autoCorrect="off" onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} />
          </div>
          <div className={`text-xs mt-1.5 ${!validU ? 'text-mute' : free === false ? 'text-bad' : free ? 'text-sky' : 'text-mute'}`}>
            {!validU ? '3–20 letters, numbers or _' : free === false ? 'Taken. Try another.' : free ? '✓ Available' : 'Checking…'}
          </div>
        </div>

        {hasDeviceData && (
          <button onClick={() => setCarry(!carry)} className={`w-full text-left rounded-2xl border p-4 flex gap-3 cursor-pointer transition ${carry ? 'border-accent bg-accent/10' : 'border-white/10 bg-white/[.03]'}`}>
            <span className={`mt-0.5 h-5 w-5 rounded-md border grid place-items-center shrink-0 ${carry ? 'btn-primary border-transparent' : 'border-white/30'}`}>{carry && <Icon name="check" size={14} stroke={3} />}</span>
            <span>
              <span className="font-bold block">Bring my data from this device</span>
              <span className="text-xs text-mute">Copies your workouts, weigh-ins, meals and split. Note: this includes the demo's made-up history if you never reset it.</span>
            </span>
          </button>
        )}

        {err && <div className="text-sm text-bad">{err}</div>}
        <Btn size="lg" className="w-full" disabled={!validU || free === false || !name.trim() || busy} onClick={() => void finish()}>
          {busy ? 'Creating…' : 'Next: body & goal'}
        </Btn>
        <button onClick={() => void sb().auth.signOut()} className="w-full text-sm text-mute cursor-pointer">Use a different account</button>
        {cropFile && <PhotoCropper file={cropFile} onDone={(url) => { setCropFile(null); if (url) setPhoto(url) }} />}
      </div>
    </Frame>
  )
}

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}
