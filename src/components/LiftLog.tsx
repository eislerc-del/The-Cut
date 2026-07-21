import { useRef, useState } from 'react'
import { dayName, num, shortDate, todayStr } from '../lib/format'
import { knownExercises, liftProgressions, resolveExerciseName } from '../lib/lifts'
import type { Progression } from '../lib/lifts'
import type { Lift, Lifts } from '../types'
import {
  BORDER,
  CARD,
  CHALK,
  DISPLAY,
  FAINT,
  GOLD,
  INPUT_BG,
  MUTED,
  RED_TEXT,
} from '../theme'

const HISTORY_SHOWN = 8

const inputStyle = {
  background: INPUT_BG,
  border: `1px solid ${BORDER}`,
  color: CHALK,
  fontSize: 16,
  borderRadius: 8,
  padding: '10px 10px',
  width: '100%',
} as const

interface LiftLogProps {
  lifts: Lifts
  /** Date being logged — follows the log card's selected date. */
  date: string
  onSave: (date: string, exercise: string, lift: Lift) => void
  onDelete: (date: string, exercise: string) => void
}

export function LiftLog({ lifts, date, onSave, onDelete }: LiftLogProps) {
  const [exTxt, setExTxt] = useState('')
  const [weightTxt, setWeightTxt] = useState('')
  const [repsTxt, setRepsTxt] = useState('')
  const [err, setErr] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const exerciseInputRef = useRef<HTMLInputElement>(null)

  const progressions = liftProgressions(lifts)
  const known = knownExercises(lifts)
  const typed = resolveExerciseName(known, exTxt)
  const typedLast = progressions.find((p) => p.name === typed)?.latest

  const add = () => {
    const name = resolveExerciseName(known, exTxt)
    if (!name) {
      setErr('Name the exercise — like Bench Press.')
      exerciseInputRef.current?.focus()
      return
    }
    const weight = num(weightTxt)
    if (weight == null) {
      setErr('Weight needs a number above zero, like 185.')
      return
    }
    const repsNum = repsTxt.trim() === '' ? null : num(repsTxt)
    if (repsTxt.trim() !== '' && (repsNum == null || !Number.isInteger(repsNum))) {
      setErr('Reps is a whole number, like 5 — or leave it blank.')
      return
    }
    onSave(date, name, { weight, reps: repsNum })
    setExTxt('')
    setWeightTxt('')
    setRepsTxt('')
    setErr('')
    exerciseInputRef.current?.focus()
  }

  const requestDelete = (sessionDate: string, exercise: string) => {
    const key = sessionDate + '|' + exercise
    if (confirmDelete === key) {
      onDelete(sessionDate, exercise)
      setConfirmDelete(null)
    } else {
      setConfirmDelete(key)
      setTimeout(() => setConfirmDelete((cur) => (cur === key ? null : cur)), 3000)
    }
  }

  const deltaChip = (p: Progression) => {
    if (p.delta == null) return <span style={{ color: FAINT, fontSize: 11 }}>new</span>
    if (p.delta === 0) return <span style={{ color: MUTED, fontSize: 11 }}>—</span>
    const up = p.delta > 0
    return (
      <span
        className="tabular-nums"
        style={{ color: up ? GOLD : RED_TEXT, fontSize: 12, fontWeight: 600 }}
      >
        {up ? '↑' : '↓'} {up ? '+' : ''}
        {p.delta}
      </span>
    )
  }

  return (
    <section
      className="order-5 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4"
      style={{ background: CARD, border: `1px solid ${BORDER}` }}
    >
      <h2 style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 15, letterSpacing: 2 }}>
        LIFTS{' '}
        {date === todayStr() ? '— TODAY' : '— ' + dayName(date).toUpperCase() + ' ' + shortDate(date)}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
        noValidate
        className="mt-3"
      >
        <label htmlFor="lift-exercise" className="sr-only">
          Exercise
        </label>
        <input
          id="lift-exercise"
          ref={exerciseInputRef}
          list="lift-exercises"
          value={exTxt}
          onChange={(e) => setExTxt(e.target.value)}
          placeholder={known[0] ?? 'Bench Press'}
          autoComplete="off"
          style={inputStyle}
        />
        <datalist id="lift-exercises">
          {known.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 mt-2">
          <div>
            <label htmlFor="lift-weight" className="sr-only">
              Weight in pounds
            </label>
            <input
              id="lift-weight"
              value={weightTxt}
              onChange={(e) => setWeightTxt(e.target.value)}
              inputMode="decimal"
              placeholder={typedLast ? String(typedLast.weight) : 'lbs'}
              className="tabular-nums"
              style={inputStyle}
            />
          </div>
          <div>
            <label htmlFor="lift-reps" className="sr-only">
              Reps
            </label>
            <input
              id="lift-reps"
              value={repsTxt}
              onChange={(e) => setRepsTxt(e.target.value)}
              inputMode="numeric"
              placeholder={typedLast?.reps != null ? String(typedLast.reps) : 'reps'}
              className="tabular-nums"
              style={inputStyle}
            />
          </div>
          <button
            type="submit"
            className="rounded-xl px-4"
            style={{
              background: 'rgba(232,193,90,0.12)',
              border: `1px solid ${GOLD}`,
              color: GOLD,
              fontSize: 13,
              fontWeight: 600,
              minWidth: 64,
            }}
          >
            Log
          </button>
        </div>
        {err && (
          <p role="alert" style={{ color: RED_TEXT, fontSize: 12, marginTop: 6 }}>
            {err}
          </p>
        )}
      </form>

      {progressions.length > 0 && (
        <ul className="mt-3" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {progressions.map((p) => {
            const isOpen = expanded === p.name
            return (
              <li key={p.name} style={{ borderTop: `1px solid #223629` }}>
                <button
                  type="button"
                  onClick={() => setExpanded(isOpen ? null : p.name)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-2 py-2"
                  style={{ background: 'none', border: 'none', color: CHALK, fontSize: 13 }}
                >
                  <span className="truncate" style={{ fontWeight: 600 }}>
                    {p.isPr && p.history.length > 1 && (
                      <span aria-label="personal record" style={{ color: GOLD }}>
                        ★{' '}
                      </span>
                    )}
                    {p.name}
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {deltaChip(p)}
                    <span className="tabular-nums" style={{ fontWeight: 700 }}>
                      {p.latest.weight}
                      {p.latest.reps != null && (
                        <span style={{ color: MUTED, fontWeight: 400 }}>×{p.latest.reps}</span>
                      )}
                    </span>
                  </span>
                </button>
                {isOpen && (
                  <ul className="pb-2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {[...p.history]
                      .reverse()
                      .slice(0, HISTORY_SHOWN)
                      .map((s) => (
                        <li
                          key={s.date}
                          className="flex items-center justify-between"
                          style={{ fontSize: 12, color: MUTED }}
                        >
                          <span>
                            {dayName(s.date)} {shortDate(s.date)}
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="tabular-nums">
                              {s.weight}
                              {s.reps != null ? '×' + s.reps : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => requestDelete(s.date, s.name)}
                              aria-label={
                                confirmDelete === s.date + '|' + s.name
                                  ? `Tap again to delete ${p.name} on ${s.date}`
                                  : `Delete ${p.name} on ${s.date}`
                              }
                              className="inline-flex items-center justify-center"
                              style={{
                                minWidth: 40,
                                minHeight: 36,
                                color:
                                  confirmDelete === s.date + '|' + s.name ? RED_TEXT : FAINT,
                                fontWeight: confirmDelete === s.date + '|' + s.name ? 700 : 400,
                                fontSize: 12,
                                background: 'none',
                                border: 'none',
                              }}
                            >
                              {confirmDelete === s.date + '|' + s.name ? 'sure?' : '✕'}
                            </button>
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {progressions.length === 0 && (
        <p style={{ color: MUTED, fontSize: 12, marginTop: 10 }}>
          Log your top set per exercise. The bar going up while the scale goes down — that's the
          whole game.
        </p>
      )}
    </section>
  )
}
