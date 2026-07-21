import { describe, expect, it } from 'vitest'
import { dayDeficit, whoopDaysFromRows } from './whoop'

describe('whoopDaysFromRows', () => {
  it('maps snake_case rows into camelCase days keyed by date', () => {
    const days = whoopDaysFromRows([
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
    expect(days['2026-07-19']).toEqual({
      recovery: 67,
      hrvMs: 48.3,
      restingHr: 53,
      sleepPerformance: 85,
      sleepHours: 7.5,
      strain: 12.3,
      caloriesBurned: 2390,
      lifted: true,
    })
  })

  it('preserves nulls for unscored fields', () => {
    const days = whoopDaysFromRows([
      {
        day: '2026-07-20',
        recovery_score: null,
        hrv_ms: null,
        resting_hr: null,
        sleep_performance: null,
        sleep_hours: null,
        strain: 4.1,
        calories_burned: 900,
        lifted: false,
      },
    ])
    expect(days['2026-07-20'].recovery).toBeNull()
    expect(days['2026-07-20'].strain).toBe(4.1)
  })
})

describe('dayDeficit', () => {
  it('is burned minus eaten, rounded', () => {
    expect(dayDeficit(2912.4, 1550)).toBe(1362)
  })
  it('is negative in a surplus', () => {
    expect(dayDeficit(2400, 3000)).toBe(-600)
  })
  it('is null until both sides exist', () => {
    expect(dayDeficit(null, 1550)).toBeNull()
    expect(dayDeficit(2900, null)).toBeNull()
  })
})
