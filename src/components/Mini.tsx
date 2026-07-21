import { BORDER, CARD, CHALK, DISPLAY, FAINT, GOLD, MUTED } from '../theme'

interface MiniProps {
  label: string
  value: string | number
  ok: boolean
  target: string
}

export function Mini({ label, value, ok, target }: MiniProps) {
  return (
    <div className="rounded-xl p-3" style={{ background: CARD, border: `1px solid ${BORDER}` }}>
      <div style={{ fontSize: 11, letterSpacing: 1.2, color: MUTED, fontWeight: 600 }}>{label}</div>
      <div
        className="tabular-nums"
        style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 22, color: ok ? GOLD : CHALK }}
      >
        {ok && <span aria-hidden="true">✓ </span>}
        {value}
        {ok && <span className="sr-only"> — target met</span>}
      </div>
      <div style={{ fontSize: 11, color: FAINT }}>target {target}</div>
    </div>
  )
}
