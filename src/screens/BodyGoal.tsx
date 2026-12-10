import { useState, type ReactNode } from 'react'
import { useStore } from '../lib/store'
import { useNav, Btn, ScreenHeader } from '../components/ui'
import NumField from '../components/NumField'
import { nutritionTargets, weightOn } from '../lib/score'
import { roundW, fromDisp, todayStr, cmToIn } from '../lib/util'
import type { Goal, Person, Sex } from '../lib/types'

const ACTIVITY: { v: number; label: string; desc: string }[] = [
  { v: 1.2, label: 'Not very active', desc: 'Desk job, little walking outside of workouts' },
  { v: 1.375, label: 'Lightly active', desc: 'On your feet part of the day (teacher, retail)' },
  { v: 1.55, label: 'Active', desc: 'On your feet most of the day (server, nurse)' },
  { v: 1.725, label: 'Very active', desc: 'Physically demanding job (construction, courier)' },
]

const EXPERIENCE: { v: NonNullable<Person['experience']>; label: string; desc: string }[] = [
  { v: 'beginner', label: 'Beginner', desc: 'Less than 1 year of consistent lifting' },
  { v: 'intermediate', label: 'Intermediate', desc: '1–3 years, you know the main lifts' },
  { v: 'advanced', label: 'Advanced', desc: '3+ years, progress comes slowly' },
]

function Option({ on, onClick, title, desc }: { on: boolean; onClick: () => void; title: string; desc?: string }) {
  return (
    <button onClick={onClick} className={`w-full text-left rounded-2xl border px-4 py-3.5 transition cursor-pointer ${on ? 'border-accent bg-accent/10' : 'border-line bg-card hover:bg-card2'}`}>
      <div className="flex items-center gap-3">
        <span className={`h-5 w-5 rounded-full border-2 grid place-items-center shrink-0 ${on ? 'border-accent' : 'border-zinc-600'}`}>{on && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}</span>
        <div>
          <div className="font-bold">{title}</div>
          {desc && <div className="text-xs text-mute mt-0.5">{desc}</div>}
        </div>
      </div>
    </button>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-bold text-mute mb-1.5">{label}</div>
      {children}
    </div>
  )
}

export default function BodyGoal() {
  const { s, set, toast } = useStore()
  const nav = useNav()
  const me = s.people[s.meId]
  const u = s.settings.unit
  const imperial = u === 'lb'

  const [goal, setGoal] = useState<Goal>(me.goal)
  const [rate, setRate] = useState<number>(Math.abs(me.rateKgWk ?? (me.goal === 'cut' ? 0.45 : 0.25)))
  const [activity, setActivity] = useState(me.activity)
  const [sex, setSex] = useState<Sex>(me.sex)
  const [age, setAge] = useState<number | undefined>(me.age)
  const totalIn = Math.round(cmToIn(me.heightCm))
  const [ft, setFt] = useState<number | undefined>(Math.floor(totalIn / 12))
  const [inch, setInch] = useState<number | undefined>(totalIn % 12)
  const [cm, setCm] = useState<number | undefined>(Math.round(me.heightCm))
  const [weight, setWeight] = useState<number | undefined>(roundW(weightOn(s, s.meId), u))
  const [goalW, setGoalW] = useState<number | undefined>(roundW(me.goalWeightKg, u))
  const [exp, setExp] = useState<NonNullable<Person['experience']>>(me.experience ?? 'intermediate')
  const [step, setStep] = useState(0)

  const heightCm = imperial ? ((ft ?? 0) * 12 + (inch ?? 0)) * 2.54 : cm ?? 0
  const weightKg = fromDisp(weight ?? 0, u)
  const signedRate = goal === 'cut' ? -rate : goal === 'bulk' ? rate : 0
  const rates = goal === 'cut' ? [0.23, 0.45, 0.68, 0.91] : [0.11, 0.23, 0.34, 0.45]
  const rateLabel = (kg: number) => (imperial ? `${+(kg * 2.20462).toFixed(2)} lb` : `${+kg.toFixed(2)} kg`)

  const steps: { title: string; sub: string; valid: boolean; body: ReactNode }[] = [
    {
      title: "What's your goal?", sub: 'This sets your daily calories.', valid: true,
      body: (
        <div className="space-y-2.5">
          <Option on={goal === 'cut'} onClick={() => setGoal('cut')} title="Lose weight" desc="Cut fat while keeping your strength" />
          <Option on={goal === 'maintain'} onClick={() => setGoal('maintain')} title="Maintain weight" desc="Recomp and get stronger at the same weight" />
          <Option on={goal === 'bulk'} onClick={() => setGoal('bulk')} title="Gain weight" desc="Lean bulk to build muscle" />
        </div>
      ),
    },
    ...(goal !== 'maintain'
      ? [{
          title: `How fast do you want to ${goal === 'cut' ? 'lose' : 'gain'}?`, sub: 'Per week. Slower keeps more muscle.', valid: true,
          body: (
            <div className="space-y-2.5">
              {rates.map((r, i) => (
                <Option key={r} on={Math.abs(rate - r) < 0.01} onClick={() => setRate(r)} title={`${rateLabel(r)} per week`} desc={i === (goal === 'cut' ? 1 : 1) ? 'Recommended' : i === rates.length - 1 ? 'Aggressive' : undefined} />
              ))}
            </div>
          ),
        }]
      : []),
    {
      title: 'How active are you?', sub: 'Outside of your workouts.', valid: true,
      body: <div className="space-y-2.5">{ACTIVITY.map((a) => <Option key={a.v} on={activity === a.v} onClick={() => setActivity(a.v)} title={a.label} desc={a.desc} />)}</div>,
    },
    {
      title: 'About you', sub: 'Used to estimate how much you burn.', valid: !!age && age >= 13 && age < 100 && heightCm > 100,
      body: (
        <div className="space-y-4">
          <Field label="Sex">
            <div className="grid grid-cols-2 gap-2">
              <Option on={sex === 'M'} onClick={() => setSex('M')} title="Male" />
              <Option on={sex === 'F'} onClick={() => setSex('F')} title="Female" />
            </div>
          </Field>
          <Field label="Age"><NumField value={age} onCommit={setAge} className="!text-lg !py-3" /></Field>
          <Field label="Height">
            {imperial ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="relative"><NumField value={ft} onCommit={setFt} className="!text-lg !py-3" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mute">ft</span></div>
                <div className="relative"><NumField value={inch} onCommit={setInch} className="!text-lg !py-3" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mute">in</span></div>
              </div>
            ) : (
              <div className="relative"><NumField value={cm} onCommit={setCm} className="!text-lg !py-3" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mute">cm</span></div>
            )}
          </Field>
        </div>
      ),
    },
    {
      title: 'Your weight', sub: 'Where you are and where you want to be.', valid: !!weight && !!goalW && weight > 30 && goalW > 30,
      body: (
        <div className="space-y-4">
          <Field label={`Current weight (${u})`}><NumField value={weight} onCommit={setWeight} step={0.1} className="!text-lg !py-3" /></Field>
          <Field label={`Goal weight (${u})`}><NumField value={goalW} onCommit={setGoalW} step={0.1} className="!text-lg !py-3" /></Field>
          {goal === 'cut' && goalW && weight && goalW > weight && <div className="text-xs text-bad">Your goal weight is above your current weight but your goal is to lose.</div>}
          {goal === 'bulk' && goalW && weight && goalW < weight && <div className="text-xs text-bad">Your goal weight is below your current weight but your goal is to gain.</div>}
        </div>
      ),
    },
    {
      title: 'Training experience', sub: 'Helps set expectations for progress.', valid: true,
      body: <div className="space-y-2.5">{EXPERIENCE.map((e) => <Option key={e.v} on={exp === e.v} onClick={() => setExp(e.v)} title={e.label} desc={e.desc} />)}</div>,
    },
  ]

  const isResult = step === steps.length
  const t = nutritionTargets({ sex, age: age ?? 25, heightCm, activity, goal, rateKgWk: signedRate }, weightKg || 70)

  const save = () => {
    set((x) => ({
      ...x,
      people: { ...x.people, [x.meId]: { ...x.people[x.meId], goal, rateKgWk: signedRate, activity, sex, age: age ?? 25, heightCm, goalWeightKg: fromDisp(goalW ?? 0, u), experience: exp } },
      weights: [...x.weights.filter((w) => !(w.userId === x.meId && w.date === todayStr())), { userId: x.meId, date: todayStr(), kg: Math.round(weightKg * 10) / 10 }],
    }))
    toast('Plan updated')
    nav.pop()
  }

  const cur = steps[step]
  return (
    <div className="min-h-full flex flex-col pb-8">
      <ScreenHeader title="Body & goal" sub={isResult ? 'Your plan' : `Step ${step + 1} of ${steps.length}`} onBack={() => (step === 0 ? nav.pop() : setStep(step - 1))} />
      <div className="h-1 bg-card2"><div className="h-full bg-accent transition-all duration-500" style={{ width: `${(Math.min(step, steps.length) / steps.length) * 100}%` }} /></div>
      <div className="flex-1 px-5 pt-6">
        {isResult ? (
          <div className="animate-fadein">
            <div className="text-center">
              <div className="text-sm text-mute">Your daily calorie target</div>
              <div className="text-6xl font-black italic num text-accent mt-1">{t.kcal.toLocaleString()}</div>
              <div className="text-sm text-mute">calories per day</div>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-6">
              {[['Protein', t.protein], ['Carbs', t.carbs], ['Fat', t.fat]].map(([l, v]) => (
                <div key={l} className="rounded-2xl bg-card border border-line p-3 text-center">
                  <div className="text-xl font-black num">{v}g</div>
                  <div className="text-xs text-mute">{l}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 text-sm text-mute leading-relaxed text-center">
              {goal === 'maintain'
                ? 'This should keep your weight steady.'
                : `At this target you should ${goal === 'cut' ? 'lose' : 'gain'} about ${rateLabel(rate)} per week${goalW && weight ? `, reaching ${goalW} ${u} in about ${Math.max(1, Math.round(Math.abs(fromDisp(goalW - weight, u)) / rate))} weeks` : ''}.`}
            </div>
          </div>
        ) : (
          <div key={step} className="animate-fadein">
            <div className="text-2xl font-black tracking-tight">{cur.title}</div>
            <div className="text-sm text-mute mb-5">{cur.sub}</div>
            {cur.body}
          </div>
        )}
      </div>
      <div className="px-5 pt-6">
        {isResult ? (
          <Btn size="lg" className="w-full" onClick={save}>Save my plan</Btn>
        ) : (
          <Btn size="lg" className="w-full" disabled={!cur.valid} onClick={() => setStep(step + 1)}>{step === steps.length - 1 ? 'See my plan' : 'Next'}</Btn>
        )}
      </div>
    </div>
  )
}

