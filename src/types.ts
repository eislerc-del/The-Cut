export interface Entry {
  weight: number | null
  cals: number | null
  protein: number | null
  steps: number | null
  lifted: boolean
}

export type EntryWithDate = Entry & { date: string }

export type WeighEntry = EntryWithDate & { weight: number }

export type Phase = 1 | 2 | 3

export type BailKey = 'strength' | 'dizzy' | 'sleep' | 'food'

export type BailChecks = Partial<Record<BailKey, boolean>>

export interface Settings {
  startDate?: string
  startWeight?: number
  goal?: number
  manualPhase?: Phase
}

/** Top set logged for one exercise on one day. */
export interface Lift {
  weight: number
  reps: number | null
}

/** Lifts keyed by date, then by exercise display name. */
export type Lifts = Record<string, Record<string, Lift>>

export interface Data {
  entries: Record<string, Entry>
  settings: Settings
  bail: Record<string, BailChecks>
  lifts: Lifts
}

export const EMPTY_DATA: Data = { entries: {}, settings: {}, bail: {}, lifts: {} }

export const isEmptyData = (d: Data): boolean =>
  Object.keys(d.entries).length === 0 &&
  Object.keys(d.bail).length === 0 &&
  Object.keys(d.lifts).length === 0 &&
  d.settings.startDate == null &&
  d.settings.startWeight == null &&
  d.settings.goal == null &&
  d.settings.manualPhase == null
