import { beforeEach, describe, expect, it, vi } from 'vitest'
import { emitMagicText, resetMagicTextCooldowns, subscribeMagicText } from '../game/magicTextEvents'

describe('magic text events', () => {
  beforeEach(() => {
    resetMagicTextCooldowns()
    vi.spyOn(performance, 'now').mockReturnValue(10_000)
  })

  it('emits a configured spatial event', () => {
    const seen: string[] = []
    const unsubscribe = subscribeMagicText((event) => seen.push(`${event.kind}:${event.anchor}`))
    emitMagicText('success')
    unsubscribe()
    expect(seen).toEqual(['success:chute'])
  })

  it('throttles repeated aim messages', () => {
    const seen: string[] = []
    const unsubscribe = subscribeMagicText((event) => seen.push(event.kind))
    emitMagicText('aim')
    emitMagicText('aim')
    unsubscribe()
    expect(seen).toEqual(['aim'])
  })

  it('stops delivering after unsubscribe', () => {
    const seen: string[] = []
    const unsubscribe = subscribeMagicText((event) => seen.push(event.kind))
    unsubscribe()
    emitMagicText('coin')
    expect(seen).toEqual([])
  })
})
