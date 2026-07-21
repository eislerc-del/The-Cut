import { BAIL_SIGNALS } from '../plan'
import { EMPTY_DATA } from '../types'
import type { BailChecks, Data, Entry, Lift, Lifts, Settings } from '../types'

export const STORAGE_KEY = 'cut-tracker-v1'

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/
const WEEK_KEY = /^w\d+$/

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null

const posNum = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null

const normalizeEntry = (raw: unknown): Entry | null => {
  if (!isRecord(raw)) return null
  const entry: Entry = {
    weight: posNum(raw.weight),
    cals: posNum(raw.cals),
    protein: posNum(raw.protein),
    steps: posNum(raw.steps),
    lifted: raw.lifted === true,
  }
  const hasContent =
    entry.weight != null ||
    entry.cals != null ||
    entry.protein != null ||
    entry.steps != null ||
    entry.lifted
  return hasContent ? entry : null
}

const normalizeEntries = (raw: unknown): Record<string, Entry> => {
  if (!isRecord(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).flatMap(([date, value]): Array<[string, Entry]> => {
      if (!DATE_KEY.test(date)) return []
      const entry = normalizeEntry(value)
      return entry ? [[date, entry]] : []
    }),
  )
}

const normalizeSettings = (raw: unknown): Settings => {
  if (!isRecord(raw)) return {}
  return {
    startDate:
      typeof raw.startDate === 'string' && DATE_KEY.test(raw.startDate)
        ? raw.startDate
        : undefined,
    startWeight: posNum(raw.startWeight) ?? undefined,
    goal: posNum(raw.goal) ?? undefined,
    manualPhase:
      raw.manualPhase === 1 || raw.manualPhase === 2 || raw.manualPhase === 3
        ? raw.manualPhase
        : undefined,
  }
}

const normalizeChecks = (raw: unknown): BailChecks | null => {
  if (!isRecord(raw)) return null
  const checked = BAIL_SIGNALS.filter((b) => raw[b.k] === true).map(
    (b): [string, boolean] => [b.k, true],
  )
  return checked.length ? Object.fromEntries(checked) : null
}

const normalizeBail = (raw: unknown): Record<string, BailChecks> => {
  if (!isRecord(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).flatMap(([week, value]): Array<[string, BailChecks]> => {
      if (!WEEK_KEY.test(week)) return []
      const checks = normalizeChecks(value)
      return checks ? [[week, checks]] : []
    }),
  )
}

const posInt = (v: unknown): number | null => {
  const n = posNum(v)
  return n != null && Number.isInteger(n) ? n : null
}

const normalizeLift = (raw: unknown): Lift | null => {
  if (!isRecord(raw)) return null
  const weight = posNum(raw.weight)
  if (weight == null) return null
  return { weight, reps: posInt(raw.reps) }
}

const normalizeLiftDay = (raw: unknown): Record<string, Lift> => {
  if (!isRecord(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).flatMap(([exercise, value]): Array<[string, Lift]> => {
      const name = exercise.trim()
      if (name.length === 0 || name.length > 80) return []
      const lift = normalizeLift(value)
      return lift ? [[name, lift]] : []
    }),
  )
}

const normalizeLifts = (raw: unknown): Lifts => {
  if (!isRecord(raw)) return {}
  return Object.fromEntries(
    Object.entries(raw).flatMap(([date, value]): Array<[string, Record<string, Lift>]> => {
      if (!DATE_KEY.test(date)) return []
      const day = normalizeLiftDay(value)
      return Object.keys(day).length > 0 ? [[date, day]] : []
    }),
  )
}

/** Validate an untrusted payload (localStorage can hold anything) into a safe Data shape. */
export const normalizeData = (raw: unknown): Data => {
  if (!isRecord(raw)) return EMPTY_DATA
  return {
    entries: normalizeEntries(raw.entries),
    settings: normalizeSettings(raw.settings),
    bail: normalizeBail(raw.bail),
    lifts: normalizeLifts(raw.lifts),
  }
}

const getStore = (): Storage | null => {
  // Accessing localStorage itself can throw (e.g. blocked cookies/private mode)
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export interface LoadResult {
  data: Data
  /** False when the browser's storage is unusable — entries won't survive a refresh. */
  ok: boolean
}

export const loadData = (): LoadResult => {
  const store = getStore()
  if (!store) return { data: EMPTY_DATA, ok: false }
  let raw: string | null
  try {
    raw = store.getItem(STORAGE_KEY)
  } catch {
    return { data: EMPTY_DATA, ok: false }
  }
  if (raw == null) return { data: EMPTY_DATA, ok: true }
  try {
    return { data: normalizeData(JSON.parse(raw)), ok: true }
  } catch {
    // Corrupt payload — storage still works, so treat it as a first run
    return { data: EMPTY_DATA, ok: true }
  }
}

export const saveData = (data: Data): boolean => {
  const store = getStore()
  if (!store) return false
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

export const clearData = (): boolean => {
  const store = getStore()
  if (!store) return false
  try {
    store.removeItem(STORAGE_KEY)
    return true
  } catch {
    return false
  }
}
