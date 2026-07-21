// Pure helpers for turning WHOOP API v2 records into per-day rows.
// No Deno/browser APIs here — vitest imports this file directly (aggregate.test.ts).

export interface WhoopCycle {
  id: number
  start: string
  end: string | null
  timezone_offset: string
  score_state: string
  score: {
    strain: number
    kilojoule: number
    average_heart_rate: number
    max_heart_rate: number
  } | null
}

export interface WhoopRecovery {
  cycle_id: number
  sleep_id: string
  score_state: string
  score: {
    user_calibrating: boolean
    recovery_score: number
    resting_heart_rate: number
    hrv_rmssd_milli: number
  } | null
}

export interface WhoopSleep {
  id: string
  start: string
  end: string
  timezone_offset: string
  nap: boolean
  score_state: string
  score: {
    stage_summary: {
      total_light_sleep_time_milli: number
      total_slow_wave_sleep_time_milli: number
      total_rem_sleep_time_milli: number
    }
    sleep_performance_percentage: number | null
  } | null
}

export interface WhoopWorkout {
  id: string
  start: string
  end: string
  timezone_offset: string
  sport_name: string
  score_state: string
}

export interface WhoopDayRow {
  day: string
  recovery_score: number | null
  hrv_ms: number | null
  resting_hr: number | null
  sleep_performance: number | null
  sleep_hours: number | null
  strain: number | null
  calories_burned: number | null
  lifted: boolean
}

const KCAL_PER_KJ = 0.239006

export const kjToKcal = (kj: number): number => Math.round(kj * KCAL_PER_KJ)

/** Sports WHOOP names that count as a lift for the "lifted today" habit. */
const LIFT_SPORTS = ['weightlifting', 'powerlifting', 'strength', 'functional fitness', 'crossfit']

export const isLiftSport = (sportName: string): boolean => {
  const s = sportName.toLowerCase()
  return LIFT_SPORTS.some((l) => s.includes(l))
}

const OFFSET = /^([+-])(\d{2}):(\d{2})/

/**
 * Local calendar date (YYYY-MM-DD) of a UTC instant given a WHOOP
 * timezone_offset like "-07:00". Malformed offsets fall back to UTC.
 */
export const localDay = (utcIso: string, timezoneOffset: string): string => {
  const t = Date.parse(utcIso)
  if (Number.isNaN(t)) return ''
  const m = OFFSET.exec(timezoneOffset)
  const offsetMs = m
    ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60_000
    : 0
  return new Date(t + offsetMs).toISOString().slice(0, 10)
}

/** True when the access token is expired or expires within the next minute. */
export const needsRefresh = (expiresAt: string, nowMs: number): boolean => {
  const t = Date.parse(expiresAt)
  return Number.isNaN(t) || t - nowMs < 60_000
}

const round1 = (n: number): number => Math.round(n * 10) / 10

const sleepHours = (s: WhoopSleep): number | null => {
  const st = s.score?.stage_summary
  if (!st) return null
  const ms =
    st.total_light_sleep_time_milli +
    st.total_slow_wave_sleep_time_milli +
    st.total_rem_sleep_time_milli
  return Math.round((ms / 3_600_000) * 100) / 100
}

interface AggregateInput {
  cycles: readonly WhoopCycle[]
  recoveries: readonly WhoopRecovery[]
  sleeps: readonly WhoopSleep[]
  workouts: readonly WhoopWorkout[]
}

/**
 * Bucket WHOOP records into one row per local calendar day.
 * - A cycle (physiological day) lands on the day it started; its recovery
 *   joins via cycle_id. Later cycles win if two start on the same day.
 * - Sleep lands on the day you woke up; naps are ignored; the longest
 *   scored sleep wins.
 * - Any strength-type workout marks the day lifted.
 */
export const aggregateDays = (input: AggregateInput): WhoopDayRow[] => {
  const days = new Map<string, WhoopDayRow>()
  const day = (key: string): WhoopDayRow => {
    const existing = days.get(key)
    if (existing) return existing
    const fresh: WhoopDayRow = {
      day: key,
      recovery_score: null,
      hrv_ms: null,
      resting_hr: null,
      sleep_performance: null,
      sleep_hours: null,
      strain: null,
      calories_burned: null,
      lifted: false,
    }
    days.set(key, fresh)
    return fresh
  }

  const recoveryByCycle = new Map(input.recoveries.map((r) => [r.cycle_id, r]))

  const byStart = [...input.cycles].sort((a, b) => a.start.localeCompare(b.start))
  for (const cycle of byStart) {
    const key = localDay(cycle.start, cycle.timezone_offset)
    if (!key) continue
    const d = day(key)
    if (cycle.score) {
      d.strain = round1(cycle.score.strain)
      d.calories_burned = kjToKcal(cycle.score.kilojoule)
    }
    const rec = recoveryByCycle.get(cycle.id)
    if (rec?.score) {
      d.recovery_score = Math.round(rec.score.recovery_score)
      d.hrv_ms = round1(rec.score.hrv_rmssd_milli)
      d.resting_hr = Math.round(rec.score.resting_heart_rate)
    }
  }

  const keptSleep = new Map<string, WhoopSleep>()
  for (const s of input.sleeps) {
    if (s.nap) continue
    const key = localDay(s.end, s.timezone_offset)
    if (!key) continue
    const prev = keptSleep.get(key)
    if (!prev || (sleepHours(s) ?? 0) > (sleepHours(prev) ?? 0)) keptSleep.set(key, s)
  }
  for (const [key, s] of keptSleep) {
    const d = day(key)
    d.sleep_hours = sleepHours(s)
    const perf = s.score?.sleep_performance_percentage
    d.sleep_performance = perf != null ? Math.round(perf) : null
  }

  for (const w of input.workouts) {
    if (!isLiftSport(w.sport_name)) continue
    const key = localDay(w.start, w.timezone_offset)
    if (!key) continue
    day(key).lifted = true
  }

  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day))
}
