import { afterEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_DATA } from '../types'
import type { Data } from '../types'
import { STORAGE_KEY, clearData, loadData, normalizeData, saveData } from './storage'

const mockStorage = (overrides: Partial<Storage> = {}): Storage => {
  const map = new Map<string, string>()
  const base = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
    removeItem: (k: string) => {
      map.delete(k)
    },
    clear: () => map.clear(),
    key: () => null,
    get length() {
      return map.size
    },
  }
  return Object.assign(base, overrides) as Storage
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadData', () => {
  it('reports unusable storage', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(loadData()).toEqual({ data: EMPTY_DATA, ok: false })
  })

  it('treats a missing key as a healthy first run', () => {
    vi.stubGlobal('localStorage', mockStorage())
    expect(loadData()).toEqual({ data: EMPTY_DATA, ok: true })
  })

  it('treats a corrupt payload as a first run without marking storage broken', () => {
    const store = mockStorage()
    store.setItem(STORAGE_KEY, '{not json')
    vi.stubGlobal('localStorage', store)
    expect(loadData()).toEqual({ data: EMPTY_DATA, ok: true })
  })

  it('reports broken storage when reads throw', () => {
    vi.stubGlobal(
      'localStorage',
      mockStorage({
        getItem: () => {
          throw new Error('blocked')
        },
      }),
    )
    expect(loadData()).toEqual({ data: EMPTY_DATA, ok: false })
  })

  it('round-trips saved data', () => {
    vi.stubGlobal('localStorage', mockStorage())
    const data: Data = {
      entries: {
        '2026-07-20': { weight: 203, cals: 1550, protein: 170, steps: 10500, lifted: true },
      },
      settings: { startDate: '2026-07-20', startWeight: 203, goal: 178, manualPhase: 2 },
      bail: { w1: { strength: true } },
      lifts: { '2026-07-20': { 'Bench Press': { weight: 185, reps: 5 } } },
    }
    expect(saveData(data)).toBe(true)
    expect(loadData()).toEqual({ data, ok: true })
  })
})

describe('saveData / clearData', () => {
  it('returns false when writes throw (quota, private mode)', () => {
    vi.stubGlobal(
      'localStorage',
      mockStorage({
        setItem: () => {
          throw new Error('quota exceeded')
        },
      }),
    )
    expect(saveData(EMPTY_DATA)).toBe(false)
  })

  it('clears the stored key', () => {
    const store = mockStorage()
    vi.stubGlobal('localStorage', store)
    saveData(EMPTY_DATA)
    expect(clearData()).toBe(true)
    expect(store.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('normalizeData', () => {
  it('returns empty data for non-object payloads', () => {
    expect(normalizeData('nope')).toEqual(EMPTY_DATA)
    expect(normalizeData(null)).toEqual(EMPTY_DATA)
    expect(normalizeData(42)).toEqual(EMPTY_DATA)
  })

  it('drops malformed entries, keys, and settings', () => {
    const raw = {
      entries: {
        '2026-07-01': { weight: 200, lifted: 1 },
        'not-a-date': { weight: 190 },
        '2026-07-02': { weight: 'heavy' },
        '2026-07-03': 'nope',
      },
      settings: { goal: -5, manualPhase: 7, startDate: '2026-07-01', junk: true },
      bail: { w1: { strength: true, made_up: true }, nope: { strength: true }, w2: 'x' },
    }
    expect(normalizeData(raw)).toEqual({
      entries: {
        '2026-07-01': { weight: 200, cals: null, protein: null, steps: null, lifted: false },
      },
      settings: { startDate: '2026-07-01' },
      bail: { w1: { strength: true } },
      lifts: {},
    })
  })

  it('drops malformed lifts and keeps valid ones', () => {
    const raw = {
      lifts: {
        '2026-07-18': {
          'Bench Press': { weight: 185, reps: 5 },
          Squat: { weight: 225, reps: 2.5 },
          Row: { weight: -10, reps: 5 },
          '   ': { weight: 100, reps: 1 },
        },
        'not-a-date': { Bench: { weight: 185, reps: 5 } },
        '2026-07-19': { Bench: 'nope' },
      },
    }
    expect(normalizeData(raw).lifts).toEqual({
      '2026-07-18': {
        'Bench Press': { weight: 185, reps: 5 },
        Squat: { weight: 225, reps: null },
      },
    })
  })
})
