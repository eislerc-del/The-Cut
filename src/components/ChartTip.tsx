import type { ChartPoint } from '../lib/stats'
import { BODY, BORDER, CHALK, FAINT, GOLD } from '../theme'

interface ChartTipProps {
  active?: boolean
  payload?: ReadonlyArray<{ payload: ChartPoint }>
}

/** Custom recharts tooltip — recharts injects `active` and `payload` at render time. */
export function ChartTip({ active, payload }: ChartTipProps) {
  if (!active || !payload || payload.length === 0) return null
  const p = payload[0].payload
  return (
    <div
      style={{
        background: '#132419',
        border: `1px solid ${BORDER}`,
        padding: '6px 10px',
        borderRadius: 8,
        fontSize: 12,
        fontFamily: BODY,
      }}
    >
      <div style={{ color: FAINT }}>{p.label}</div>
      <div style={{ color: CHALK, fontWeight: 700 }}>{p.weight} lbs</div>
      <div style={{ color: GOLD }}>7-day avg {p.avg}</div>
    </div>
  )
}
