import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { BoardScreen } from './components/BoardScreen'
import { Field } from './components/Field'
import { LiftLog } from './components/LiftLog'
import { Mini } from './components/Mini'
import { WhoopCard } from './components/WhoopCard'
import { useCutData } from './hooks/useCutData'
import { useWhoop } from './hooks/useWhoop'
import { dayName, num, shortDate, todayStr } from './lib/format'
import { buildChartData, execStats, insightFor, weeklyStats } from './lib/stats'
import {
  BAIL_SIGNALS,
  DEFAULT_GOAL,
  PHASES,
  PHASE_1_END_WEEK,
  PHASE_2_END_WEEK,
  PLAN_WEEKS_SHOWN,
  autoPhaseFor,
  clampPhase,
  weekNumber,
} from './plan'
import {
  BOARD,
  BODY,
  BORDER,
  CARD,
  CHALK,
  DISPLAY,
  FAINT,
  GOLD,
  INPUT_BG,
  MUTED,
  RED,
  RED_TEXT,
} from './theme'
import type { BailKey, Entry, EntryWithDate, WeighEntry } from './types'

const TrendChart = lazy(() => import('./components/TrendChart'))

const cardTitleStyle = {
  fontFamily: DISPLAY,
  fontWeight: 600,
  fontSize: 15,
  letterSpacing: 2,
} as const

interface CutTrackerProps {
  session: Session | null
  onSignOut?: () => Promise<void>
}

export default function CutTracker({ session, onSignOut }: CutTrackerProps) {
  const store = useCutData(session)
  const { data, loading, storageOk, backend } = store
  const whoop = useWhoop(session)
  const [formDate, setFormDate] = useState(todayStr())
  const [weightTxt, setWeightTxt] = useState('')
  const [calsTxt, setCalsTxt] = useState('')
  const [proteinTxt, setProteinTxt] = useState('')
  const [stepsTxt, setStepsTxt] = useState('')
  const [lifted, setLifted] = useState(false)
  const [flash, setFlash] = useState(false)
  const [err, setErr] = useState('')
  const [goalTxt, setGoalTxt] = useState(() => String(data.settings.goal ?? DEFAULT_GOAL))
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const weightInputRef = useRef<HTMLInputElement>(null)

  // Prefill when the selected date changes or the remote load lands — but not on
  // other entry updates, which must not clobber in-progress typing
  useEffect(() => {
    if (loading) return
    const e = data.entries[formDate]
    setWeightTxt(e?.weight != null ? String(e.weight) : '')
    setCalsTxt(e?.cals != null ? String(e.cals) : '')
    setProteinTxt(e?.protein != null ? String(e.protein) : '')
    setStepsTxt(e?.steps != null ? String(e.steps) : '')
    setLifted(e ? e.lifted : false)
    setErr('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formDate, loading])

  // Adopt the goal that arrives with the remote load (and normalize after edits)
  useEffect(() => {
    if (!loading) setGoalTxt(String(data.settings.goal ?? DEFAULT_GOAL))
  }, [loading, data.settings.goal])

  const sorted = useMemo<EntryWithDate[]>(
    () =>
      Object.entries(data.entries)
        .map(([date, e]) => ({ date, ...e }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data.entries],
  )
  const weighs = useMemo(
    () => sorted.filter((e): e is WeighEntry => e.weight != null),
    [sorted],
  )

  const startDate = data.settings.startDate ?? sorted[0]?.date ?? todayStr()
  const startWeight = data.settings.startWeight ?? weighs[0]?.weight ?? null
  const goal = data.settings.goal ?? DEFAULT_GOAL

  const week = weekNumber(startDate, todayStr())
  const autoPhase = autoPhaseFor(week)
  const phase = clampPhase(Math.max(autoPhase, data.settings.manualPhase ?? 1))

  const chartData = useMemo(() => buildChartData(weighs), [weighs])
  const stats = useMemo(() => weeklyStats(weighs, startWeight), [weighs, startWeight])
  const exec = useMemo(() => execStats(sorted, todayStr()), [sorted])
  const insight = insightFor(stats.change, week)

  const wkKey = 'w' + week
  const bail = data.bail[wkKey] ?? {}
  const bailCount = BAIL_SIGNALS.filter((b) => bail[b.k]).length
  const toggleBail = (k: BailKey) => store.saveBailWeek(week, { ...bail, [k]: !bail[k] })
  const advance = () =>
    store.saveSettings({ ...data.settings, manualPhase: clampPhase(phase + 1) })

  const saveEntry = () => {
    const w = num(weightTxt)
    if (w == null) {
      setErr('Enter your weight — a number above zero, like 203.4.')
      weightInputRef.current?.focus()
      return
    }
    const entry: Entry = {
      weight: w,
      cals: num(calsTxt),
      protein: num(proteinTxt),
      steps: num(stepsTxt),
      lifted,
    }
    const base = data.settings
    const withStart =
      !base.startDate || formDate < base.startDate
        ? { ...base, startDate: formDate, startWeight: w }
        : base
    const settings = withStart.startWeight == null ? { ...withStart, startWeight: w } : withStart
    store.saveEntry(formDate, entry, settings)
    setErr('')
    setFlash(true)
    setTimeout(() => setFlash(false), 1400)
  }

  const requestDelete = (date: string) => {
    if (confirmDelete === date) {
      store.deleteEntry(date)
      setConfirmDelete(null)
    } else {
      setConfirmDelete(date)
      setTimeout(() => setConfirmDelete((cur) => (cur === date ? null : cur)), 3000)
    }
  }

  const commitGoal = () => {
    const g = num(goalTxt)
    if (g != null) store.saveSettings({ ...data.settings, goal: g })
    else setGoalTxt(String(goal))
  }

  const reset = () => {
    if (!confirmReset) {
      setConfirmReset(true)
      setTimeout(() => setConfirmReset(false), 3000)
      return
    }
    store.resetAll()
    setGoalTxt(String(DEFAULT_GOAL))
    setConfirmReset(false)
  }

  const cells = Array.from({ length: PLAN_WEEKS_SHOWN }, (_, i) => i + 1)
  const history = [...sorted].reverse().slice(0, 14)

  if (loading) return <BoardScreen>Loading your board…</BoardScreen>

  return (
    <div
      className="screen"
      style={{
        background: `radial-gradient(900px 480px at 50% -10%, rgba(242,239,230,0.06), transparent 60%), ${BOARD}`,
        fontFamily: BODY,
        color: CHALK,
      }}
    >
      <div className="max-w-md lg:max-w-5xl mx-auto px-4 lg:px-6 pb-16 pt-6 lg:pt-8">
        <header className="flex items-start justify-between mb-5 lg:mb-7">
          <div>
            <h1
              style={{
                fontFamily: DISPLAY,
                fontWeight: 700,
                fontSize: 38,
                lineHeight: 1,
                letterSpacing: 2,
              }}
            >
              THE CUT
            </h1>
            <p style={{ color: MUTED, fontSize: 12, marginTop: 5 }}>
              {startWeight
                ? `${startWeight} → ${goal} lbs`
                : 'Scale every morning. Bathroom first, before food.'}
            </p>
          </div>
          <div
            style={{
              background: GOLD,
              color: BOARD,
              fontFamily: DISPLAY,
              fontWeight: 700,
              fontSize: 13,
              letterSpacing: 1.5,
              padding: '5px 10px',
              borderRadius: 4,
              transform: 'rotate(-3deg)',
              marginTop: 4,
            }}
          >
            WEEK {week} · P{phase}
          </div>
        </header>

        {!storageOk && (
          <div
            role="alert"
            className="rounded-xl px-3 py-2 mb-3"
            style={{ border: `1px solid ${RED}`, color: RED_TEXT, fontSize: 12 }}
          >
            {backend === 'supabase'
              ? 'Sync failed — recent changes are only on this device.'
              : "Storage unavailable — entries won't survive a refresh."}
          </div>
        )}

        {/*
          Mobile: one flex column, ordered by the order-N classes (wrappers are
          display:contents so every card is a direct flex item).
          Desktop: the two wrappers become real columns — data on the left,
          actions in a right rail.
        */}
        <main className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-x-6">
          <div className="contents lg:block lg:min-w-0">
            {/* Weigh-in board */}
            <section
              className="order-2 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4"
              style={{ background: CARD, border: `1px solid ${BORDER}` }}
            >
              <div className="flex items-end justify-between">
                <div>
                  <h2 style={{ fontSize: 11, letterSpacing: 1.4, color: MUTED, fontWeight: 600 }}>
                    7-DAY AVG — THE TRUTH
                  </h2>
                  <div className="flex items-baseline gap-2">
                    <span
                      className="tabular-nums"
                      style={{
                        fontFamily: DISPLAY,
                        fontWeight: 700,
                        fontSize: 58,
                        lineHeight: 1.05,
                        color: CHALK,
                      }}
                    >
                      {stats.cur != null ? stats.cur : '—'}
                    </span>
                    <span style={{ color: FAINT, fontSize: 12 }}>lbs</span>
                  </div>
                </div>
                <div className="text-right" style={{ fontSize: 12 }}>
                  <div style={{ color: MUTED }}>this week</div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontFamily: DISPLAY,
                      fontWeight: 700,
                      fontSize: 22,
                      color: stats.change == null ? FAINT : stats.change < 0 ? GOLD : RED,
                    }}
                  >
                    {stats.change != null ? (stats.change > 0 ? '+' : '') + stats.change : '—'}
                  </div>
                  <div style={{ color: MUTED, marginTop: 4 }}>total lost</div>
                  <div
                    className="tabular-nums"
                    style={{
                      fontFamily: DISPLAY,
                      fontWeight: 700,
                      fontSize: 22,
                      color: stats.total != null && stats.total > 0 ? GOLD : FAINT,
                    }}
                  >
                    {stats.total != null ? stats.total : '—'}
                  </div>
                </div>
              </div>
              <p
                style={{
                  fontSize: 13,
                  color: insight.c,
                  marginTop: 10,
                  borderTop: `1px solid ${BORDER}`,
                  paddingTop: 10,
                }}
              >
                {insight.txt}
              </p>
            </section>

            {/* Trend chart */}
            <section
              className="order-3 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4"
              style={{ background: CARD, border: `1px solid ${BORDER}` }}
            >
              <div className="flex justify-between items-center mb-2">
                <h2 style={cardTitleStyle}>TREND</h2>
                <label
                  className="flex items-center gap-1 py-1"
                  style={{ fontSize: 12, color: MUTED }}
                >
                  goal
                  <input
                    value={goalTxt}
                    onChange={(e) => setGoalTxt(e.target.value)}
                    onBlur={commitGoal}
                    inputMode="decimal"
                    name="goal"
                    className="rounded-md text-right tabular-nums"
                    style={{
                      width: 64,
                      background: INPUT_BG,
                      border: `1px solid ${BORDER}`,
                      color: CHALK,
                      fontSize: 16,
                      padding: '6px 8px',
                    }}
                  />
                </label>
              </div>
              {chartData.length >= 2 ? (
                <Suspense fallback={<div className="h-[236px] lg:h-[326px]" aria-hidden="true" />}>
                  <TrendChart data={chartData} goal={goal} />
                </Suspense>
              ) : (
                <p className="py-10 text-center" style={{ color: MUTED, fontSize: 13 }}>
                  Two or more weigh-ins and your trend shows up here.
                </p>
              )}
            </section>

            {/* Execution */}
            <section
              aria-label="Last 7 days execution"
              className="order-6 grid grid-cols-3 gap-2 lg:gap-3 mb-3 lg:mb-4"
            >
              <Mini
                label="PROTEIN AVG"
                value={exec.protein != null ? exec.protein + 'g' : '—'}
                ok={exec.protein != null && exec.protein >= 160}
                target="160–180g"
              />
              <Mini
                label="STEPS AVG"
                value={
                  exec.steps != null
                    ? exec.steps >= 1000
                      ? (exec.steps / 1000).toFixed(1) + 'k'
                      : exec.steps
                    : '—'
                }
                ok={exec.steps != null && exec.steps >= 10000}
                target="10k+"
              />
              <Mini label="LIFTS (7D)" value={exec.lifts} ok={exec.lifts >= 3} target="3–4" />
            </section>

            {/* WHOOP (renders nothing in local mode) */}
            <WhoopCard whoop={whoop} calsFor={(d) => data.entries[d]?.cals ?? null} />

            {/* History */}
            {history.length > 0 && (
              <section
                className="order-9 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4"
                style={{ background: CARD, border: `1px solid ${BORDER}` }}
              >
                <h2 style={{ ...cardTitleStyle, marginBottom: 8 }}>HISTORY</h2>
                <table className="w-full" style={{ borderCollapse: 'collapse', fontSize: 12 }}>
                  <caption className="sr-only">Logged entries, most recent first</caption>
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">Date</th>
                      <th scope="col">Weight in pounds</th>
                      <th scope="col">Calories</th>
                      <th scope="col">Protein in grams</th>
                      <th scope="col">Lifted</th>
                      <th scope="col">Delete</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((e) => (
                      <tr key={e.date} style={{ borderBottom: '1px solid #223629' }}>
                        <td style={{ color: MUTED, padding: '4px 0' }}>
                          {dayName(e.date)} {shortDate(e.date)}
                        </td>
                        <td className="tabular-nums" style={{ fontWeight: 700 }}>
                          {e.weight != null ? e.weight : '—'}
                        </td>
                        <td className="tabular-nums" style={{ color: MUTED }}>
                          {e.cals != null ? e.cals + ' cal' : '—'}
                        </td>
                        <td className="tabular-nums" style={{ color: MUTED }}>
                          {e.protein != null ? e.protein + 'g' : '—'}
                        </td>
                        <td style={{ color: e.lifted ? GOLD : BORDER, textAlign: 'center' }}>
                          <span aria-hidden="true">{e.lifted ? '●' : '○'}</span>
                          <span className="sr-only">{e.lifted ? 'lifted' : 'no lift'}</span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => requestDelete(e.date)}
                            aria-label={
                              confirmDelete === e.date
                                ? `Tap again to delete the entry for ${e.date}`
                                : `Delete the entry for ${e.date}`
                            }
                            className="inline-flex items-center justify-center"
                            style={{
                              minWidth: 44,
                              minHeight: 44,
                              color: confirmDelete === e.date ? RED_TEXT : FAINT,
                              fontWeight: confirmDelete === e.date ? 700 : 400,
                              fontSize: 12,
                              background: 'none',
                              border: 'none',
                            }}
                          >
                            {confirmDelete === e.date ? (
                              'sure?'
                            ) : (
                              <svg
                                width="14"
                                height="14"
                                viewBox="0 0 14 14"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M2 2l10 10M12 2L2 12"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                />
                              </svg>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </div>

          <div className="contents lg:block">
            {/* Phase card */}
            <section
              className="order-1 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4"
              style={{ background: CARD, border: `1px solid ${BORDER}` }}
            >
              <div className="flex items-center justify-between">
                <h2 style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 18, letterSpacing: 1.5 }}>
                  PHASE {phase} — <span style={{ color: GOLD }}>{PHASES[phase].name}</span>
                </h2>
                {(data.settings.manualPhase ?? 1) > autoPhase && (
                  <span style={{ fontSize: 11, color: MUTED }}>advanced early ✓</span>
                )}
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <div
                  className="tabular-nums"
                  style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, color: GOLD }}
                >
                  {PHASES[phase].cals}
                </div>
                <div style={{ color: MUTED, fontSize: 12 }}>cal/day</div>
              </div>
              <p style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>{PHASES[phase].note}</p>
              <p style={{ color: FAINT, fontSize: 12, marginTop: 2 }}>
                Protein 160–180g · 10k+ steps · 1 maintenance day/wk (~2,800)
              </p>
              <div
                className="flex mt-3"
                style={{ gap: 3 }}
                role="img"
                aria-label={`Week ${week} of ${PLAN_WEEKS_SHOWN} on the plan, phase ${phase} of 3`}
              >
                {cells.map((c) => (
                  <div
                    key={c}
                    aria-hidden="true"
                    className="flex-1 rounded-full"
                    style={{
                      height: 5,
                      background: c < week ? '#B5964A' : c === week ? GOLD : '#31493B',
                      marginRight: c === PHASE_1_END_WEEK || c === PHASE_2_END_WEEK ? 7 : 0,
                    }}
                  />
                ))}
              </div>
              <div
                className="flex justify-between mt-1"
                aria-hidden="true"
                style={{ color: FAINT, fontSize: 11 }}
              >
                <span>wk 1–4</span>
                <span>5–12</span>
                <span>13+</span>
              </div>
            </section>

            {/* Log entry */}
            <section
              className="order-4 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4"
              style={{ background: CARD, border: `1px solid ${BORDER}` }}
            >
              <div className="flex justify-between items-center mb-3">
                <h2 style={cardTitleStyle}>
                  LOG{' '}
                  {formDate === todayStr()
                    ? 'TODAY'
                    : dayName(formDate).toUpperCase() + ' ' + shortDate(formDate)}
                </h2>
                <div>
                  <label htmlFor="log-date" className="sr-only">
                    Date to log
                  </label>
                  <input
                    id="log-date"
                    type="date"
                    value={formDate}
                    max={todayStr()}
                    onChange={(e) => e.target.value && setFormDate(e.target.value)}
                    style={{
                      background: INPUT_BG,
                      border: `1px solid ${BORDER}`,
                      color: MUTED,
                      fontSize: 13,
                      borderRadius: 8,
                      padding: '8px 8px',
                      colorScheme: 'dark',
                    }}
                  />
                </div>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  saveEntry()
                }}
                noValidate
              >
                <div className="grid grid-cols-2 gap-2">
                  <Field
                    id="weight"
                    label="WEIGHT (LBS)"
                    value={weightTxt}
                    onChange={setWeightTxt}
                    placeholder="203.0"
                    inputMode="decimal"
                    required
                    error={err || undefined}
                    inputRef={weightInputRef}
                  />
                  <Field
                    id="cals"
                    label="CALORIES"
                    value={calsTxt}
                    onChange={setCalsTxt}
                    placeholder="1550"
                    inputMode="numeric"
                  />
                  <Field
                    id="protein"
                    label="PROTEIN (G)"
                    value={proteinTxt}
                    onChange={setProteinTxt}
                    placeholder="170"
                    inputMode="numeric"
                  />
                  <Field
                    id="steps"
                    label="STEPS"
                    value={stepsTxt}
                    onChange={setStepsTxt}
                    placeholder="10000"
                    inputMode="numeric"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setLifted(!lifted)}
                  aria-pressed={lifted}
                  className="w-full rounded-xl mt-2 py-3"
                  style={{
                    background: lifted ? 'rgba(232,193,90,0.12)' : INPUT_BG,
                    border: `1px solid ${lifted ? GOLD : BORDER}`,
                    color: lifted ? GOLD : MUTED,
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  {lifted ? '✓ Lifted today' : 'Lifted today?'}
                </button>
                <button
                  type="submit"
                  className="w-full rounded-xl mt-2 py-3"
                  style={{
                    background: flash ? '#CBA847' : GOLD,
                    color: BOARD,
                    fontFamily: DISPLAY,
                    fontWeight: 700,
                    fontSize: 18,
                    letterSpacing: 3,
                  }}
                >
                  {flash ? 'SAVED ✓' : data.entries[formDate] ? 'UPDATE ENTRY' : 'LOG IT'}
                </button>
                <span className="sr-only" role="status">
                  {flash ? 'Entry saved' : ''}
                </span>
              </form>
            </section>

            {/* Lift progression (follows the log card's selected date) */}
            <LiftLog lifts={data.lifts} date={formDate} onSave={store.saveLift} onDelete={store.deleteLift} />

            {/* Bail signals */}
            <section
              className="order-8 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4"
              style={{ background: CARD, border: `1px solid ${bailCount >= 2 ? RED : BORDER}` }}
            >
              <h2 style={cardTitleStyle}>BAIL SIGNALS — WEEK {week}</h2>
              <p style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>
                2+ checked = move to the next phase early. That's the plan working, not failing.
              </p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {BAIL_SIGNALS.map((b) => (
                  <button
                    key={b.k}
                    type="button"
                    onClick={() => toggleBail(b.k)}
                    aria-pressed={!!bail[b.k]}
                    className="rounded-xl py-3 px-2"
                    style={{
                      background: bail[b.k] ? 'rgba(228,87,77,0.14)' : INPUT_BG,
                      border: `1px solid ${bail[b.k] ? RED : BORDER}`,
                      color: bail[b.k] ? RED_TEXT : MUTED,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {bail[b.k] ? <span aria-hidden="true">✕ </span> : null}
                    {b.label}
                  </button>
                ))}
              </div>
              {bailCount >= 2 && phase < 3 && (
                <button
                  type="button"
                  onClick={advance}
                  className="w-full rounded-xl mt-3 py-3"
                  style={{
                    background: RED,
                    color: '#FFF6F0',
                    fontFamily: DISPLAY,
                    fontWeight: 700,
                    fontSize: 19,
                    letterSpacing: 2,
                  }}
                >
                  EAT MORE — ADVANCE TO PHASE {phase + 1}
                </button>
              )}
              {bailCount >= 2 && phase >= 3 && (
                <p role="alert" style={{ color: RED_TEXT, fontSize: 12, marginTop: 10 }}>
                  Phase 3 with 2+ signals: take a full week at maintenance (~2,800) and reassess.
                </p>
              )}
            </section>
          </div>
        </main>

        <footer
          className="flex items-center justify-between px-1"
          style={{ fontSize: 12, color: FAINT }}
        >
          <span role="status">
            {backend === 'supabase'
              ? storageOk
                ? 'Synced to your database'
                : 'Sync failed — kept on this device'
              : storageOk
                ? 'Saves automatically between sessions'
                : 'Not saving — storage unavailable'}
          </span>
          <div className="flex items-center gap-2">
            {onSignOut && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                style={{
                  color: FAINT,
                  background: 'none',
                  border: 'none',
                  padding: '12px 8px',
                }}
              >
                Sign out
              </button>
            )}
            <button
              type="button"
              onClick={reset}
              style={{
                color: confirmReset ? RED_TEXT : FAINT,
                fontWeight: confirmReset ? 700 : 400,
                background: 'none',
                border: 'none',
                padding: '12px 8px',
              }}
            >
              {confirmReset ? 'Tap again to wipe everything' : 'Reset all'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
