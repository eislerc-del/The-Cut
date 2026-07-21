import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { makeRemoteStore } from '../lib/remote'
import type { RemoteStore } from '../lib/remote'
import { clearData, loadData, saveData } from '../lib/storage'
import { supabase } from '../lib/supabase'
import { EMPTY_DATA, isEmptyData } from '../types'
import type { BailChecks, Data, Entry, Lift, Settings } from '../types'

export interface CutStore {
  data: Data
  /** True while the initial fetch from Supabase is in flight. */
  loading: boolean
  /** False when the latest save failed (localStorage broken, or sync rejected). */
  storageOk: boolean
  backend: 'supabase' | 'local'
  saveEntry: (date: string, entry: Entry, settings: Settings) => void
  deleteEntry: (date: string) => void
  saveSettings: (settings: Settings) => void
  saveBailWeek: (week: number, checks: BailChecks) => void
  saveLift: (date: string, exercise: string, lift: Lift) => void
  deleteLift: (date: string, exercise: string) => void
  resetAll: () => void
}

/**
 * Tracker state. Signed in with Supabase configured → reads/writes the database
 * (with localStorage as a mirror); otherwise localStorage alone. On first sign-in
 * with an empty database, any existing local data is seeded up.
 */
export const useCutData = (session: Session | null): CutStore => {
  const remote: RemoteStore | null = useMemo(
    () => (supabase && session ? makeRemoteStore(supabase, session.user.id) : null),
    [session],
  )
  const [initial] = useState(loadData)
  const [data, setData] = useState<Data>(initial.data)
  const [ok, setOk] = useState(initial.ok)
  const [loading, setLoading] = useState(remote != null)

  useEffect(() => {
    if (!remote) {
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const remoteData = await remote.load()
        const local = loadData().data
        const seedFromLocal = isEmptyData(remoteData) && !isEmptyData(local)
        if (seedFromLocal) await remote.seed(local)
        const next = seedFromLocal ? local : remoteData
        if (!cancelled) {
          setData(next)
          saveData(next)
          setOk(true)
        }
      } catch {
        // Keep whatever is cached locally visible; the banner flags the sync failure
        if (!cancelled) setOk(false)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [remote])

  const apply = (next: Data, write: (r: RemoteStore) => Promise<void>) => {
    setData(next)
    const localOk = saveData(next)
    if (remote) {
      write(remote)
        .then(() => setOk(true))
        .catch(() => setOk(false))
    } else {
      setOk(localOk)
    }
  }

  return {
    data,
    loading,
    storageOk: ok,
    backend: remote ? 'supabase' : 'local',
    saveEntry: (date, entry, settings) =>
      apply({ ...data, settings, entries: { ...data.entries, [date]: entry } }, (r) =>
        r.saveEntry(date, entry, settings),
      ),
    deleteEntry: (date) =>
      apply(
        {
          ...data,
          entries: Object.fromEntries(Object.entries(data.entries).filter(([d]) => d !== date)),
        },
        (r) => r.deleteEntry(date),
      ),
    saveSettings: (settings) => apply({ ...data, settings }, (r) => r.saveSettings(settings)),
    saveBailWeek: (week, checks) =>
      apply({ ...data, bail: { ...data.bail, ['w' + week]: checks } }, (r) =>
        r.saveBailWeek(week, checks),
      ),
    saveLift: (date, exercise, lift) => {
      const lifts = {
        ...data.lifts,
        [date]: { ...(data.lifts[date] ?? {}), [exercise]: lift },
      }
      // Logging a lift also marks the day as lifted (creating a bare entry if needed)
      const existing = data.entries[date]
      const flagged: Entry | null = existing?.lifted
        ? null
        : {
            weight: existing?.weight ?? null,
            cals: existing?.cals ?? null,
            protein: existing?.protein ?? null,
            steps: existing?.steps ?? null,
            lifted: true,
          }
      const entries = flagged ? { ...data.entries, [date]: flagged } : data.entries
      apply({ ...data, entries, lifts }, (r) =>
        r.saveLift(date, exercise, lift, flagged ?? undefined),
      )
    },
    deleteLift: (date, exercise) => {
      const day = Object.fromEntries(
        Object.entries(data.lifts[date] ?? {}).filter(([name]) => name !== exercise),
      )
      const lifts =
        Object.keys(day).length > 0
          ? { ...data.lifts, [date]: day }
          : Object.fromEntries(Object.entries(data.lifts).filter(([d]) => d !== date))
      apply({ ...data, lifts }, (r) => r.deleteLift(date, exercise))
    },
    resetAll: () => {
      setData(EMPTY_DATA)
      const localOk = clearData()
      if (remote) {
        remote
          .clearAll()
          .then(() => setOk(true))
          .catch(() => setOk(false))
      } else {
        setOk(localOk)
      }
    },
  }
}
