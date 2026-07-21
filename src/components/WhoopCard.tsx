import type { WhoopState } from '../hooks/useWhoop'
import { addDays, dayName, shortDate, todayStr } from '../lib/format'
import { dayDeficit } from '../lib/whoop'
import type { WhoopDay } from '../lib/whoop'
import { BORDER, CARD, CHALK, DISPLAY, FAINT, GOLD, INPUT_BG, MUTED, RED_TEXT } from '../theme'

const titleStyle = {
  fontFamily: DISPLAY,
  fontWeight: 600,
  fontSize: 15,
  letterSpacing: 2,
} as const

const sectionClass = 'order-7 rounded-2xl p-4 lg:p-5 mb-3 lg:mb-4'
const sectionStyle = { background: CARD, border: `1px solid ${BORDER}` } as const

const smallButtonStyle = {
  background: 'none',
  border: 'none',
  color: FAINT,
  fontSize: 12,
  padding: '8px 6px',
} as const

const fmt = (n: number): string => n.toLocaleString('en-US')

interface StatProps {
  label: string
  value: string
  color: string
  sub: string
}

function Stat({ label, value, color, sub }: StatProps) {
  return (
    <div className="rounded-xl p-3" style={{ background: INPUT_BG, border: `1px solid ${BORDER}` }}>
      <div style={{ fontSize: 11, letterSpacing: 1.2, color: MUTED, fontWeight: 600 }}>{label}</div>
      <div
        className="tabular-nums"
        style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 22, color }}
      >
        {value}
      </div>
      <div style={{ fontSize: 11, color: FAINT }}>{sub}</div>
    </div>
  )
}

const recoveryColor = (score: number): string =>
  score >= 67 ? GOLD : score >= 34 ? CHALK : RED_TEXT

/** Latest day with data: today if synced, otherwise the most recent one. */
const pickDay = (days: WhoopState['days']): { date: string; day: WhoopDay } | null => {
  const today = todayStr()
  if (days[today]) return { date: today, day: days[today] }
  const latest = Object.keys(days).sort().pop()
  return latest ? { date: latest, day: days[latest] } : null
}

interface WhoopCardProps {
  whoop: WhoopState
  /** Calories logged for a given YYYY-MM-DD date, for the deficit line. */
  calsFor: (date: string) => number | null
}

export function WhoopCard({ whoop, calsFor }: WhoopCardProps) {
  const { status } = whoop
  if (status === 'unavailable') return null

  if (status === 'disconnected' || status === 'connecting' || status === 'error') {
    return (
      <section className={sectionClass} style={sectionStyle} aria-label="WHOOP">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 style={titleStyle}>WHOOP</h2>
            <p style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>
              {status === 'error'
                ? "Couldn't reach WHOOP. Retry, or reconnect your account."
                : 'Pull in recovery, sleep, strain and calories burned automatically.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {status === 'error' && (
              <button type="button" onClick={whoop.refresh} style={smallButtonStyle}>
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={whoop.connect}
              disabled={status === 'connecting'}
              className="rounded-xl px-4 py-3"
              style={{
                background: 'rgba(232,193,90,0.12)',
                border: `1px solid ${GOLD}`,
                color: GOLD,
                fontSize: 13,
                fontWeight: 600,
                opacity: status === 'connecting' ? 0.6 : 1,
              }}
            >
              {status === 'connecting' ? 'Opening WHOOP…' : status === 'error' ? 'Reconnect' : 'Connect WHOOP'}
            </button>
          </div>
        </div>
      </section>
    )
  }

  if (status === 'syncing') {
    return (
      <section className={sectionClass} style={sectionStyle} aria-label="WHOOP">
        <h2 style={titleStyle}>WHOOP</h2>
        <p role="status" style={{ color: MUTED, fontSize: 12, marginTop: 2 }}>
          Syncing your last two weeks…
        </p>
      </section>
    )
  }

  const picked = pickDay(whoop.days)
  const today = todayStr()
  // WHOOP only finalizes strain/calories when the physiological day closes, so
  // the deficit line uses the latest day with a burn number (usually yesterday)
  const burnDate =
    Object.keys(whoop.days)
      .filter((d) => whoop.days[d].caloriesBurned != null)
      .sort()
      .pop() ?? null
  const burned = burnDate != null ? whoop.days[burnDate].caloriesBurned : null
  const eaten = burnDate != null ? calsFor(burnDate) : null
  const deficit = dayDeficit(burned, eaten)
  const deficitInfo =
    burnDate != null && burned != null && eaten != null && deficit != null
      ? { date: burnDate, burned, eaten, deficit }
      : null

  return (
    <section className={sectionClass} style={sectionStyle} aria-label="WHOOP">
      <div className="flex items-center justify-between">
        <h2 style={titleStyle}>
          WHOOP
          {picked && (
            <span style={{ color: MUTED }}>
              {' — '}
              {picked.date === today
                ? 'TODAY'
                : dayName(picked.date).toUpperCase() + ' ' + shortDate(picked.date)}
            </span>
          )}
        </h2>
        <div className="flex items-center">
          <button type="button" onClick={whoop.refresh} style={smallButtonStyle}>
            Sync
          </button>
          <button type="button" onClick={whoop.disconnect} style={smallButtonStyle}>
            Disconnect
          </button>
        </div>
      </div>
      {picked ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mt-3">
            <Stat
              label="RECOVERY"
              value={picked.day.recovery != null ? picked.day.recovery + '%' : '—'}
              color={picked.day.recovery != null ? recoveryColor(picked.day.recovery) : FAINT}
              sub={
                picked.day.hrvMs != null && picked.day.restingHr != null
                  ? `HRV ${Math.round(picked.day.hrvMs)}ms · RHR ${picked.day.restingHr}`
                  : 'no score yet'
              }
            />
            <Stat
              label="SLEEP"
              value={picked.day.sleepHours != null ? picked.day.sleepHours.toFixed(1) + 'h' : '—'}
              color={CHALK}
              sub={
                picked.day.sleepPerformance != null
                  ? picked.day.sleepPerformance + '% of need'
                  : 'no score yet'
              }
            />
            <Stat
              label="STRAIN"
              value={picked.day.strain != null ? picked.day.strain.toFixed(1) : '—'}
              color={CHALK}
              sub={picked.day.strain != null ? 'day strain (0–21)' : 'scores when the day closes'}
            />
            <Stat
              label="BURNED"
              value={picked.day.caloriesBurned != null ? fmt(picked.day.caloriesBurned) : '—'}
              color={CHALK}
              sub={picked.day.caloriesBurned != null ? 'cal' : 'scores when the day closes'}
            />
          </div>
          {deficitInfo && (
            <p
              className="tabular-nums"
              style={{
                fontSize: 13,
                color: deficitInfo.deficit > 0 ? GOLD : RED_TEXT,
                marginTop: 10,
                borderTop: `1px solid ${BORDER}`,
                paddingTop: 10,
              }}
            >
              {`≈${fmt(Math.abs(deficitInfo.deficit))} cal ${deficitInfo.deficit > 0 ? 'deficit' : 'surplus'} ${
                deficitInfo.date === today
                  ? 'today'
                  : deficitInfo.date === addDays(today, -1)
                    ? 'yesterday'
                    : dayName(deficitInfo.date) + ' ' + shortDate(deficitInfo.date)
              } (burned ${fmt(deficitInfo.burned)} − ate ${fmt(deficitInfo.eaten)})`}
            </p>
          )}
        </>
      ) : (
        <p style={{ color: MUTED, fontSize: 12, marginTop: 8 }}>
          Connected — nothing synced yet. Wear your band and hit Sync.
        </p>
      )}
    </section>
  )
}
