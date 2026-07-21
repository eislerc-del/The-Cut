import type { ReactNode } from 'react'
import { BOARD, BODY, MUTED } from '../theme'

/** Full-height chalkboard backdrop with centered content (loading, sign-in). */
export function BoardScreen({ children }: { children: ReactNode }) {
  return (
    <div
      className="screen"
      style={{
        background: BOARD,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: MUTED,
        fontFamily: BODY,
        fontSize: 13,
      }}
    >
      <span role="status">{children}</span>
    </div>
  )
}
