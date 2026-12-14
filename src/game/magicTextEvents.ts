export type MagicTextKind = 'coin' | 'aim' | 'hold' | 'pity' | 'slipEccentric' | 'slipFast' | 'slipWeak' | 'success'
export type MagicTextAnchor = 'glass' | 'claw' | 'chute'
export type MagicTextExit = 'dissolve' | 'absorbClaw' | 'absorbChute' | 'fall'

export interface MagicTextEvent {
  id: number
  kind: MagicTextKind
  anchor: MagicTextAnchor
  exit: MagicTextExit
  priority: number
  duration: number
}

type Listener = (event: MagicTextEvent) => void
const listeners = new Set<Listener>()
const lastShown = new Map<MagicTextKind, number>()
let nextId = 1

const PRESETS: Record<MagicTextKind, Omit<MagicTextEvent, 'id' | 'kind'>> = {
  // Coin camera is a front-panel close-up, so speak from the visible prize chute.
  coin: { anchor: 'chute', exit: 'absorbChute', priority: 2, duration: 2800 },
  aim: { anchor: 'glass', exit: 'dissolve', priority: 1, duration: 1400 },
  hold: { anchor: 'claw', exit: 'absorbClaw', priority: 4, duration: 2100 },
  pity: { anchor: 'claw', exit: 'absorbClaw', priority: 5, duration: 2900 },
  slipEccentric: { anchor: 'glass', exit: 'fall', priority: 5, duration: 2500 },
  slipFast: { anchor: 'glass', exit: 'fall', priority: 5, duration: 2500 },
  slipWeak: { anchor: 'glass', exit: 'fall', priority: 5, duration: 2500 },
  success: { anchor: 'chute', exit: 'absorbChute', priority: 6, duration: 3200 },
}

const COOLDOWN: Partial<Record<MagicTextKind, number>> = { aim: 4500, coin: 700 }

export function emitMagicText(kind: MagicTextKind): void {
  const now = performance.now()
  if (now - (lastShown.get(kind) ?? -Infinity) < (COOLDOWN[kind] ?? 0)) return
  lastShown.set(kind, now)
  const event: MagicTextEvent = { id: nextId++, kind, ...PRESETS[kind] }
  for (const listener of listeners) listener(event)
}

export function subscribeMagicText(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function resetMagicTextCooldowns(): void {
  lastShown.clear()
}
