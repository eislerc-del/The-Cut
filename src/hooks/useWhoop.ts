import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { toDate, todayStr } from '../lib/format'
import { supabase } from '../lib/supabase'
import { disconnectWhoop, loadWhoopDays, requestConnectUrl, syncWhoop } from '../lib/whoop'
import type { WhoopDays } from '../lib/whoop'

export type WhoopStatus =
  | 'unavailable' // local mode or signed out — hide the card entirely
  | 'syncing'
  | 'disconnected'
  | 'connecting' // waiting for the redirect to WHOOP's consent page
  | 'connected'
  | 'error'

export interface WhoopState {
  status: WhoopStatus
  /** Synced metrics keyed by YYYY-MM-DD. */
  days: WhoopDays
  connect: () => void
  refresh: () => void
  disconnect: () => void
}

/** Read and strip the ?whoop=connected|error param the OAuth callback adds. */
const consumeReturnFlag = (): string | null => {
  const params = new URLSearchParams(window.location.search)
  const flag = params.get('whoop')
  if (flag != null) {
    params.delete('whoop')
    const qs = params.toString()
    history.replaceState(
      null,
      '',
      window.location.pathname + (qs ? '?' + qs : '') + window.location.hash,
    )
  }
  return flag
}

/** Dev-only preview: `localStorage.setItem('whoop-demo', '1')` renders fixture data. */
const demoDays = (): WhoopDays | null => {
  try {
    if (!import.meta.env.DEV || localStorage.getItem('whoop-demo') == null) return null
  } catch {
    return null
  }
  const today = toDate(todayStr()).getTime()
  const out: WhoopDays = {}
  for (let i = 0; i < 14; i++) {
    const key = new Date(today - i * 86_400_000 + 43_200_000).toISOString().slice(0, 10)
    out[key] = {
      recovery: 45 + ((i * 17) % 50),
      hrvMs: 40 + ((i * 7) % 25),
      restingHr: 50 + (i % 6),
      sleepPerformance: 70 + ((i * 11) % 28),
      sleepHours: 6.5 + ((i * 3) % 4) * 0.5,
      strain: 8 + ((i * 5) % 9),
      caloriesBurned: 2600 + ((i * 211) % 600),
      lifted: i % 7 !== 2 && i % 7 !== 5,
    }
  }
  return out
}

/**
 * WHOOP connection state. Requires Supabase + a session (the Edge Function
 * holds the OAuth tokens); local mode reports 'unavailable' and renders nothing.
 */
export const useWhoop = (session: Session | null): WhoopState => {
  const client = supabase
  const userId = session?.user.id ?? null
  const [status, setStatus] = useState<WhoopStatus>('unavailable')
  const [days, setDays] = useState<WhoopDays>({})

  const sync = useCallback(
    async (returnedWithError: boolean): Promise<void> => {
      if (!client || !userId) return
      setStatus('syncing')
      try {
        const res = await syncWhoop(client)
        if (res.connected) {
          setDays(res.days)
          setStatus('connected')
        } else {
          setDays({})
          setStatus(returnedWithError ? 'error' : 'disconnected')
        }
      } catch {
        // Sync unreachable — fall back to whatever was already synced
        try {
          const cached = await loadWhoopDays(client, userId)
          setDays(cached)
          setStatus(Object.keys(cached).length > 0 ? 'connected' : 'error')
        } catch {
          setStatus('error')
        }
      }
    },
    [client, userId],
  )

  useEffect(() => {
    const demo = demoDays()
    if (demo) {
      setDays(demo)
      setStatus('connected')
      return
    }
    if (!client || !userId) {
      setStatus('unavailable')
      setDays({})
      return
    }
    void sync(consumeReturnFlag() === 'error')
  }, [client, userId, sync])

  const connect = () => {
    if (!client) return
    setStatus('connecting')
    requestConnectUrl(client)
      .then((url) => window.location.assign(url))
      .catch(() => setStatus('error'))
  }

  const disconnect = () => {
    if (!client) return
    disconnectWhoop(client)
      .then(() => {
        setDays({})
        setStatus('disconnected')
      })
      .catch(() => setStatus('error'))
  }

  return { status, days, connect, refresh: () => void sync(false), disconnect }
}
