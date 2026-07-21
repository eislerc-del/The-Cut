import type { SupabaseClient } from '@supabase/supabase-js'
import { BAIL_SIGNALS } from '../plan'
import type { BailChecks, Data, Entry, Lift, Lifts, Settings } from '../types'
import type { Database } from './database.types'

type Client = SupabaseClient<Database>
type EntryRow = Database['public']['Tables']['entries']['Row']
type EntryInsert = Database['public']['Tables']['entries']['Insert']
type SettingsRow = Database['public']['Tables']['settings']['Row']
type SettingsInsert = Database['public']['Tables']['settings']['Insert']
type BailRow = Database['public']['Tables']['bail_signals']['Row']
type BailInsert = Database['public']['Tables']['bail_signals']['Insert']
type LiftRow = Database['public']['Tables']['lifts']['Row']
type LiftInsert = Database['public']['Tables']['lifts']['Insert']

// ---- row ↔ app-model mapping (pure, unit-tested) --------------------------

export const entryFromRow = (row: EntryRow): Entry => ({
  weight: row.weight,
  cals: row.cals,
  protein: row.protein,
  steps: row.steps,
  lifted: row.lifted,
})

export const entriesFromRows = (rows: readonly EntryRow[]): Record<string, Entry> =>
  Object.fromEntries(rows.map((r) => [r.entry_date, entryFromRow(r)]))

export const settingsFromRow = (row: SettingsRow | null): Settings => {
  if (!row) return {}
  return {
    startDate: row.start_date ?? undefined,
    startWeight: row.start_weight ?? undefined,
    goal: row.goal ?? undefined,
    manualPhase:
      row.manual_phase === 1 || row.manual_phase === 2 || row.manual_phase === 3
        ? row.manual_phase
        : undefined,
  }
}

export const bailFromRows = (rows: readonly BailRow[]): Record<string, BailChecks> =>
  Object.fromEntries(
    rows.map((r) => [
      'w' + r.week,
      Object.fromEntries(
        BAIL_SIGNALS.filter((b) => r[b.k]).map((b): [string, boolean] => [b.k, true]),
      ),
    ]),
  )

export const entryToRow = (userId: string, date: string, e: Entry): EntryInsert => ({
  user_id: userId,
  entry_date: date,
  weight: e.weight,
  cals: e.cals,
  protein: e.protein,
  steps: e.steps,
  lifted: e.lifted,
})

export const settingsToRow = (userId: string, s: Settings): SettingsInsert => ({
  user_id: userId,
  start_date: s.startDate ?? null,
  start_weight: s.startWeight ?? null,
  goal: s.goal ?? null,
  manual_phase: s.manualPhase ?? null,
})

export const bailToRow = (userId: string, week: number, c: BailChecks): BailInsert => ({
  user_id: userId,
  week,
  strength: c.strength === true,
  dizzy: c.dizzy === true,
  sleep: c.sleep === true,
  food: c.food === true,
})

export const liftsFromRows = (rows: readonly LiftRow[]): Lifts => {
  const lifts: Record<string, Record<string, Lift>> = {}
  for (const r of rows) {
    const day = lifts[r.lift_date] ?? {}
    day[r.exercise] = { weight: r.weight, reps: r.reps }
    lifts[r.lift_date] = day
  }
  return lifts
}

export const liftToRow = (
  userId: string,
  date: string,
  exercise: string,
  lift: Lift,
): LiftInsert => ({
  user_id: userId,
  lift_date: date,
  exercise,
  weight: lift.weight,
  reps: lift.reps,
})

/** Parse the app's "w3"-style week keys; returns null for anything malformed. */
export const weekFromKey = (key: string): number | null => {
  if (!/^w\d+$/.test(key)) return null
  const week = Number(key.slice(1))
  return Number.isInteger(week) && week >= 1 ? week : null
}

const hasSettings = (s: Settings): boolean =>
  s.startDate != null || s.startWeight != null || s.goal != null || s.manualPhase != null

// ---- remote store ---------------------------------------------------------

export interface RemoteStore {
  load: () => Promise<Data>
  /** One-time upload of locally stored data into an empty database. */
  seed: (data: Data) => Promise<void>
  saveEntry: (date: string, entry: Entry, settings: Settings) => Promise<void>
  deleteEntry: (date: string) => Promise<void>
  saveSettings: (settings: Settings) => Promise<void>
  saveBailWeek: (week: number, checks: BailChecks) => Promise<void>
  /** Upsert one lift; entry rides along when logging it also flipped the day's lifted flag. */
  saveLift: (date: string, exercise: string, lift: Lift, entry?: Entry) => Promise<void>
  deleteLift: (date: string, exercise: string) => Promise<void>
  clearAll: () => Promise<void>
}

const throwIfError = (error: { message: string } | null): void => {
  if (error) throw new Error(error.message)
}

export const makeRemoteStore = (client: Client, userId: string): RemoteStore => ({
  async load() {
    const [entriesRes, settingsRes, bailRes, liftsRes] = await Promise.all([
      client.from('entries').select('*').eq('user_id', userId),
      client.from('settings').select('*').eq('user_id', userId).maybeSingle(),
      client.from('bail_signals').select('*').eq('user_id', userId),
      client.from('lifts').select('*').eq('user_id', userId),
    ])
    throwIfError(entriesRes.error)
    throwIfError(settingsRes.error)
    throwIfError(bailRes.error)
    throwIfError(liftsRes.error)
    return {
      entries: entriesFromRows(entriesRes.data ?? []),
      settings: settingsFromRow(settingsRes.data),
      bail: bailFromRows(bailRes.data ?? []),
      lifts: liftsFromRows(liftsRes.data ?? []),
    }
  },

  async seed(data) {
    const entryRows = Object.entries(data.entries).map(([date, e]) => entryToRow(userId, date, e))
    const bailRows = Object.entries(data.bail).flatMap(([key, checks]) => {
      const week = weekFromKey(key)
      return week != null ? [bailToRow(userId, week, checks)] : []
    })
    const liftRows = Object.entries(data.lifts).flatMap(([date, day]) =>
      Object.entries(day).map(([exercise, lift]) => liftToRow(userId, date, exercise, lift)),
    )
    const ops: Array<PromiseLike<void>> = []
    if (entryRows.length > 0)
      ops.push(
        client
          .from('entries')
          .upsert(entryRows, { onConflict: 'user_id,entry_date' })
          .then((r) => throwIfError(r.error)),
      )
    if (hasSettings(data.settings))
      ops.push(
        client
          .from('settings')
          .upsert(settingsToRow(userId, data.settings), { onConflict: 'user_id' })
          .then((r) => throwIfError(r.error)),
      )
    if (bailRows.length > 0)
      ops.push(
        client
          .from('bail_signals')
          .upsert(bailRows, { onConflict: 'user_id,week' })
          .then((r) => throwIfError(r.error)),
      )
    if (liftRows.length > 0)
      ops.push(
        client
          .from('lifts')
          .upsert(liftRows, { onConflict: 'user_id,lift_date,exercise' })
          .then((r) => throwIfError(r.error)),
      )
    await Promise.all(ops)
  },

  async saveEntry(date, entry, settings) {
    const [entryRes, settingsRes] = await Promise.all([
      client.from('entries').upsert(entryToRow(userId, date, entry), { onConflict: 'user_id,entry_date' }),
      client.from('settings').upsert(settingsToRow(userId, settings), { onConflict: 'user_id' }),
    ])
    throwIfError(entryRes.error)
    throwIfError(settingsRes.error)
  },

  async deleteEntry(date) {
    const { error } = await client
      .from('entries')
      .delete()
      .eq('user_id', userId)
      .eq('entry_date', date)
    throwIfError(error)
  },

  async saveSettings(settings) {
    const { error } = await client
      .from('settings')
      .upsert(settingsToRow(userId, settings), { onConflict: 'user_id' })
    throwIfError(error)
  },

  async saveBailWeek(week, checks) {
    const { error } = await client
      .from('bail_signals')
      .upsert(bailToRow(userId, week, checks), { onConflict: 'user_id,week' })
    throwIfError(error)
  },

  async saveLift(date, exercise, lift, entry) {
    const ops = [
      client
        .from('lifts')
        .upsert(liftToRow(userId, date, exercise, lift), {
          onConflict: 'user_id,lift_date,exercise',
        })
        .then((r) => throwIfError(r.error)),
    ]
    if (entry)
      ops.push(
        client
          .from('entries')
          .upsert(entryToRow(userId, date, entry), { onConflict: 'user_id,entry_date' })
          .then((r) => throwIfError(r.error)),
      )
    await Promise.all(ops)
  },

  async deleteLift(date, exercise) {
    const { error } = await client
      .from('lifts')
      .delete()
      .eq('user_id', userId)
      .eq('lift_date', date)
      .eq('exercise', exercise)
    throwIfError(error)
  },

  async clearAll() {
    const [a, b, c, d] = await Promise.all([
      client.from('entries').delete().eq('user_id', userId),
      client.from('settings').delete().eq('user_id', userId),
      client.from('bail_signals').delete().eq('user_id', userId),
      client.from('lifts').delete().eq('user_id', userId),
    ])
    throwIfError(a.error)
    throwIfError(b.error)
    throwIfError(c.error)
    throwIfError(d.error)
  },
})
