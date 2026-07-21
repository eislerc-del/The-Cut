import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ChartPoint } from '../lib/stats'
import { BORDER, FAINT, GOLD, MUTED } from '../theme'
import { ChartTip } from './ChartTip'

interface TrendChartProps {
  data: ChartPoint[]
  goal: number
}

/** Lazy-loaded so recharts stays out of the initial bundle. Requires data.length >= 2. */
export default function TrendChart({ data, goal }: TrendChartProps) {
  const latest = data[data.length - 1]
  return (
    <>
      <div
        role="img"
        className="h-[210px] lg:h-[300px]"
        aria-label={`Weight trend chart. Latest 7-day average ${latest.avg} pounds, goal ${goal} pounds.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 5, right: 5, bottom: 0, left: -16 }}>
            <CartesianGrid stroke="#2C4536" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: FAINT }}
              tickLine={false}
              axisLine={{ stroke: BORDER }}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[
                (dMin: number) => Math.floor(dMin - 1.5),
                (dMax: number) => Math.ceil(dMax + 1.5),
              ]}
              tick={{ fontSize: 11, fill: FAINT }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip content={<ChartTip />} />
            <ReferenceLine
              y={goal}
              stroke={FAINT}
              strokeDasharray="4 4"
              ifOverflow="hidden"
              label={{ value: 'goal', fontSize: 10, fill: FAINT, position: 'insideBottomRight' }}
            />
            <Line
              type="monotone"
              dataKey="weight"
              stroke="#7E9587"
              strokeWidth={1.5}
              dot={{ r: 2, fill: '#7E9587', strokeWidth: 0 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="avg"
              stroke={GOLD}
              strokeWidth={2.5}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="flex gap-4 mt-1" style={{ fontSize: 11, color: MUTED }}>
        <span>
          <span style={{ color: GOLD }} aria-hidden="true">
            —
          </span>{' '}
          7-day avg (trust this)
        </span>
        <span>
          <span style={{ color: '#7E9587' }} aria-hidden="true">
            •
          </span>{' '}
          daily (noise)
        </span>
      </div>
    </>
  )
}
