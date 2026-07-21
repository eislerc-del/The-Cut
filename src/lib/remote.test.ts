import { describe, expect, it } from 'vitest'
import type { Entry, Settings } from '../types'
import {
  bailFromRows,
  bailToRow,
  entriesFromRows,
  entryFromRow,
  entryToRow,
  settingsFromRow,
  settingsToRow,
  weekFromKey,
} from './remote'

const row = {
  user_id: 'u1',
  entry_date: '2026-07-20',
  weight: 203,
  cals: 1550,
  protein: 170,
  steps: 10500,
  lifted: true,
  created_at: '2026-07-20T08:00:00Z',
  updated_at: '2026-07-20T08:00:00Z',
}

describe('entry mapping', () => {
  it('maps a row to an app entry and back', () => {
    const entry = entryFromRow(row)
    expect(entry).toEqual({ weight: 203, cals: 1550, protein: 170, steps: 10500, lifted: true })
    expect(entryToRow('u1', '2026-07-20', entry)).toMatchObject({
      user_id: 'u1',
      entry_date: '2026-07-20',
      weight: 203,
      lifted: true,
    })
  })

  it('keys entriesFromRows by date', () => {
    expect(Object.keys(entriesFromRows([row]))).toEqual(['2026-07-20'])
  })

  it('preserves nulls for unlogged fields', () => {
    const sparse: Entry = { weight: 200, cals: null, protein: null, steps: null, lifted: false }
    expect(entryToRow('u1', '2026-07-01', sparse).cals).toBeNull()
    expect(entryFromRow({ ...row, cals: null }).cals).toBeNull()
  })
})

describe('settings mapping', () => {
  it('returns empty settings for a missing row', () => {
    expect(settingsFromRow(null)).toEqual({})
  })

  it('maps columns and validates manual_phase', () => {
    const s = settingsFromRow({
      user_id: 'u1',
      start_date: '2026-07-01',
      start_weight: 205,
      goal: 178,
      manual_phase: 2,
      created_at: '',
      updated_at: '',
    })
    expect(s).toEqual({ startDate: '2026-07-01', startWeight: 205, goal: 178, manualPhase: 2 })
    expect(
      settingsFromRow({
        user_id: 'u1',
        start_date: null,
        start_weight: null,
        goal: null,
        manual_phase: 7,
        created_at: '',
        updated_at: '',
      }).manualPhase,
    ).toBeUndefined()
  })

  it('converts undefined settings to null columns', () => {
    const empty: Settings = {}
    expect(settingsToRow('u1', empty)).toEqual({
      user_id: 'u1',
      start_date: null,
      start_weight: null,
      goal: null,
      manual_phase: null,
    })
  })
})

describe('bail mapping', () => {
  it('keeps only true flags and keys by wN', () => {
    const bail = bailFromRows([
      {
        user_id: 'u1',
        week: 3,
        strength: true,
        dizzy: false,
        sleep: true,
        food: false,
        created_at: '',
        updated_at: '',
      },
    ])
    expect(bail).toEqual({ w3: { strength: true, sleep: true } })
  })

  it('coerces missing checks to false columns', () => {
    expect(bailToRow('u1', 3, { strength: true })).toEqual({
      user_id: 'u1',
      week: 3,
      strength: true,
      dizzy: false,
      sleep: false,
      food: false,
    })
  })
})

describe('weekFromKey', () => {
  it('parses valid keys and rejects malformed ones', () => {
    expect(weekFromKey('w1')).toBe(1)
    expect(weekFromKey('w12')).toBe(12)
    expect(weekFromKey('w0')).toBeNull()
    expect(weekFromKey('week1')).toBeNull()
    expect(weekFromKey('w')).toBeNull()
    expect(weekFromKey('w1.5')).toBeNull()
  })
})
