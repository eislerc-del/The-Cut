import { describe, expect, it } from 'vitest'
import { autoPhaseFor, clampPhase, weekNumber } from './plan'

describe('weekNumber', () => {
  it('starts at week 1 on day one', () => {
    expect(weekNumber('2026-07-20', '2026-07-20')).toBe(1)
  })

  it('rolls to week 2 after 7 full days', () => {
    expect(weekNumber('2026-07-01', '2026-07-07')).toBe(1)
    expect(weekNumber('2026-07-01', '2026-07-08')).toBe(2)
  })

  it('never goes below week 1 even with a future start date', () => {
    expect(weekNumber('2026-08-01', '2026-07-20')).toBe(1)
  })
})

describe('autoPhaseFor', () => {
  it('maps weeks to the three phases', () => {
    expect(autoPhaseFor(1)).toBe(1)
    expect(autoPhaseFor(4)).toBe(1)
    expect(autoPhaseFor(5)).toBe(2)
    expect(autoPhaseFor(12)).toBe(2)
    expect(autoPhaseFor(13)).toBe(3)
  })
})

describe('clampPhase', () => {
  it('clamps any number into 1..3', () => {
    expect(clampPhase(0)).toBe(1)
    expect(clampPhase(1)).toBe(1)
    expect(clampPhase(2)).toBe(2)
    expect(clampPhase(3)).toBe(3)
    expect(clampPhase(9)).toBe(3)
  })
})
