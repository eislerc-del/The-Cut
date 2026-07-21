import { toDate } from './lib/format'
import type { BailKey, Phase } from './types'

export interface PhaseInfo {
  name: string
  cals: string
  weeks: string
  note: string
}

export const PHASES: Record<Phase, PhaseInfo> = {
  1: {
    name: 'AGGRESSIVE START',
    cals: '1,500–1,600',
    weeks: 'Weeks 1–4',
    note: 'Hard cap 4 weeks. Never below 1,500.',
  },
  2: {
    name: 'THE ENGINE',
    cals: '1,900–2,100',
    weeks: 'Weeks 5–12',
    note: 'Raising calories here IS the plan, not a failure.',
  },
  3: {
    name: 'GLIDE',
    cals: '2,300–2,500',
    weeks: 'Weeks 13+',
    note: 'Taper toward maintenance (~2,800). No yo-yo.',
  },
}

export interface BailSignal {
  k: BailKey
  label: string
}

export const BAIL_SIGNALS: readonly BailSignal[] = [
  { k: 'strength', label: 'Strength dropping' },
  { k: 'dizzy', label: 'Dizziness' },
  { k: 'sleep', label: 'Broken sleep' },
  { k: 'food', label: 'Food obsession' },
]

export const DEFAULT_GOAL = 178
export const PHASE_1_END_WEEK = 4
export const PHASE_2_END_WEEK = 12
export const PLAN_WEEKS_SHOWN = 16

const WEEK_MS = 7 * 86400000

export const weekNumber = (startDate: string, today: string): number =>
  Math.max(1, Math.floor((toDate(today).getTime() - toDate(startDate).getTime()) / WEEK_MS) + 1)

export const autoPhaseFor = (week: number): Phase =>
  week <= PHASE_1_END_WEEK ? 1 : week <= PHASE_2_END_WEEK ? 2 : 3

export const clampPhase = (n: number): Phase => (n <= 1 ? 1 : n >= 3 ? 3 : 2)
