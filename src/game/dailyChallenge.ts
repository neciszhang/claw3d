import type { Rarity } from '../config/gameConfig'

export type DailyChallengeKind = 'wins' | 'fastWin' | 'rareWin'

export interface DailyChallenge {
  day: string
  kind: DailyChallengeKind
  target: number
  progress: number
  reward: number
  completed: boolean
}

export interface DailyRound {
  result: 'success' | 'fail'
  timeMs: number
  rarity?: Rarity
}

export function dayKey(date = new Date()): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

function hashDay(day: string): number {
  let hash = 2166136261
  for (let i = 0; i < day.length; i++) hash = Math.imul(hash ^ day.charCodeAt(i), 16777619)
  return hash >>> 0
}

/** The same local calendar day always produces the same browser-only challenge. */
export function createDailyChallenge(day = dayKey()): DailyChallenge {
  const roll = hashDay(day) % 3
  if (roll === 1) return { day, kind: 'fastWin', target: 1, progress: 0, reward: 3, completed: false }
  if (roll === 2) return { day, kind: 'rareWin', target: 1, progress: 0, reward: 3, completed: false }
  return { day, kind: 'wins', target: 2, progress: 0, reward: 3, completed: false }
}

export function restoreDailyChallenge(saved: DailyChallenge | null | undefined, day = dayKey()): DailyChallenge {
  const fresh = createDailyChallenge(day)
  if (!saved || saved.day !== day || saved.kind !== fresh.kind) return fresh
  return { ...fresh, progress: Math.min(fresh.target, Math.max(0, saved.progress)), completed: !!saved.completed }
}

export function advanceDailyChallenge(challenge: DailyChallenge, round: DailyRound): { next: DailyChallenge; completedNow: boolean } {
  if (challenge.completed || round.result !== 'success') return { next: challenge, completedNow: false }
  const qualifies =
    challenge.kind === 'wins' ||
    (challenge.kind === 'fastWin' && round.timeMs <= 15_000) ||
    (challenge.kind === 'rareWin' && (round.rarity === 'rare' || round.rarity === 'hidden'))
  if (!qualifies) return { next: challenge, completedNow: false }
  const progress = Math.min(challenge.target, challenge.progress + 1)
  const completed = progress >= challenge.target
  return { next: { ...challenge, progress, completed }, completedNow: completed }
}
