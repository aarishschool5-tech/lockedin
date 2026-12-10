// Simulated global player base. There is no backend yet, so "everyone on the app" is a
// deterministic pool of players, re-rolled a little each week, ranked alongside you and your friends.
import type { State } from './types'
import { mulberry32, todayStr, diffDays, clamp } from './util'
import { AVATARS } from './data'
import { computeScore, scoreChange, dotsScore, streak, record } from './score'

export type GlobalMetric = 'score' | 'strength' | 'wins'

export interface GlobalPlayer {
  id: string
  name: string
  handle: string
  avatar: string
  color: string
  country: string
  score: number
  change: number
  dots: number
  wins: number
  losses: number
  streak: number
  isMe?: boolean
  isFriend?: boolean
  photo?: string
}

const FIRST = ['Alex', 'Jordan', 'Chris', 'Sam', 'Mia', 'Leo', 'Ava', 'Noah', 'Zoe', 'Eli', 'Maya', 'Luca', 'Nina', 'Kai', 'Ivy', 'Omar', 'Lena', 'Diego', 'Sara', 'Theo', 'Aria', 'Mateo', 'Hana', 'Ravi', 'Chloe', 'Ethan', 'Yara', 'Felix', 'Nora', 'Jin', 'Amir', 'Bella', 'Cole', 'Dani', 'Ezra', 'Gia', 'Hugo', 'Isla', 'Jace', 'Kira', 'Liam', 'Mila', 'Nico', 'Owen', 'Pia', 'Quinn', 'Rhea', 'Sol', 'Tara', 'Uma', 'Vik', 'Wren', 'Xavi', 'Yuki', 'Zane']
const LAST = ['Park', 'Silva', 'Nguyen', 'Kim', 'Rossi', 'Patel', 'Garcia', 'Okafor', 'Müller', 'Cohen', 'Haddad', 'Tanaka', 'Novak', 'Lopez', 'Brooks', 'Reyes', 'Ali', 'Chen', 'Dubois', 'Khan', 'Moreau', 'Sato', 'Ivanova', 'Santos', 'Walsh', 'Berg', 'Costa', 'Adeyemi', 'Fischer', 'Lind']
const TAGS = ['lifts', 'pr', 'gains', 'squats', 'benches', 'grinds', 'locked', 'iron', 'strong', 'pulls', 'fit', 'beast']
const COLORS = ['#60a5fa', '#f472b6', '#facc15', '#34d399', '#a78bfa', '#fb923c', '#22d3ee', '#f87171', '#4ade80', '#e879f9']
const FLAGS = ['🇺🇸', '🇺🇸', '🇺🇸', '🇨🇦', '🇬🇧', '🇦🇺', '🇩🇪', '🇧🇷', '🇮🇳', '🇲🇽', '🇯🇵', '🇫🇷', '🇳🇬', '🇰🇷', '🇸🇪', '🇮🇹', '🇪🇸', '🇵🇭']

export const GLOBAL_POOL_SIZE = 2400
const WEEK0 = '2026-01-05'

function gauss(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r())
}

let cache: { week: number; players: GlobalPlayer[] } | null = null

/** The simulated players, stable for a week (people's scores move a bit from week to week). */
function pool(): GlobalPlayer[] {
  const week = Math.floor(diffDays(todayStr(), WEEK0) / 7)
  if (cache?.week === week) return cache.players
  const players: GlobalPlayer[] = []
  for (let i = 0; i < GLOBAL_POOL_SIZE; i++) {
    const r = mulberry32(9137 + i * 7919) // identity: fixed forever
    const w = mulberry32(i * 104729 + week * 131) // this week's form
    const first = FIRST[Math.floor(r() * FIRST.length)]
    const last = LAST[Math.floor(r() * LAST.length)]
    const talent = gauss(r) // how locked in this person usually is
    const form = gauss(w) * 0.45
    const score = clamp(Math.round(57 + (talent + form) * 11), 8, 99)
    const prev = clamp(Math.round(57 + (talent + gauss(mulberry32(i * 104729 + (week - 1) * 131)) * 0.45) * 11), 8, 99)
    const strengthBias = gauss(r)
    const battles = Math.floor(r() * 30 + week * 0.6 * r())
    const winRate = clamp(0.5 + talent * 0.15 + gauss(r) * 0.08, 0.05, 0.95)
    const wins = Math.round(battles * winRate)
    players.push({
      id: `g${i}`,
      name: `${first} ${last[0]}.`,
      handle: `@${first.toLowerCase()}${TAGS[Math.floor(r() * TAGS.length)]}${r() < 0.5 ? Math.floor(r() * 99) : ''}`,
      avatar: AVATARS[Math.floor(r() * AVATARS.length)],
      color: COLORS[Math.floor(r() * COLORS.length)],
      country: FLAGS[Math.floor(r() * FLAGS.length)],
      score,
      change: score - prev,
      dots: Math.round(clamp(330 + strengthBias * 70 + talent * 15, 140, 560)),
      wins,
      losses: battles - wins,
      streak: Math.max(0, Math.round(score / 6 + gauss(r) * 8 + (score > 80 ? 15 : 0))),
    })
  }
  cache = { week, players }
  return players
}

/** Everyone on the app (simulated players + you + your friends), sorted by the chosen metric. */
export function globalBoard(s: State, metric: GlobalMetric): GlobalPlayer[] {
  const real: GlobalPlayer[] = Object.values(s.people).map((p) => {
    const rec = record(s, p.id)
    return {
      id: p.id,
      name: p.id === s.meId ? 'You' : p.name,
      handle: p.id === s.meId ? '@you' : `@${p.name.toLowerCase().replace(/\s+/g, '')}`,
      avatar: p.avatar,
      color: p.color,
      photo: p.photo,
      country: '🇺🇸',
      score: computeScore(s, p.id).total,
      change: scoreChange(s, p.id),
      dots: Math.round(dotsScore(s, p.id)),
      wins: rec.W,
      losses: rec.L,
      streak: streak(s, p.id),
      isMe: p.id === s.meId,
      isFriend: p.id !== s.meId,
    }
  })
  const all = [...pool(), ...real]
  const key = (p: GlobalPlayer) => (metric === 'score' ? p.score * 1000 + p.streak : metric === 'strength' ? p.dots : p.wins * 1000 - p.losses)
  return all.sort((a, b) => key(b) - key(a) || (a.isMe ? -1 : b.isMe ? 1 : 0))
}
