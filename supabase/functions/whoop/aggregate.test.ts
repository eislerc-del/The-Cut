import { describe, expect, it } from 'vitest'
import {
  aggregateDays,
  isLiftSport,
  kjToKcal,
  localDay,
  needsRefresh,
} from './aggregate'
import type { WhoopCycle, WhoopRecovery, WhoopSleep, WhoopWorkout } from './aggregate'

const cycle = (over: Partial<WhoopCycle> = {}): WhoopCycle => ({
  id: 1,
  start: '2026-07-19T09:30:00.000Z',
  end: null,
  timezone_offset: '-07:00',
  score_state: 'SCORED',
  score: { strain: 12.34, kilojoule: 10000, average_heart_rate: 70, max_heart_rate: 150 },
  ...over,
})

const recovery = (over: Partial<WhoopRecovery> = {}): WhoopRecovery => ({
  cycle_id: 1,
  sleep_id: 's1',
  score_state: 'SCORED',
  score: {
    user_calibrating: false,
    recovery_score: 67.4,
    resting_heart_rate: 52.6,
    hrv_rmssd_milli: 48.27,
  },
  ...over,
})

const sleep = (over: Partial<WhoopSleep> = {}): WhoopSleep => ({
  id: 's1',
  start: '2026-07-19T05:00:00.000Z',
  end: '2026-07-19T12:30:00.000Z',
  timezone_offset: '-07:00',
  nap: false,
  score_state: 'SCORED',
  score: {
    stage_summary: {
      total_light_sleep_time_milli: 4 * 3_600_000,
      total_slow_wave_sleep_time_milli: 2 * 3_600_000,
      total_rem_sleep_time_milli: 90 * 60_000,
    },
    sleep_performance_percentage: 84.6,
  },
  ...over,
})

const workout = (over: Partial<WhoopWorkout> = {}): WhoopWorkout => ({
  id: 'w1',
  start: '2026-07-19T17:00:00.000Z',
  end: '2026-07-19T18:00:00.000Z',
  timezone_offset: '-07:00',
  sport_name: 'weightlifting',
  score_state: 'SCORED',
  ...over,
})

describe('kjToKcal', () => {
  it('converts kilojoules to whole kcal', () => {
    expect(kjToKcal(10000)).toBe(2390)
    expect(kjToKcal(0)).toBe(0)
  })
})

describe('isLiftSport', () => {
  it('matches strength-type sports case-insensitively', () => {
    expect(isLiftSport('Weightlifting')).toBe(true)
    expect(isLiftSport('Functional Fitness')).toBe(true)
    expect(isLiftSport('Powerlifting')).toBe(true)
  })
  it('rejects cardio sports', () => {
    expect(isLiftSport('Running')).toBe(false)
    expect(isLiftSport('Cycling')).toBe(false)
  })
})

describe('localDay', () => {
  it('shifts a UTC instant into the record timezone', () => {
    // 02:00 UTC on the 20th is still the 19th in Pacific time
    expect(localDay('2026-07-20T02:00:00.000Z', '-07:00')).toBe('2026-07-19')
    expect(localDay('2026-07-20T02:00:00.000Z', '+05:30')).toBe('2026-07-20')
  })
  it('falls back to UTC for malformed offsets', () => {
    expect(localDay('2026-07-20T02:00:00.000Z', 'bogus')).toBe('2026-07-20')
  })
  it('returns empty string for unparseable timestamps', () => {
    expect(localDay('not-a-date', '-07:00')).toBe('')
  })
})

describe('needsRefresh', () => {
  const now = Date.parse('2026-07-20T12:00:00.000Z')
  it('is true when expired or expiring within a minute', () => {
    expect(needsRefresh('2026-07-20T11:00:00.000Z', now)).toBe(true)
    expect(needsRefresh('2026-07-20T12:00:30.000Z', now)).toBe(true)
    expect(needsRefresh('garbage', now)).toBe(true)
  })
  it('is false with more than a minute left', () => {
    expect(needsRefresh('2026-07-20T13:00:00.000Z', now)).toBe(false)
  })
})

describe('aggregateDays', () => {
  it('joins cycle, recovery, sleep, and workouts onto one local day', () => {
    const rows = aggregateDays({
      cycles: [cycle()],
      recoveries: [recovery()],
      sleeps: [sleep()],
      workouts: [workout()],
    })
    expect(rows).toEqual([
      {
        day: '2026-07-19',
        recovery_score: 67,
        hrv_ms: 48.3,
        resting_hr: 53,
        sleep_performance: 85,
        sleep_hours: 7.5,
        strain: 12.3,
        calories_burned: 2390,
        lifted: true,
      },
    ])
  })

  it('drops naps and keeps the longest sleep of the day', () => {
    const short = sleep({
      id: 's2',
      score: {
        stage_summary: {
          total_light_sleep_time_milli: 30 * 60_000,
          total_slow_wave_sleep_time_milli: 0,
          total_rem_sleep_time_milli: 0,
        },
        sleep_performance_percentage: 20,
      },
    })
    const napRecord = sleep({ id: 's3', nap: true, score: null })
    const rows = aggregateDays({
      cycles: [],
      recoveries: [],
      sleeps: [short, sleep(), napRecord],
      workouts: [],
    })
    expect(rows).toHaveLength(1)
    expect(rows[0].sleep_hours).toBe(7.5)
    expect(rows[0].sleep_performance).toBe(85)
  })

  it('does not mark cardio-only days as lifted', () => {
    const rows = aggregateDays({
      cycles: [cycle({ score: null })],
      recoveries: [],
      sleeps: [],
      workouts: [workout({ sport_name: 'Running' })],
    })
    expect(rows[0]).toMatchObject({ lifted: false, strain: null, calories_burned: null })
  })

  it('lets the later cycle win when two start on the same local day', () => {
    const early = cycle({ id: 1, start: '2026-07-19T08:00:00.000Z' })
    const late = cycle({
      id: 2,
      start: '2026-07-19T20:00:00.000Z',
      score: { strain: 5.5, kilojoule: 4184, average_heart_rate: 60, max_heart_rate: 120 },
    })
    const rows = aggregateDays({
      cycles: [late, early],
      recoveries: [recovery({ cycle_id: 2, score: null })],
      sleeps: [],
      workouts: [],
    })
    expect(rows).toHaveLength(1)
    expect(rows[0].strain).toBe(5.5)
    expect(rows[0].calories_burned).toBe(1000)
  })

  it('returns days sorted ascending', () => {
    const rows = aggregateDays({
      cycles: [
        cycle({ id: 2, start: '2026-07-19T09:00:00.000Z' }),
        cycle({ id: 1, start: '2026-07-18T09:00:00.000Z' }),
      ],
      recoveries: [],
      sleeps: [],
      workouts: [],
    })
    expect(rows.map((r) => r.day)).toEqual(['2026-07-18', '2026-07-19'])
  })
})
