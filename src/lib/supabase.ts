import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Null until both VITE_SUPABASE_* env vars are set — the app then runs on localStorage only. */
export const supabase: SupabaseClient<Database> | null =
  url && key ? createClient<Database>(url, key) : null

export const supabaseConfigured = supabase !== null
