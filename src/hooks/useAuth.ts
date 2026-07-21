import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from '../lib/supabase'

export interface Auth {
  /** False when the VITE_SUPABASE_* env vars are missing — the app stays local-only. */
  configured: boolean
  /** True once the initial session check has finished. */
  ready: boolean
  session: Session | null
  /** Resolve to an error/status message to show the user, or null on success. */
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

export const useAuth = (): Auth => {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabaseConfigured)

  useEffect(() => {
    if (!supabase) return
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(() => setReady(true))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const signIn = async (email: string, password: string): Promise<string | null> => {
    if (!supabase) return 'Supabase is not configured.'
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? error.message : null
  }

  const signUp = async (email: string, password: string): Promise<string | null> => {
    if (!supabase) return 'Supabase is not configured.'
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) return error.message
    return data.session ? null : 'Account created — confirm via the email you received, then sign in.'
  }

  const signOut = async (): Promise<void> => {
    if (supabase) await supabase.auth.signOut()
  }

  return { configured: supabaseConfigured, ready, session, signIn, signUp, signOut }
}
