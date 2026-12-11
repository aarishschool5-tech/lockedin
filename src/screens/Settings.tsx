import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { deleteAccount, sb } from '../lib/cloud'
import { newVersionAvailable, reloadApp } from '../lib/updates'
import { splitName } from './Train'
import { useNav, ScreenHeader, Toggle, Segmented, Btn, Input } from '../components/ui'
import { Icon } from '../components/Icon'
import { askPermission, notify, notifyPrefs, permission, type NotifyPrefs } from '../lib/notify'
import { pushError, pushReady, schedulePush, syncPush } from '../lib/push'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-bold uppercase tracking-[.14em] text-mute mb-2 px-1">{title}</div>
      <div className="rounded-3xl surface divide-y divide-white/[.06] overflow-hidden">{children}</div>
    </div>
  )
}

function Row({ label, sub, right, onClick, danger }: { label: string; sub?: string; right?: ReactNode; onClick?: () => void; danger?: boolean }) {
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp onClick={onClick} className={`w-full flex items-center gap-3 px-4 py-3.5 min-h-14 text-left transition ${onClick ? 'hover:bg-white/[.04] active:bg-white/[.06] cursor-pointer' : ''}`}>
      <div className="flex-1 min-w-0">
        <div className={`text-sm font-semibold ${danger ? 'text-bad' : ''}`}>{label}</div>
        {sub && <div className="text-xs text-mute mt-0.5">{sub}</div>}
      </div>
      {right ?? (onClick ? <Icon name="right" size={16} className="text-zinc-600" /> : null)}
    </Comp>
  )
}

export default function Settings() {
  const { s, set, reset, toast, mode, syncing } = useStore()
  const nav = useNav()
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [delText, setDelText] = useState('')
  const [upd8, setUpd8] = useState<string | null>(null)
  const [key, setKey] = useState(s.settings.usdaKey ?? '')
  const st = s.settings
  const upd = (patch: Partial<typeof st>) => set((x) => ({ ...x, settings: { ...x.settings, ...patch } }))
  const setPriv = (k: keyof typeof st.privacy, v: boolean) => upd({ privacy: { ...st.privacy, [k]: v } })

  const exportData = () => {
    const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `lockedin-data-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="pb-12">
      <ScreenHeader title="Settings" onBack={nav.pop} />
      <div className="px-5 pt-5 space-y-6 stagger">
        {mode.kind === 'account' ? (
          <Section title="Signed in">
            <Row label={mode.email ?? s.people[s.meId].handle} sub={syncing ? 'Saving…' : 'All changes saved to your account'} />
            <Row label="Sign out" onClick={() => void sb().auth.signOut()} />
          </Section>
        ) : nav.onExitDemo ? (
          <Section title="Demo mode">
            <div className="px-4 py-3 text-sm text-mute">You're exploring with made-up friends. Create an account to battle real people.</div>
            <Row label="Create account or log in" onClick={nav.onExitDemo} />
          </Section>
        ) : null}

        <Section title="Account">
          <Row label="Profile" sub="Photo, name, friends" onClick={() => nav.push({ kind: 'profile' })} />
          <Row label="Body & goal" sub="Height, weight, goal, activity level" onClick={() => nav.push({ kind: 'bodyGoal' })} />
          <Row label="Training split" sub={s.schedules[s.meId].template === 'None' ? 'Not set up' : splitName(s.schedules[s.meId])} onClick={() => nav.push({ kind: 'splitEditor' })} />
        </Section>

        <Section title="Preferences">
          <Row label="Units" right={<div className="w-28"><Segmented options={[{ v: 'lb', label: 'lb' }, { v: 'kg', label: 'kg' }]} value={st.unit} onChange={(v) => upd({ unit: v })} /></div>} />
          <Row label="Rest timer" sub="Starts after each completed set" right={<div className="w-40"><Segmented options={['60', '90', '120', '180'].map((v) => ({ v, label: `${v}s` }))} value={String(st.restSec)} onChange={(v) => upd({ restSec: Number(v) })} /></div>} />
          <Row label="Notifications" sub={st.notifications ? 'Rest timer, battles, streak reminders' : 'Off'} onClick={() => nav.push({ kind: 'notifications' })} />
        </Section>

        <Section title="Privacy: what friends can see">
          <Row label="Body weight" right={<Toggle on={st.privacy.weight} onChange={(v) => setPriv('weight', v)} />} />
          <Row label="Progress photos" right={<Toggle on={st.privacy.photos} onChange={(v) => setPriv('photos', v)} />} />
          <Row label="Calories & meals" right={<Toggle on={st.privacy.calories} onChange={(v) => setPriv('calories', v)} />} />
          <div className="px-4 py-3 text-xs text-mute">Your lifts, workouts and Locked-In Score are always visible to your squad. That's how the competition works.</div>
        </Section>

        <Section title="Food database">
          <div className="px-4 py-3.5 space-y-2">
            <div className="text-sm font-semibold">USDA API key</div>
            <div className="text-xs text-mute">Optional. Without one, the app uses a shared demo key with a low hourly limit. A free key from api.data.gov removes the limit.</div>
            <div className="flex gap-2">
              <Input placeholder="Paste key" value={key} onChange={(e) => setKey(e.target.value)} />
              <Btn size="sm" onClick={() => { upd({ usdaKey: key.trim() || undefined }); toast('Saved') }}>Save</Btn>
            </div>
          </div>
        </Section>

        <Section title="Your data">
          <Row label="Export my data" sub="Download everything as a JSON file" onClick={exportData} />
          {mode.kind === 'account' ? (
            confirmDelete ? (
              <div className="px-4 py-3 space-y-2">
                <div className="text-sm text-bad">This permanently deletes your account, workouts, meals, battles and squads. It can't be undone. Type DELETE to confirm.</div>
                <Input value={delText} onChange={(e) => setDelText(e.target.value)} placeholder="DELETE" />
                <div className="flex gap-2">
                  <Btn variant="ghost" className="flex-1" onClick={() => { setConfirmDelete(false); setDelText('') }}>Cancel</Btn>
                  <Btn variant="danger" className="flex-1" disabled={delText !== 'DELETE'} onClick={() => void deleteAccount().catch(() => toast('Could not delete. Try again.'))}>Delete forever</Btn>
                </div>
              </div>
            ) : (
              <Row label="Delete account" sub="Permanently erase your account and data" danger onClick={() => setConfirmDelete(true)} />
            )
          ) : confirmReset ? (
            <div className="px-4 py-3 flex gap-2">
              <Btn variant="ghost" className="flex-1" onClick={() => setConfirmReset(false)}>Cancel</Btn>
              <Btn variant="danger" className="flex-1" onClick={() => { reset(); toast('Demo data restored'); nav.setTab('home') }}>Erase & reseed</Btn>
            </div>
          ) : (
            <Row label="Reset demo data" sub="Erases what you've logged on this device" danger onClick={() => setConfirmReset(true)} />
          )}
        </Section>

        <Section title="Legal">
          <Row label="Terms of Service" onClick={() => nav.push({ kind: 'legal', doc: 'terms' })} />
          <Row label="Privacy Policy" onClick={() => nav.push({ kind: 'legal', doc: 'privacy' })} />
          <Row label="Health & safety disclaimer" onClick={() => nav.push({ kind: 'legal', doc: 'health' })} />
          <Row label="Data sources & licenses" onClick={() => nav.push({ kind: 'legal', doc: 'data' })} />
        </Section>

        <Section title="App">
          <Row label="Check for updates" sub={upd8 ?? 'The app also updates itself when you open it'} onClick={async () => {
            setUpd8('Checking…')
            if (await newVersionAvailable()) { setUpd8('Updating…'); reloadApp() } else setUpd8("You're on the latest version")
          }} />
        </Section>

        <div className="text-center text-xs text-mute">LockedIn · v0.3</div>
      </div>
    </div>
  )
}

const HOURS = [12, 15, 17, 18, 19, 20, 21]
const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`

export function Notifications() {
  const { s, set, toast, mode } = useStore()
  const nav = useNav()
  const st = s.settings
  const p = notifyPrefs(s)
  const account = mode.kind === 'account'
  const [perm, setPerm] = useState(permission())
  const upd = (patch: Partial<typeof st>) => set((x) => ({ ...x, settings: { ...x.settings, ...patch } }))
  const setP = (patch: Partial<NotifyPrefs>) => upd({ notify: { ...p, ...patch } })

  const [bg, setBg] = useState<'checking' | 'on' | 'off'>(pushReady() ? 'on' : 'checking')
  const recheck = async () => {
    if (mode.kind !== 'account') return
    setBg('checking')
    setBg((await syncPush(mode.uid, { on: st.notifications, rest: p.rest, battles: p.battles, streak: p.streak })) ? 'on' : 'off')
  }
  useEffect(() => {
    if (account && perm === 'granted' && st.notifications) void recheck()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, perm, st.notifications])

  const turnOn = async () => {
    const r = await askPermission()
    setPerm(r)
    return r
  }
  const setMaster = async (v: boolean) => {
    upd({ notifications: v })
    if (v && perm === 'default') await turnOn()
  }
  const permText =
    perm === 'granted' ? (account ? 'Allowed. Alerts arrive even when LockedIn is closed.' : 'Allowed. Alerts arrive while LockedIn is open or in the background. Sign in to get them when it is closed.')
      : perm === 'denied' ? "Blocked by your browser. You'll still see alerts inside the app. To get them in the background, allow notifications for this site in your browser or phone settings."
        : perm === 'unsupported' ? "This browser can't show notifications. On iPhone, add LockedIn to your Home Screen first (Share → Add to Home Screen), then open it from there."
          : 'Not allowed yet. You will only see alerts while the app is open.'

  return (
    <div className="pb-12">
      <ScreenHeader title="Notifications" onBack={nav.pop} />
      <div className="px-5 pt-5 space-y-6 stagger">
        <Section title="General">
          <Row label="Allow notifications" sub="Turn all LockedIn alerts on or off" right={<Toggle on={st.notifications} onChange={(v) => void setMaster(v)} />} />
          <div className="px-4 py-3 text-xs text-mute">{permText}</div>
          {st.notifications && perm === 'default' && <Row label="Allow background alerts" sub="Your browser will ask for permission" onClick={() => void turnOn()} />}
          {st.notifications && perm === 'granted' && account && (
            <Row
              label="Alerts when LockedIn is closed"
              sub={bg === 'checking' ? 'Checking…' : bg === 'on' ? 'Connected' : `Not connected. ${pushError()} Tap to retry.`}
              right={<span className={`text-xs font-bold ${bg === 'on' ? 'text-emerald-400' : bg === 'off' ? 'text-bad' : 'text-mute'}`}>{bg === 'on' ? 'On' : bg === 'off' ? 'Off' : ''}</span>}
              onClick={() => void recheck()}
            />
          )}
          {st.notifications && perm === 'granted' && (
            <Row
              label="Send a test notification"
              sub={account && pushReady() ? 'Arrives in 10 seconds. Lock your phone or switch apps to check it works when LockedIn is closed.' : undefined}
              onClick={() => {
                if (mode.kind === 'account' && pushReady()) {
                  void schedulePush(mode.uid, { to: mode.uid, kind: 'rest', tag: 'test', at: Date.now() + 10_000, title: 'LockedIn', body: 'Notifications are working 🔒' })
                  toast('Test coming in 10 seconds')
                } else void notify('LockedIn', 'Notifications are working 🔒', 'test').then((ok) => toast(ok ? 'Sent' : "Couldn't send. Check your browser settings."))
              }}
            />
          )}
        </Section>

        <div className={st.notifications ? '' : 'opacity-40 pointer-events-none'}>
          <Section title="Alerts">
            <Row label="Rest timer" sub="When your rest between sets is over" right={<Toggle on={p.rest} onChange={(v) => setP({ rest: v })} />} />
            <Row label="Battle updates" sub="When your battle mate passes you in a battle's score" right={<Toggle on={p.battles} onChange={(v) => setP({ battles: v })} />} />
            <Row label="Streak reminders" sub="If you have a streak going and haven't done today's scheduled workout" right={<Toggle on={p.streak} onChange={(v) => setP({ streak: v })} />} />
            {p.streak && (
              <div className="px-4 py-3.5 space-y-2">
                <div className="text-sm font-semibold">Remind me after</div>
                <Segmented options={HOURS.map((h) => ({ v: String(h), label: hourLabel(h) }))} value={String(p.streakHour)} onChange={(v) => setP({ streakHour: Number(v) })} />
              </div>
            )}
          </Section>
        </div>

        <div className="px-1 text-xs text-mute leading-relaxed">On iPhone, notifications only work when LockedIn is opened from its Home Screen icon.</div>
      </div>
    </div>
  )
}

const DOCS: Record<'terms' | 'privacy' | 'health' | 'data', { title: string; body: [string, string][] }> = {
  terms: {
    title: 'Terms of Service',
    body: [
      ['Using LockedIn', 'LockedIn is a fitness tracking and friendly competition app. By using it you agree to these terms. You must be at least 13 years old (or the minimum age in your country) to use the app.'],
      ['Your account and content', 'You are responsible for what you log and post, including messages and photos in battles. Do not post content that is illegal, harassing, hateful, sexually explicit or that you do not have the rights to.'],
      ['Fair play', 'Battles and leaderboards are for fun. Logging fake lifts or workouts to win may lead to removal from groups or suspension.'],
      ['Trash talk', 'Keep it competitive, not cruel. We may remove messages or accounts that bully or threaten other users.'],
      ['No warranty', 'The app is provided "as is". Scores, calorie targets and nutrition data are estimates and may be inaccurate.'],
      ['Changes', 'We may update these terms. If changes are significant, we will let you know in the app.'],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    body: [
      ['What we store', 'Your profile (name, photo), body stats, workouts, meals, body weight, progress photos and battle messages.'],
      ['Where it lives', 'In this prototype, everything is stored only on this device, in your browser. Nothing is sent to a LockedIn server.'],
      ['Food search', 'When you search for food online, your search text is sent to USDA FoodData Central and Open Food Facts to find matching foods. No other personal data is sent.'],
      ['What friends see', 'Your squad can see your lifts, workouts and Locked-In Score. Body weight, progress photos and calories are shared only if you turn them on in Settings.'],
      ['Health data', 'Weight, measurements and nutrition are sensitive. We will never sell your data or use it for advertising.'],
      ['Your rights', 'You can export or erase your data at any time from Settings.'],
    ],
  },
  health: {
    title: 'Health & safety',
    body: [
      ['Not medical advice', 'LockedIn provides general fitness information. It is not a substitute for advice from a doctor, dietitian or qualified coach.'],
      ['Check with a professional', 'Talk to a healthcare provider before starting a new training or nutrition program, especially if you have a medical condition, injury, are pregnant, or are under 18.'],
      ['Train safely', 'Use proper form, a spotter for heavy lifts and appropriate safety equipment. Stop if you feel pain, dizziness or shortness of breath.'],
      ['Calorie targets', 'Targets are estimates from a standard formula (Mifflin-St Jeor). They never drop below 1,200 kcal (women) or 1,500 kcal (men). Very low-calorie diets should be medically supervised.'],
      ['Competition', 'Battles are meant to motivate, not to push you past safe limits. Rest days count toward your streak for a reason.'],
    ],
  },
  data: {
    title: 'Data sources & licenses',
    body: [
      ['USDA FoodData Central', 'Generic food nutrition data from the U.S. Department of Agriculture, Agricultural Research Service. Public domain.'],
      ['Open Food Facts', 'Branded product data from Open Food Facts (openfoodfacts.org), a crowdsourced database available under the Open Database License (ODbL). Data may contain errors; check labels when it matters.'],
      ['Estimated 1RM', 'Calculated with the Epley formula.'],
      ['Relative strength', 'Uses the DOTS coefficient to compare lifters of different body weights.'],
      ['Open-source software', 'Built with React, Vite, Tailwind CSS and Recharts (MIT licensed).'],
    ],
  },
}

export function Legal({ doc }: { doc: keyof typeof DOCS }) {
  const nav = useNav()
  const d = DOCS[doc]
  return (
    <div className="pb-12">
      <ScreenHeader title={d.title} onBack={nav.pop} />
      <div className="px-5 pt-4 space-y-5">
        <div className="rounded-xl bg-accent/10 border border-accent/30 px-3 py-2 text-xs text-sky">Draft for the prototype. Have a lawyer review before a public launch.</div>
        {d.body.map(([h, p]) => (
          <div key={h}>
            <div className="font-bold mb-1">{h}</div>
            <p className="text-sm text-zinc-400 leading-relaxed">{p}</p>
          </div>
        ))}
        <div className="text-xs text-mute">Last updated {new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</div>
      </div>
    </div>
  )
}
