import type { Lift, Lifts } from '../types'

export interface LiftSession extends Lift {
  date: string
  /** The exact stored name for this session — may differ in casing from the display name. */
  name: string
}

export interface Progression {
  /** Display name — the casing from the most recent session. */
  name: string
  /** All sessions for this exercise, oldest first. */
  history: LiftSession[]
  latest: LiftSession
  /** Weight change vs the previous session; null with fewer than two sessions. */
  delta: number | null
  /** True when the latest session ties or sets the top weight. */
  isPr: boolean
}

/** Canonical key so "Bench Press" and "bench  press" track as one exercise. */
export const exerciseKey = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toLowerCase()

/** Clean a typed name, reusing the existing casing when the exercise is known. */
export const resolveExerciseName = (known: readonly string[], input: string): string => {
  const cleaned = input.trim().replace(/\s+/g, ' ')
  return known.find((k) => exerciseKey(k) === exerciseKey(cleaned)) ?? cleaned
}

/**
 * Group lifts into one progression per exercise (case/whitespace-insensitive),
 * ordered by most recent session first.
 */
export const liftProgressions = (lifts: Lifts): Progression[] => {
  const byKey = new Map<string, LiftSession[]>()
  for (const [date, day] of Object.entries(lifts)) {
    for (const [name, lift] of Object.entries(day)) {
      const key = exerciseKey(name)
      const sessions = byKey.get(key) ?? []
      sessions.push({ date, weight: lift.weight, reps: lift.reps, name })
      byKey.set(key, sessions)
    }
  }
  const progressions: Progression[] = []
  for (const sessions of byKey.values()) {
    sessions.sort((a, b) => a.date.localeCompare(b.date))
    const latest = sessions[sessions.length - 1]
    const prev = sessions.length > 1 ? sessions[sessions.length - 2] : null
    const top = Math.max(...sessions.map((s) => s.weight))
    progressions.push({
      name: latest.name,
      history: sessions,
      latest,
      delta: prev ? Math.round((latest.weight - prev.weight) * 100) / 100 : null,
      isPr: latest.weight >= top,
    })
  }
  return progressions.sort((a, b) => b.latest.date.localeCompare(a.latest.date))
}

/** Exercise names for the quick-add datalist, most recently used first. */
export const knownExercises = (lifts: Lifts): string[] =>
  liftProgressions(lifts).map((p) => p.name)
