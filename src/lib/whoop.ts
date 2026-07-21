import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

type Client = SupabaseClient<Database>
type WhoopDailyRow = Database['public']['Tables']['whoop_daily']['Row']

export interface WhoopDay {
  recovery: number | null
  hrvMs: number | null
  restingHr: number | null
  sleepPerformance: number | null
  sleepHours: number | null
  strain: number | null
  caloriesBurned: number | null
  lifted: boolean
}

/** Keyed by YYYY-MM-DD. */
export type WhoopDays = Record<string, WhoopDay>

// The sync endpoint returns rows in the same snake_case shape as the table
type WhoopDayPayload = Omit<WhoopDailyRow, 'user_id' | 'updated_at'>

export const whoopDayFromRow = (row: WhoopDayPayload): WhoopDay => ({
  recovery: row.recovery_score,
  hrvMs: row.hrv_ms,
  restingHr: row.resting_hr,
  sleepPerformance: row.sleep_performance,
  sleepHours: row.sleep_hours,
  strain: row.strain,
  caloriesBurned: row.calories_burned,
  lifted: row.lifted,
})

export const whoopDaysFromRows = (rows: readonly WhoopDayPayload[]): WhoopDays =>
  Object.fromEntries(rows.map((r) => [r.day, whoopDayFromRow(r)]))

/**
 * Estimated deficit for a day: WHOOP calories burned minus logged intake.
 * Positive = deficit. Null until both numbers exist.
 */
export const dayDeficit = (burned: number | null, eaten: number | null): number | null =>
  burned != null && eaten != null ? Math.round(burned - eaten) : null

interface SyncResponse {
  connected: boolean
  reason?: string
  days?: WhoopDayPayload[]
}

const invokeError = (error: { message?: string } | null): Error =>
  new Error(error?.message ?? 'WHOOP request failed')

/** Ask the Edge Function for the WHOOP authorize URL to send the browser to. */
export const requestConnectUrl = async (client: Client): Promise<string> => {
  const { data, error } = await client.functions.invoke<{ url?: string }>('whoop/connect')
  if (error || !data?.url) throw invokeError(error)
  return data.url
}

/** Sync the last two weeks. Resolves with connection state plus fresh days. */
export const syncWhoop = async (
  client: Client,
): Promise<{ connected: boolean; days: WhoopDays }> => {
  const { data, error } = await client.functions.invoke<SyncResponse>('whoop/sync')
  if (error || !data) throw invokeError(error)
  return { connected: data.connected, days: whoopDaysFromRows(data.days ?? []) }
}

/** Fallback read of already-synced days when the sync call itself fails. */
export const loadWhoopDays = async (client: Client, userId: string): Promise<WhoopDays> => {
  const { data, error } = await client
    .from('whoop_daily')
    .select('*')
    .eq('user_id', userId)
    .order('day', { ascending: true })
  if (error) throw new Error(error.message)
  return whoopDaysFromRows(data ?? [])
}

export const disconnectWhoop = async (client: Client): Promise<void> => {
  const { error } = await client.functions.invoke('whoop/disconnect')
  if (error) throw invokeError(error)
}
