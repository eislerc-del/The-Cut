import { describe, expect, it } from 'vitest'
import { exerciseKey, knownExercises, liftProgressions, resolveExerciseName } from './lifts'
import type { Lifts } from '../types'

const LIFTS: Lifts = {
  '2026-07-10': { 'Bench Press': { weight: 175, reps: 5 }, Squat: { weight: 225, reps: 5 } },
  '2026-07-14': { 'bench press': { weight: 180, reps: 5 } },
  '2026-07-18': { 'Bench Press': { weight: 185, reps: 4 } },
}

describe('exerciseKey', () => {
  it('normalizes case and whitespace', () => {
    expect(exerciseKey('  Bench   Press ')).toBe('bench press')
    expect(exerciseKey('bench press')).toBe('bench press')
  })
})

describe('resolveExerciseName', () => {
  it('reuses existing casing for a known exercise', () => {
    expect(resolveExerciseName(['Bench Press', 'Squat'], 'bench   press')).toBe('Bench Press')
  })
  it('keeps the cleaned input for a new exercise', () => {
    expect(resolveExerciseName(['Bench Press'], '  Overhead  Press ')).toBe('Overhead Press')
  })
})

describe('liftProgressions', () => {
  it('groups case-insensitively, sorts history ascending, most recent exercise first', () => {
    const [bench, squat] = liftProgressions(LIFTS)
    expect(bench.name).toBe('Bench Press')
    expect(bench.history.map((s) => s.weight)).toEqual([175, 180, 185])
    expect(squat.name).toBe('Squat')
  })

  it('keeps each session\'s stored name so deletes can target the exact key', () => {
    const [bench] = liftProgressions(LIFTS)
    expect(bench.history.map((s) => s.name)).toEqual(['Bench Press', 'bench press', 'Bench Press'])
  })

  it('computes delta vs the previous session', () => {
    const [bench, squat] = liftProgressions(LIFTS)
    expect(bench.delta).toBe(5)
    expect(squat.delta).toBeNull()
  })

  it('flags PRs on ties or new highs only', () => {
    const [bench] = liftProgressions(LIFTS)
    expect(bench.isPr).toBe(true)
    const down = liftProgressions({
      ...LIFTS,
      '2026-07-20': { 'Bench Press': { weight: 165, reps: 5 } },
    })
    expect(down[0].isPr).toBe(false)
  })

  it('handles empty input', () => {
    expect(liftProgressions({})).toEqual([])
  })
})

describe('knownExercises', () => {
  it('lists display names, most recently used first', () => {
    expect(knownExercises(LIFTS)).toEqual(['Bench Press', 'Squat'])
  })
})
