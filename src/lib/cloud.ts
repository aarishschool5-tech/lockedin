// Supabase connection: loading an account's data into the app's State, and saving changes back.
// The rest of the app keeps working on State exactly as in demo mode; this file translates.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Battle, BattleMsg, FoodEntry, Group, Person, State, WeightEntry, Workout } from './types'
import { computeScore, dotsScore, record, scoreChange, streak } from './score'

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const cloudEnabled = !!(URL && KEY)

/** If a sign-in redirect (Google, email link) came back with an error, read it before the client tidies the URL. */
function readAuthRedirectError(): string | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const err = hash.get('error') ?? params.get('error')
  if (!err) return null
  const desc = hash.get('error_description') ?? params.get('error_description') ?? err
  // remove the error from the address bar so a refresh doesn't show it again
  window.history.replaceState(null, '', window.location.pathname)
  return desc.replace(/\+/g, ' ')
}
export const authRedirectError = readAuthRedirectError()
export const supabase: SupabaseClient | null = cloudEnabled ? createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null
export const sb = () => {
  if (!supabase) throw new Error('Accounts are not set up')
  return supabase
}

// ---------- row shapes ----------
export interface ProfileRow {
  id: string
  username: string
  name: string
  avatar: string
  color: string
  photo: string | null
  tagline: string
  privacy: { weight: boolean; photos: boolean; calories: boolean }
}
type Details = Pick<Person, 'sex' | 'age' | 'heightCm' | 'activity' | 'goal' | 'goalWeightKg' | 'rateKgWk' | 'experience'>

const DEFAULT_DETAILS: Details = { sex: 'M', age: 25, heightCm: 178, activity: 1.55, goal: 'maintain', goalWeightKg: 80 }
const DEFAULT_SCHEDULE = () => ({ template: 'None', days: Array.from({ length: 7 }, () => ({ label: 'Rest', exIds: [] as string[] })) })

export const toPerson = (p: ProfileRow, d?: Partial<Details> | null): Person => ({
  id: p.id,
  name: p.name || p.username,
  handle: '@' + p.username,
  avatar: p.avatar,
  color: p.color,
  tagline: p.tagline,
  photo: p.photo ?? undefined,
  ...DEFAULT_DETAILS,
  ...(d ?? {}),
})

const detailsOf = (p: Person): Details => ({
  sex: p.sex, age: p.age, heightCm: p.heightCm, activity: p.activity, goal: p.goal,
  goalWeightKg: p.goalWeightKg, rateKgWk: p.rateKgWk, experience: p.experience,
})

const cacheKey = (uid: string) => `lockedin.acct.${uid}`
export function cachedState(uid: string): State | null {
  try {
    const raw = localStorage.getItem(cacheKey(uid))
    return raw ? (JSON.parse(raw) as State) : null
  } catch {
    return null
  }
}
export function cacheState(s: State) {
  try {
    localStorage.setItem(cacheKey(s.meId), JSON.stringify(s))
  } catch {
    /* quota */
  }
}

// ---------- load everything this account can see ----------
export async function loadAccount(uid: string, prev?: State | null): Promise<State> {
  const c = sb()
  const [fr, gm, bt] = await Promise.all([
    c.from('friendships').select('*').eq('status', 'accepted').or(`requester.eq.${uid},addressee.eq.${uid}`),
    c.from('group_members').select('group_id').eq('user_id', uid),
    c.from('battles').select('*').or(`a.eq.${uid},b.eq.${uid}`),
  ])
  for (const r of [fr, gm, bt]) if (r.error) throw r.error
  const friendIds = (fr.data ?? []).map((f) => (f.requester === uid ? f.addressee : f.requester)) as string[]
  const groupIds = (gm.data ?? []).map((g) => g.group_id as string)

  const [groupsQ, membersQ, msgsQ] = await Promise.all([
    groupIds.length ? c.from('groups').select('*').in('id', groupIds) : Promise.resolve({ data: [], error: null }),
    groupIds.length ? c.from('group_members').select('*').in('group_id', groupIds) : Promise.resolve({ data: [], error: null }),
    (bt.data ?? []).length ? c.from('battle_messages').select('*').in('battle_id', (bt.data ?? []).map((b) => b.id)).order('created_at') : Promise.resolve({ data: [], error: null }),
  ])
  for (const r of [groupsQ, membersQ, msgsQ]) if (r.error) throw r.error

  const ids = new Set<string>([uid, ...friendIds])
  for (const m of membersQ.data ?? []) ids.add(m.user_id)
  for (const b of bt.data ?? []) { ids.add(b.a); ids.add(b.b) }
  const idList = [...ids]

  const [profQ, detQ, trQ, bodyQ, nutQ, privQ] = await Promise.all([
    c.from('profiles').select('*').in('id', idList),
    c.from('details').select('*').in('user_id', idList),
    c.from('training').select('*').in('user_id', idList),
    c.from('body').select('*').in('user_id', idList),
    c.from('nutrition').select('*').in('user_id', idList),
    c.from('private_data').select('*').eq('user_id', uid).maybeSingle(),
  ])
  for (const r of [profQ, detQ, trQ, bodyQ, nutQ, privQ]) if (r.error) throw r.error

  const det = new Map((detQ.data ?? []).map((d) => [d.user_id, d.data]))
  const people: Record<string, Person> = {}
  const myProfile = (profQ.data ?? []).find((p) => p.id === uid) as ProfileRow | undefined
  for (const p of (profQ.data ?? []) as ProfileRow[]) people[p.id] = toPerson(p, det.get(p.id))

  const schedules: State['schedules'] = {}
  const workouts: Workout[] = []
  let manualPRs: State['manualPRs'] = []
  let customExercises: State['customExercises'] = []
  let exerciseNames: Record<string, string> = {}
  const sharedExercises: State['customExercises'] = []
  for (const t of trQ.data ?? []) {
    const d = t.data ?? {}
    schedules[t.user_id] = d.schedule ?? DEFAULT_SCHEDULE()
    workouts.push(...((d.workouts ?? []) as Workout[]))
    if (t.user_id === uid) {
      manualPRs = d.manualPRs ?? []
      customExercises = d.customExercises ?? []
      exerciseNames = d.exerciseNames ?? {}
    } else sharedExercises.push(...((d.customExercises ?? []) as State['customExercises']))
  }
  for (const id of idList) if (!schedules[id]) schedules[id] = DEFAULT_SCHEDULE()
  const weights: WeightEntry[] = (bodyQ.data ?? []).flatMap((b) => (b.data?.weights ?? []) as WeightEntry[])
  const foods: FoodEntry[] = (nutQ.data ?? []).flatMap((n) => (n.data?.foods ?? []) as FoodEntry[])
  const priv = privQ.data?.data ?? {}

  const msgs = new Map<string, BattleMsg[]>()
  for (const m of msgsQ.data ?? []) {
    const arr = msgs.get(m.battle_id) ?? []
    arr.push({ id: m.id, userId: m.user_id, text: m.text, img: m.img ?? undefined, ts: new Date(m.created_at).getTime() })
    msgs.set(m.battle_id, arr)
  }
  const battles: Battle[] = (bt.data ?? []).map((b) => ({
    id: b.id, type: b.type, a: b.a, b: b.b, startDate: b.start_date, weeks: b.weeks,
    liftId: b.lift_id ?? undefined, liftMetric: b.lift_metric ?? undefined, messages: msgs.get(b.id) ?? [],
  }))
  const groups: Group[] = (groupsQ.data ?? []).map((g) => ({
    id: g.id, name: g.name, emoji: g.emoji, code: g.code, owner: g.owner,
    memberIds: (membersQ.data ?? []).filter((m) => m.group_id === g.id).map((m) => m.user_id),
  }))

  const settings: State['settings'] = {
    unit: 'lb', restSec: 120, featuredLifts: ['bench', 'squat', 'deadlift'], notifications: true,
    ...(priv.settings ?? {}),
    privacy: myProfile?.privacy ?? { weight: true, photos: false, calories: true },
  }

  return {
    version: 2,
    meId: uid,
    people,
    friendIds,
    schedules,
    workouts,
    weights,
    foods,
    customExercises,
    exerciseNames,
    sharedExercises,
    savedFoods: priv.savedFoods ?? [],
    battles,
    groups,
    measurements: [],
    reactions: priv.reactions ?? {},
    activeWorkout: priv.activeWorkout ?? null,
    manualPRs,
    progressPhotos: prev?.progressPhotos ?? [], // photos stay on this device
    settings,
  }
}

// ---------- save what changed ----------
const mine = <T extends { userId: string }>(arr: T[], uid: string) => arr.filter((x) => x.userId === uid)

/** Pushes the difference between the last saved state and the current one. Throws on failure. */
export async function pushChanges(base: State, next: State) {
  const c = sb()
  const uid = next.meId
  const jobs: PromiseLike<{ error: unknown }>[] = []
  const now = new Date().toISOString()
  const upsert = (table: string, data: unknown) => jobs.push(c.from(table).upsert({ user_id: uid, data, updated_at: now }))

  const pa = base.people[uid], pb = next.people[uid]
  if (pa !== pb || base.settings.privacy !== next.settings.privacy) {
    jobs.push(c.from('profiles').update({ name: pb.name, avatar: pb.avatar, color: pb.color, photo: pb.photo ?? null, tagline: pb.tagline, privacy: next.settings.privacy, updated_at: now }).eq('id', uid))
    upsert('details', detailsOf(pb))
  }
  if (base.workouts !== next.workouts || base.schedules[uid] !== next.schedules[uid] || base.customExercises !== next.customExercises || base.manualPRs !== next.manualPRs || base.exerciseNames !== next.exerciseNames) {
    upsert('training', { workouts: mine(next.workouts, uid), schedule: next.schedules[uid], customExercises: next.customExercises, manualPRs: next.manualPRs, exerciseNames: next.exerciseNames ?? {} })
  }
  if (base.weights !== next.weights) upsert('body', { weights: mine(next.weights, uid) })
  if (base.foods !== next.foods) upsert('nutrition', { foods: mine(next.foods, uid) })
  if (base.settings !== next.settings || base.savedFoods !== next.savedFoods || base.activeWorkout !== next.activeWorkout || base.reactions !== next.reactions) {
    const { privacy: _p, ...settings } = next.settings
    upsert('private_data', { settings, savedFoods: next.savedFoods, activeWorkout: next.activeWorkout, reactions: next.reactions })
  }

  if (base.battles !== next.battles) {
    const old = new Map(base.battles.map((b) => [b.id, b]))
    for (const b of next.battles) {
      const o = old.get(b.id)
      if (!o && b.a === uid) {
        jobs.push(c.from('battles').insert({ id: b.id, type: b.type, a: b.a, b: b.b, start_date: b.startDate, weeks: b.weeks, lift_id: b.liftId ?? null, lift_metric: b.liftMetric ?? null }))
      }
      const seen = new Set((o?.messages ?? []).map((m) => m.id))
      const fresh = b.messages.filter((m) => !seen.has(m.id) && m.userId === uid)
      if (fresh.length) {
        // the battle row must exist before its messages
        await Promise.all(jobs.splice(0).map((j) => j))
        jobs.push(c.from('battle_messages').insert(fresh.map((m) => ({ id: m.id, battle_id: b.id, user_id: uid, text: m.text, img: m.img ?? null }))))
      }
    }
  }

  const results = await Promise.all(jobs)
  const err = results.find((r) => r.error)?.error
  if (err) throw err

  // leaderboard row
  if (base.workouts !== next.workouts || base.foods !== next.foods || base.weights !== next.weights || base.battles !== next.battles || pa !== pb) {
    const rec = record(next, uid)
    const r = await c.from('public_stats').upsert({
      user_id: uid, score: Math.round(computeScore(next, uid).total), change: Math.round(scoreChange(next, uid)),
      dots: Math.round(dotsScore(next, uid)), wins: rec.W, losses: rec.L, streak: streak(next, uid), updated_at: now,
    })
    if (r.error) throw r.error
  }
}

// ---------- account set-up ----------
export async function usernameFree(u: string) {
  const r = await sb().from('profiles').select('id').eq('username', u).maybeSingle()
  if (r.error) throw r.error
  return !r.data
}

/** First-time set-up: creates the profile, and optionally uploads this device's logged data. */
export async function createProfile(uid: string, p: { username: string; name: string; avatar: string; color: string; photo?: string }, carry?: State | null) {
  const c = sb()
  const r = await c.from('profiles').insert({ id: uid, username: p.username, name: p.name, avatar: p.avatar, color: p.color, photo: p.photo ?? null })
  if (r.error) throw r.error
  const meOld = carry?.people[carry.meId]
  const now = new Date().toISOString()
  const re = (arr: { userId: string }[] | undefined) => (arr ?? []).filter((x) => carry && x.userId === carry.meId).map((x) => ({ ...x, userId: uid }))
  const writes = [
    c.from('details').upsert({ user_id: uid, data: meOld ? detailsOf(meOld) : DEFAULT_DETAILS, updated_at: now }),
    c.from('training').upsert({
      user_id: uid, updated_at: now,
      data: carry
        ? { workouts: re(carry.workouts), schedule: carry.schedules[carry.meId], customExercises: carry.customExercises, manualPRs: carry.manualPRs, exerciseNames: carry.exerciseNames ?? {} }
        : { workouts: [], schedule: DEFAULT_SCHEDULE(), customExercises: [], manualPRs: [] },
    }),
    c.from('body').upsert({ user_id: uid, updated_at: now, data: { weights: re(carry?.weights) } }),
    c.from('nutrition').upsert({ user_id: uid, updated_at: now, data: { foods: re(carry?.foods) } }),
    c.from('private_data').upsert({ user_id: uid, updated_at: now, data: carry ? { settings: { ...carry.settings, privacy: undefined }, savedFoods: carry.savedFoods } : {} }),
  ]
  const res = await Promise.all(writes)
  const err = res.find((x) => x.error)?.error
  if (err) throw err
}

// ---------- friends ----------
export interface FriendRequest { id: string; person: Person; outgoing: boolean }

export async function listRequests(uid: string): Promise<FriendRequest[]> {
  const c = sb()
  const r = await c.from('friendships').select('*').eq('status', 'pending').or(`requester.eq.${uid},addressee.eq.${uid}`)
  if (r.error) throw r.error
  const others = (r.data ?? []).map((f) => (f.requester === uid ? f.addressee : f.requester))
  if (!others.length) return []
  const p = await c.from('profiles').select('*').in('id', others)
  if (p.error) throw p.error
  const byId = new Map((p.data as ProfileRow[]).map((x) => [x.id, x]))
  return (r.data ?? []).flatMap((f) => {
    const other = f.requester === uid ? f.addressee : f.requester
    const prof = byId.get(other)
    return prof ? [{ id: other, person: toPerson(prof), outgoing: f.requester === uid }] : []
  })
}

export async function searchUsers(q: string, uid: string): Promise<Person[]> {
  const term = q.trim().replace(/^@/, '').toLowerCase()
  if (term.length < 2) return []
  const r = await sb().from('profiles').select('*').or(`username.ilike.%${term.replace(/[%,()]/g, '')}%,name.ilike.%${term.replace(/[%,()]/g, '')}%`).neq('id', uid).limit(15)
  if (r.error) throw r.error
  return (r.data as ProfileRow[]).map((p) => toPerson(p))
}

export async function sendRequest(uid: string, to: string) {
  // if they already asked us, accept instead
  const back = await sb().from('friendships').update({ status: 'accepted' }).eq('requester', to).eq('addressee', uid).select()
  if (back.error) throw back.error
  if (back.data?.length) return 'accepted' as const
  const r = await sb().from('friendships').insert({ requester: uid, addressee: to })
  if (r.error && !String(r.error.message).includes('duplicate')) throw r.error
  return 'sent' as const
}
export async function acceptRequest(uid: string, from: string) {
  const r = await sb().from('friendships').update({ status: 'accepted' }).eq('requester', from).eq('addressee', uid)
  if (r.error) throw r.error
}
export async function removeFriendship(uid: string, other: string) {
  const r = await sb().from('friendships').delete().or(`and(requester.eq.${uid},addressee.eq.${other}),and(requester.eq.${other},addressee.eq.${uid})`)
  if (r.error) throw r.error
}

// ---------- squads ----------
export async function createGroup(uid: string, name: string, emoji: string) {
  const c = sb()
  const r = await c.from('groups').insert({ name, emoji, owner: uid }).select().single()
  if (r.error) throw r.error
  const m = await c.from('group_members').insert({ group_id: r.data.id, user_id: uid })
  if (m.error) throw m.error
  return r.data as { id: string; code: string }
}
export async function joinGroup(code: string) {
  const r = await sb().rpc('join_group', { invite: code })
  if (r.error) throw r.error
  return r.data as string
}
export async function leaveGroup(uid: string, groupId: string) {
  const r = await sb().from('group_members').delete().eq('group_id', groupId).eq('user_id', uid)
  if (r.error) throw r.error
}

// ---------- global leaderboard ----------
export interface CloudBoardRow { person: Person; score: number; change: number; dots: number; wins: number; losses: number; streak: number }
export async function globalTop(metric: 'score' | 'strength' | 'wins', limit = 100) {
  const c = sb()
  const col = metric === 'strength' ? 'dots' : metric === 'wins' ? 'wins' : 'score'
  const r = await c.from('public_stats').select('*').order(col, { ascending: false }).order('streak', { ascending: false }).limit(limit)
  if (r.error) throw r.error
  const ids = (r.data ?? []).map((x) => x.user_id)
  const p = ids.length ? await c.from('profiles').select('*').in('id', ids) : { data: [], error: null }
  if (p.error) throw p.error
  const byId = new Map(((p.data ?? []) as ProfileRow[]).map((x) => [x.id, x]))
  const rows: CloudBoardRow[] = (r.data ?? []).flatMap((x) => {
    const prof = byId.get(x.user_id)
    return prof ? [{ person: toPerson(prof), score: x.score, change: x.change, dots: x.dots, wins: x.wins, losses: x.losses, streak: x.streak }] : []
  })
  const rk = await c.rpc('my_rank', { metric })
  const rank = rk.data?.[0] ? { rank: Number(rk.data[0].rank), total: Number(rk.data[0].total) } : { rank: 0, total: rows.length }
  return { rows, ...rank }
}

// ---------- account ----------
export async function deleteAccount() {
  const r = await sb().rpc('delete_me')
  if (r.error) throw r.error
  await sb().auth.signOut()
}
