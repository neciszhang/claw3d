import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEYS } from '../config/gameConfig'
import { exportSave, importSave, previewSave, SAVE_SCHEMA_VERSION, wipeSave } from '../store/saveData'
import { gameRandom } from '../utils/gameRandom'

describe('save data bundle', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.localStorage.setItem(STORAGE_KEYS.wallet, JSON.stringify({ coins: 12, lastBonusDay: 'x' }))
    window.localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify({ stars: 9, collection: { shiba: 2 }, achievements: ['firstWin'] }))
  })

  it('export → wipe → import roundtrips', () => {
    const json = exportSave()
    wipeSave()
    expect(window.localStorage.getItem(STORAGE_KEYS.wallet)).toBeNull()
    expect(importSave(json)).toBe(true)
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.wallet)!)).toEqual({ coins: 12, lastBonusDay: 'x' })
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.progress)!).stars).toBe(9)
  })

  it('preview validates structure', () => {
    expect(previewSave('not json').ok).toBe(false)
    expect(previewSave('{}').ok).toBe(false)
    const good = previewSave(exportSave())
    expect(good.ok).toBe(true)
    expect(good.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(good.keys).toContain(STORAGE_KEYS.wallet)
  })

  it('refuses saves from a newer schema', () => {
    const save = JSON.parse(exportSave())
    save.schemaVersion = SAVE_SCHEMA_VERSION + 1
    const preview = previewSave(JSON.stringify(save))
    expect(preview.ok).toBe(false)
    expect(preview.error).toBe('newerSchema')
    expect(importSave(JSON.stringify(save))).toBe(false)
  })

  it('ignores keys outside the bundle on import', () => {
    const save = JSON.parse(exportSave())
    save.data['evil.key'] = { hacked: true }
    expect(importSave(JSON.stringify(save))).toBe(true)
    expect(window.localStorage.getItem('evil.key')).toBeNull()
  })
})

describe('gameRandom', () => {
  it('same seed reproduces the same sequence', () => {
    gameRandom.setSeed(123)
    const a = [gameRandom.next(), gameRandom.next(), gameRandom.next()]
    gameRandom.setSeed(123)
    const b = [gameRandom.next(), gameRandom.next(), gameRandom.next()]
    expect(a).toEqual(b)
  })

  it('produces values in [0, 1)', () => {
    gameRandom.setSeed(7)
    for (let i = 0; i < 1000; i++) {
      const v = gameRandom.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('dailySeed is stable for a given date', () => {
    const d = new Date(2026, 7, 12)
    expect(gameRandom.dailySeed(d)).toBe(gameRandom.dailySeed(new Date(2026, 7, 12)))
    expect(gameRandom.dailySeed(d)).not.toBe(gameRandom.dailySeed(new Date(2026, 7, 13)))
  })
})
