import { describe, expect, it } from 'vitest'
import { useGameStore } from '../store/gameStore'
import { COIN, TOY_TYPE_MAP } from '../config/gameConfig'
import { advanceDailyChallenge, createDailyChallenge, restoreDailyChallenge } from '../game/dailyChallenge'

describe('daily challenge', () => {
  it('shows the actual star and coin rewards on the winning round only', () => {
    const initial = useGameStore.getState()
    const toy = initial.toys[0]
    try {
      useGameStore.setState({
        dailyChallenge: { ...createDailyChallenge(), kind: 'wins', target: 2, progress: 1, reward: 3 },
      })
      initial.finishRound('success', 9000, false, false, null, toy.id)
      const won = useGameStore.getState()
      expect(won.resultInfo).toMatchObject({
        wonType: toy.type, earnedStars: TOY_TYPE_MAP[toy.type].stars, challengeCoins: 3,
      })
      expect(won.coins).toBe(initial.coins + COIN.winReward + 3)
      won.finishRound('fail', 3000)
      expect(useGameStore.getState().resultInfo?.challengeCoins).toBe(0)
    } finally {
      useGameStore.setState(initial)
    }
  })
  it('is deterministic for a local day', () => {
    expect(createDailyChallenge('2026-8-12')).toEqual(createDailyChallenge('2026-8-12'))
  })

  it('resets stale progress on a new day', () => {
    const old = { ...createDailyChallenge('2026-8-11'), progress: 1 }
    expect(restoreDailyChallenge(old, '2026-8-12').day).toBe('2026-8-12')
    expect(restoreDailyChallenge(old, '2026-8-12').progress).toBe(0)
  })

  it('rewards completion only once', () => {
    const challenge = { day: '2026-8-12', kind: 'wins' as const, target: 2, progress: 1, reward: 3, completed: false }
    const done = advanceDailyChallenge(challenge, { result: 'success', timeMs: 20_000 })
    expect(done.completedNow).toBe(true)
    expect(done.next.completed).toBe(true)
    expect(advanceDailyChallenge(done.next, { result: 'success', timeMs: 10_000 }).completedNow).toBe(false)
  })
})
