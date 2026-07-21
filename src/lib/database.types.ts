// Row types for the schema in supabase/schema.sql, in the shape `supabase gen types`
// produces. Regenerate from the live database if the schema changes.

export interface Database {
  public: {
    Tables: {
      entries: {
        Row: {
          user_id: string
          entry_date: string
          weight: number | null
          cals: number | null
          protein: number | null
          steps: number | null
          lifted: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          entry_date: string
          weight?: number | null
          cals?: number | null
          protein?: number | null
          steps?: number | null
          lifted?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          entry_date?: string
          weight?: number | null
          cals?: number | null
          protein?: number | null
          steps?: number | null
          lifted?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          user_id: string
          start_date: string | null
          start_weight: number | null
          goal: number | null
          manual_phase: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          start_date?: string | null
          start_weight?: number | null
          goal?: number | null
          manual_phase?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          start_date?: string | null
          start_weight?: number | null
          goal?: number | null
          manual_phase?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      lifts: {
        Row: {
          user_id: string
          lift_date: string
          exercise: string
          weight: number
          reps: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          lift_date: string
          exercise: string
          weight: number
          reps?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          lift_date?: string
          exercise?: string
          weight?: number
          reps?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      whoop_daily: {
        Row: {
          user_id: string
          day: string
          recovery_score: number | null
          hrv_ms: number | null
          resting_hr: number | null
          sleep_performance: number | null
          sleep_hours: number | null
          strain: number | null
          calories_burned: number | null
          lifted: boolean
          updated_at: string
        }
        Insert: {
          user_id: string
          day: string
          recovery_score?: number | null
          hrv_ms?: number | null
          resting_hr?: number | null
          sleep_performance?: number | null
          sleep_hours?: number | null
          strain?: number | null
          calories_burned?: number | null
          lifted?: boolean
          updated_at?: string
        }
        Update: {
          user_id?: string
          day?: string
          recovery_score?: number | null
          hrv_ms?: number | null
          resting_hr?: number | null
          sleep_performance?: number | null
          sleep_hours?: number | null
          strain?: number | null
          calories_burned?: number | null
          lifted?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      bail_signals: {
        Row: {
          user_id: string
          week: number
          strength: boolean
          dizzy: boolean
          sleep: boolean
          food: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          week: number
          strength?: boolean
          dizzy?: boolean
          sleep?: boolean
          food?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          week?: number
          strength?: boolean
          dizzy?: boolean
          sleep?: boolean
          food?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: { [_ in never]: never }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
