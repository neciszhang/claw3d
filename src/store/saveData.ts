import { STORAGE_KEYS } from '../config/gameConfig'
import { storageGet, storageRemove } from './persistence'

/**
 * Versioned save bundle for export / import. Individual features keep their own
 * localStorage keys at runtime; this module snapshots them into one JSON blob
 * (with a schema version for future migrations) and restores them on import.
 */
export const SAVE_SCHEMA_VERSION = 1

export interface SaveData {
  schemaVersion: number
  exportedAt: string
  data: Record<string, unknown>
}

const BUNDLED_KEYS = [
  STORAGE_KEYS.settings,
  STORAGE_KEYS.stats,
  STORAGE_KEYS.tutorial,
  STORAGE_KEYS.wallet,
  STORAGE_KEYS.progress,
  STORAGE_KEYS.challenge,
]

export function exportSave(): string {
  const data: Record<string, unknown> = {}
  for (const key of BUNDLED_KEYS) {
    const raw = window.localStorage.getItem(key)
    if (raw != null) {
      try {
        data[key] = JSON.parse(raw)
      } catch {
        // skip corrupted entries
      }
    }
  }
  const save: SaveData = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  }
  return JSON.stringify(save, null, 2)
}

export interface ImportPreview {
  ok: boolean
  error?: 'invalid' | 'newerSchema'
  schemaVersion?: number
  exportedAt?: string
  keys?: string[]
}

export function previewSave(json: string): ImportPreview {
  try {
    const save = JSON.parse(json) as SaveData
    if (typeof save !== 'object' || save == null) return { ok: false, error: 'invalid' }
    if (typeof save.schemaVersion !== 'number' || typeof save.data !== 'object' || save.data == null) {
      return { ok: false, error: 'invalid' }
    }
    // Never let an older app overwrite state written by a newer schema
    if (save.schemaVersion > SAVE_SCHEMA_VERSION) {
      return { ok: false, error: 'newerSchema', schemaVersion: save.schemaVersion }
    }
    const keys = Object.keys(save.data).filter((k) => (BUNDLED_KEYS as string[]).includes(k))
    if (keys.length === 0) return { ok: false, error: 'invalid' }
    return { ok: true, schemaVersion: save.schemaVersion, exportedAt: save.exportedAt, keys }
  } catch {
    return { ok: false, error: 'invalid' }
  }
}

/** Applies a validated save; returns false when validation fails. Reload afterwards. */
export function importSave(json: string): boolean {
  const preview = previewSave(json)
  if (!preview.ok) return false
  const save = JSON.parse(json) as SaveData
  // schemaVersion < current: run migrations here as the schema evolves (none yet for v1)
  for (const key of preview.keys!) {
    try {
      window.localStorage.setItem(key, JSON.stringify(save.data[key]))
    } catch {
      return false
    }
  }
  return true
}

export function wipeSave(): void {
  for (const key of BUNDLED_KEYS) storageRemove(key)
}

/** Re-exported for convenience in the settings UI */
export function currentStars(): number {
  return storageGet(STORAGE_KEYS.progress, { stars: 0 }).stars
}
