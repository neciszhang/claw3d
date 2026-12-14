/**
 * Deterministic game RNG (mulberry32). All gameplay randomness (toy layout,
 * slip rolls, shake impulses) flows through this module so that a seed fully
 * reproduces a game: daily challenges, bug reports, and tests can inject one.
 */
let state = 0

export function setSeed(seed: number): void {
  state = seed >>> 0
}

/** Seed derived from a local date string, stable for the whole day */
export function dailySeed(date = new Date()): number {
  const s = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function next(): number {
  state = (state + 0x6d2b79f5) >>> 0
  let t = state
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const gameRandom = { setSeed, next, dailySeed }

// Fresh unpredictable seed per session by default
setSeed((Math.random() * 4294967296) >>> 0)

// Expose for automated tests / bug reproduction (dev only)
if (import.meta.env.DEV) {
  ;(window as unknown as { __gameRandom?: typeof gameRandom }).__gameRandom = gameRandom
}
