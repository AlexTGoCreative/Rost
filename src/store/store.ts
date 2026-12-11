import { create } from 'zustand'
import { get as idbGet, set as idbSet, del as idbDel } from 'idb-keyval'
import {
  COLLECTIONS,
  SCHEMA_VERSION,
  type BackupFile,
  type Base,
  type CollectionName,
  type Database,
  type ID,
  type Row,
  type Settings,
} from '@/lib/types'
import { defaultSettings, emptyDatabase, seedCategories } from './defaults'

const KEY = (name: string) => `rost:${name}`
const SETTINGS_KEY = KEY('settings')
const SNAPSHOT_KEY = KEY('snapshots')
const MAX_SNAPSHOTS = 7

export function newId(): ID {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
}

type NewRow<K extends CollectionName> = Omit<Row<K>, keyof Base> & Partial<Base>

interface State {
  ready: boolean
  settings: Settings
  db: Database
  /** Bumped on every data change. Cheap way to react to "anything changed". */
  rev: number

  load: () => Promise<void>
  add: <K extends CollectionName>(name: K, row: NewRow<K>) => Row<K>
  update: <K extends CollectionName>(name: K, id: ID, patch: Partial<Row<K>>) => void
  remove: <K extends CollectionName>(name: K, id: ID | ID[]) => void
  setSettings: (patch: Partial<Settings>) => void
  exportBackup: () => BackupFile
  importBackup: (file: BackupFile) => void
  wipe: () => Promise<void>
}

// ---------------------------------------------------------------- persistence

const dirty = new Set<CollectionName>()
let settingsDirty = false
let flushTimer: ReturnType<typeof setTimeout> | undefined
let persistError: ((e: unknown) => void) | undefined

export function onPersistError(fn: (e: unknown) => void) {
  persistError = fn
}

async function flush() {
  flushTimer = undefined
  const { db, settings } = useStore.getState()
  const names = [...dirty]
  dirty.clear()
  const writeSettings = settingsDirty
  settingsDirty = false
  try {
    await Promise.all([
      ...names.map((n) => idbSet(KEY(n), db[n])),
      ...(writeSettings ? [idbSet(SETTINGS_KEY, settings)] : []),
    ])
  } catch (e) {
    names.forEach((n) => dirty.add(n))
    settingsDirty ||= writeSettings
    persistError?.(e)
  }
}

function schedule() {
  if (flushTimer) return
  flushTimer = setTimeout(flush, 60)
}

/** Writes anything pending right away. Called when the app goes to the background. */
export function flushNow(): Promise<void> {
  if (flushTimer) clearTimeout(flushTimer)
  return flush()
}

// ---------------------------------------------------------------- store

export const useStore = create<State>((set, get) => ({
  ready: false,
  settings: defaultSettings(),
  db: emptyDatabase(),
  rev: 0,

  load: async () => {
    const stored = (await idbGet(SETTINGS_KEY)) as Settings | undefined
    const settings: Settings = { ...defaultSettings(), ...(stored ?? {}) }
    const db = emptyDatabase()
    await Promise.all(
      COLLECTIONS.map(async (name) => {
        const rows = (await idbGet(KEY(name))) as unknown[] | undefined
        if (Array.isArray(rows)) (db[name] as unknown[]) = rows
      }),
    )
    if (db.categories.length === 0) db.categories = seedCategories()
    set({ ready: true, settings, db })
    // Ask the browser not to evict our data under storage pressure.
    void navigator.storage?.persist?.().catch(() => false)
    void takeSnapshotIfDue()
  },

  add: (name, row) => {
    const now = Date.now()
    const full = { id: newId(), createdAt: now, updatedAt: now, ...row } as Row<typeof name>
    set((s) => ({ db: { ...s.db, [name]: [...s.db[name], full] }, rev: s.rev + 1 }))
    dirty.add(name)
    schedule()
    return full
  },

  update: (name, id, patch) => {
    const now = Date.now()
    set((s) => ({
      db: {
        ...s.db,
        [name]: (s.db[name] as Base[]).map((r) => (r.id === id ? { ...r, ...patch, id, updatedAt: now } : r)),
      },
      rev: s.rev + 1,
    }))
    dirty.add(name)
    schedule()
  },

  remove: (name, id) => {
    const ids = new Set(Array.isArray(id) ? id : [id])
    set((s) => ({
      db: { ...s.db, [name]: (s.db[name] as Base[]).filter((r) => !ids.has(r.id)) },
      rev: s.rev + 1,
    }))
    dirty.add(name)
    schedule()
  },

  setSettings: (patch) => {
    set((s) => ({ settings: { ...s.settings, ...patch } }))
    settingsDirty = true
    schedule()
  },

  exportBackup: () => {
    const { db, settings } = get()
    return { app: 'rost', schema: SCHEMA_VERSION, exportedAt: Date.now(), settings, data: db }
  },

  importBackup: (file) => {
    const db = emptyDatabase()
    for (const name of COLLECTIONS) {
      const rows = file.data?.[name]
      if (Array.isArray(rows)) (db[name] as unknown[]) = rows
    }
    if (db.categories.length === 0) db.categories = seedCategories()
    const current = get().settings
    const settings: Settings = {
      ...defaultSettings(),
      ...file.settings,
      // The lock belongs to this device, not to the backup.
      lockEnabled: current.lockEnabled,
      pinHash: current.pinHash,
      pinSalt: current.pinSalt,
      onboarded: true,
    }
    set((s) => ({ db, settings, rev: s.rev + 1 }))
    COLLECTIONS.forEach((n) => dirty.add(n))
    settingsDirty = true
    schedule()
  },

  wipe: async () => {
    if (flushTimer) clearTimeout(flushTimer)
    flushTimer = undefined
    dirty.clear()
    await Promise.all([...COLLECTIONS.map((n) => idbDel(KEY(n))), idbDel(SETTINGS_KEY), idbDel(SNAPSHOT_KEY)])
    const keep = get().settings
    set((s) => ({
      db: emptyDatabase(),
      settings: { ...defaultSettings(), lang: keep.lang, theme: keep.theme },
      rev: s.rev + 1,
    }))
    settingsDirty = true
    schedule()
  },
}))

// ---------------------------------------------------------------- validation

export function isBackupFile(x: unknown): x is BackupFile {
  if (!x || typeof x !== 'object') return false
  const f = x as Partial<BackupFile>
  if (f.app !== 'rost' || typeof f.schema !== 'number' || !f.data || typeof f.data !== 'object') return false
  if (f.schema > SCHEMA_VERSION) return false
  return COLLECTIONS.every((n) => f.data![n] === undefined || Array.isArray(f.data![n]))
}

// ---------------------------------------------------------------- automatic snapshots

interface Snapshot {
  day: string
  file: BackupFile
}

/**
 * Keeps one copy of the data per day for the last seven days the app was
 * opened, in a separate IndexedDB key. It protects against mistakes (a bad
 * import, an accidental delete), not against losing the phone: for that,
 * export a backup file from Settings.
 */
async function takeSnapshotIfDue() {
  try {
    const { db } = useStore.getState()
    const hasData = COLLECTIONS.some((n) => n !== 'categories' && db[n].length > 0)
    if (!hasData) return
    const day = new Date().toISOString().slice(0, 10)
    const list = ((await idbGet(SNAPSHOT_KEY)) as Snapshot[] | undefined) ?? []
    if (list.some((s) => s.day === day)) return
    list.push({ day, file: useStore.getState().exportBackup() })
    while (list.length > MAX_SNAPSHOTS) list.shift()
    await idbSet(SNAPSHOT_KEY, list)
  } catch {
    // Snapshots are a convenience; never block the app on them.
  }
}

export async function listSnapshots(): Promise<{ day: string; exportedAt: number; rows: number }[]> {
  const list = ((await idbGet(SNAPSHOT_KEY)) as Snapshot[] | undefined) ?? []
  return list
    .map((s) => ({
      day: s.day,
      exportedAt: s.file.exportedAt,
      rows: COLLECTIONS.reduce((n, c) => n + (c === 'categories' ? 0 : (s.file.data[c]?.length ?? 0)), 0),
    }))
    .reverse()
}

export async function restoreSnapshot(day: string): Promise<boolean> {
  const list = ((await idbGet(SNAPSHOT_KEY)) as Snapshot[] | undefined) ?? []
  const snap = list.find((s) => s.day === day)
  if (!snap) return false
  useStore.getState().importBackup(snap.file)
  return true
}

// ---------------------------------------------------------------- small hooks

export const useSettings = () => useStore((s) => s.settings)
export const useDb = () => useStore((s) => s.db)
export function useCollection<K extends CollectionName>(name: K): Database[K] {
  return useStore((s) => s.db[name])
}
