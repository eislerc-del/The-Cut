import { GOLD, MUTED, RED_TEXT } from '../theme'
import type { EntryWithDate, WeighEntry } from '../types'
import { shortDate, toDate } from './format'

const DAY_MS = 86400000
const WEEK_MS = 7 * DAY_MS

export interface ChartPoint {
  label: string
  weight: number
  avg: number
}

/** One point per weigh-in, with a rolling 7-day average alongside the raw weight. */
export const buildChartData = (weighs: readonly WeighEntry[]): ChartPoint[] =>
  weighs.map((e) => {
    const t = toDate(e.date).getTime()
    const window = weighs.filter((x) => {
      const xt = toDate(x.date).getTime()
      return xt <= t && xt > t - WEEK_MS
    })
    const avg = window.reduce((sum, x) => sum + x.weight, 0) / window.length
    return { label: shortDate(e.date), weight: e.weight, avg: +avg.toFixed(1) }
  })

export interface WeeklyStats {
  /** This week's 7-day average. */
  cur: number | null
  /** Difference vs the previous week's average (negative = losing). */
  change: number | null
  /** Total lost since the recorded start weight. */
  total: number | null
}

export const weeklyStats = (
  weighs: readonly WeighEntry[],
  startWeight: number | null,
): WeeklyStats => {
  if (!weighs.length) return { cur: null, change: null, total: null }
  const last = weighs[weighs.length - 1]
  const t = toDate(last.date).getTime()
  const inWindow = (from: number, to: number) =>
    weighs.filter((x) => {
      const xt = toDate(x.date).getTime()
      return xt > from && xt <= to
    })
  const avg = (a: readonly WeighEntry[]): number | null =>
    a.length ? a.reduce((sum, x) => sum + x.weight, 0) / a.length : null
  const cur = avg(inWindow(t - WEEK_MS, t))
  const prev = avg(inWindow(t - 2 * WEEK_MS, t - WEEK_MS))
  return {
    cur: cur != null ? +cur.toFixed(1) : null,
    change: cur != null && prev != null ? +(cur - prev).toFixed(1) : null,
    total: cur != null && startWeight != null ? +(startWeight - cur).toFixed(1) : null,
  }
}

export interface ExecStats {
  protein: number | null
  steps: number | null
  lifts: number
}

/** Averages over the last 7 days, counting only days where the value was logged. */
export const execStats = (entries: readonly EntryWithDate[], today: string): ExecStats => {
  const cutoff = toDate(today).getTime() - WEEK_MS
  const recent = entries.filter((e) => toDate(e.date).getTime() > cutoff)
  const avgOf = (key: 'protein' | 'steps'): number | null => {
    const vals = recent.map((e) => e[key]).filter((v): v is number => v != null)
    return vals.length ? Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length) : null
  }
  return {
    protein: avgOf('protein'),
    steps: avgOf('steps'),
    lifts: recent.filter((e) => e.lifted).length,
  }
}

export interface Insight {
  txt: string
  c: string
}

export const insightFor = (change: number | null, week: number): Insight => {
  if (change == null)
    return {
      txt: 'Log daily. You need about two weeks of weigh-ins before the rate means anything.',
      c: MUTED,
    }
  if (change <= -3)
    return week <= 2
      ? {
          txt: 'Dropping fast — normal in the first two weeks. Most of it is water. Hold steady.',
          c: GOLD,
        }
      : {
          txt: 'Faster than 3 lbs/week past the water drop. Eat toward the top of your range.',
          c: RED_TEXT,
        }
  if (change <= -1.2)
    return { txt: "Right in the pocket. This is the pace — don't cut deeper.", c: GOLD }
  if (change < 0)
    return { txt: 'A bit slow. Tighten tracking accuracy before you touch calories.', c: MUTED }
  return {
    txt: 'Flat or up. Recheck logging first — hidden calories are the usual culprit.',
    c: RED_TEXT,
  }
}
