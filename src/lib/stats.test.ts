import { describe, expect, it } from 'vitest'
import { GOLD, MUTED, RED_TEXT } from '../theme'
import type { EntryWithDate, WeighEntry } from '../types'
import { buildChartData, execStats, insightFor, weeklyStats } from './stats'

const weigh = (date: string, weight: number): WeighEntry => ({
  date,
  weight,
  cals: null,
  protein: null,
  steps: null,
  lifted: false,
})

const entry = (date: string, over: Partial<EntryWithDate> = {}): EntryWithDate => ({
  date,
  weight: null,
  cals: null,
  protein: null,
  steps: null,
  lifted: false,
  ...over,
})

describe('buildChartData', () => {
  it('computes a rolling 7-day average per weigh-in', () => {
    const points = buildChartData([
      weigh('2026-07-01', 200),
      weigh('2026-07-02', 202),
      weigh('2026-07-08', 198),
    ])
    expect(points[0]).toEqual({ label: '7/1', weight: 200, avg: 200 })
    expect(points[1].avg).toBe(201) // (200 + 202) / 2
    expect(points[2].avg).toBe(200) // window drops 7/1: (202 + 198) / 2
  })

  it('returns an empty array with no weigh-ins', () => {
    expect(buildChartData([])).toEqual([])
  })
})

describe('weeklyStats', () => {
  it('returns nulls with no weigh-ins', () => {
    expect(weeklyStats([], null)).toEqual({ cur: null, change: null, total: null })
  })

  it("compares this week's average to last week's and to the start weight", () => {
    const s = weeklyStats(
      [
        weigh('2026-07-01', 204),
        weigh('2026-07-03', 202),
        weigh('2026-07-09', 200),
        weigh('2026-07-10', 199),
      ],
      205,
    )
    expect(s.cur).toBe(199.5)
    expect(s.change).toBe(-3.5) // 199.5 vs prior-week avg of 203
    expect(s.total).toBe(5.5) // 205 start − 199.5 current
  })

  it('leaves change null without a prior week of data', () => {
    const s = weeklyStats([weigh('2026-07-09', 200), weigh('2026-07-10', 199)], null)
    expect(s.cur).toBe(199.5)
    expect(s.change).toBeNull()
    expect(s.total).toBeNull()
  })
})

describe('execStats', () => {
  it('averages only logged values within the last 7 days', () => {
    const stats = execStats(
      [
        entry('2026-07-10', { protein: 500, steps: 500, lifted: true }), // outside window
        entry('2026-07-18', { protein: 170, lifted: true }),
        entry('2026-07-19', { protein: 150, steps: 12000 }),
        entry('2026-07-20', { lifted: true }),
      ],
      '2026-07-20',
    )
    expect(stats).toEqual({ protein: 160, steps: 12000, lifts: 2 })
  })

  it('returns nulls and zero lifts with no recent entries', () => {
    expect(execStats([], '2026-07-20')).toEqual({ protein: null, steps: null, lifts: 0 })
  })
})

describe('insightFor', () => {
  it('asks for more data when there is no weekly change yet', () => {
    expect(insightFor(null, 3).c).toBe(MUTED)
  })

  it('treats a fast early drop as water weight', () => {
    expect(insightFor(-3.5, 2).c).toBe(GOLD)
  })

  it('flags a fast drop after week 2', () => {
    expect(insightFor(-3.5, 5).c).toBe(RED_TEXT)
  })

  it('confirms the target pace', () => {
    expect(insightFor(-1.5, 5).c).toBe(GOLD)
  })

  it('nudges on a slow week', () => {
    expect(insightFor(-0.4, 5).c).toBe(MUTED)
  })

  it('flags a flat or up week', () => {
    expect(insightFor(0.3, 5).c).toBe(RED_TEXT)
  })
})
