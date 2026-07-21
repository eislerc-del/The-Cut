import { useState } from 'react'
import { BOARD, BODY, BORDER, CARD, CHALK, DISPLAY, FAINT, GOLD, INPUT_BG, MUTED, RED_TEXT } from '../theme'

interface SignInProps {
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string) => Promise<string | null>
}

const inputStyle = {
  background: INPUT_BG,
  border: `1px solid ${BORDER}`,
  color: CHALK,
  fontSize: 16,
  fontFamily: BODY,
} as const

const labelStyle = {
  display: 'block',
  fontSize: 11,
  letterSpacing: 1.4,
  color: MUTED,
  fontWeight: 600,
  marginBottom: 4,
} as const

export function SignIn({ signIn, signUp }: SignInProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (action: (email: string, password: string) => Promise<string | null>) => {
    if (!email.trim() || !password) {
      setMsg('Email and password are both required.')
      return
    }
    setBusy(true)
    setMsg('')
    const result = await action(email.trim(), password)
    setBusy(false)
    if (result) setMsg(result)
  }

  return (
    <div
      className="screen"
      style={{
        background: `radial-gradient(900px 480px at 50% -10%, rgba(242,239,230,0.06), transparent 60%), ${BOARD}`,
        fontFamily: BODY,
        color: CHALK,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <main className="w-full max-w-sm">
        <div className="text-center mb-5">
          <h1 style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 38, letterSpacing: 2 }}>
            THE CUT
          </h1>
          <p style={{ color: MUTED, fontSize: 12, marginTop: 4 }}>
            Sign in to sync your board across devices.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit(signIn)
          }}
          className="rounded-2xl p-4"
          style={{ background: CARD, border: `1px solid ${BORDER}` }}
        >
          <label htmlFor="email" style={labelStyle}>
            EMAIL
          </label>
          <input
            id="email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className="w-full rounded-xl px-3 py-3 mb-3"
            style={inputStyle}
          />
          <label htmlFor="password" style={labelStyle}>
            PASSWORD
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              className="w-full rounded-xl py-3 pl-3"
              style={{ ...inputStyle, paddingRight: 64 }}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-pressed={showPassword}
              className="absolute inset-y-0 right-0 px-3"
              style={{ color: FAINT, background: 'none', border: 'none', fontSize: 12, fontWeight: 600 }}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {msg ? (
            <p role="alert" style={{ color: RED_TEXT, fontSize: 12, marginTop: 10 }}>
              {msg}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy}
            className="w-full rounded-xl mt-3 py-3"
            style={{
              background: GOLD,
              color: BOARD,
              fontFamily: DISPLAY,
              fontWeight: 700,
              fontSize: 18,
              letterSpacing: 3,
              opacity: busy ? 0.6 : 1,
            }}
          >
            {busy ? 'WORKING…' : 'SIGN IN'}
          </button>
          <button
            type="button"
            onClick={() => void submit(signUp)}
            disabled={busy}
            className="w-full rounded-xl mt-2 py-3"
            style={{
              background: INPUT_BG,
              border: `1px solid ${BORDER}`,
              color: MUTED,
              fontSize: 13,
              fontWeight: 600,
              opacity: busy ? 0.6 : 1,
            }}
          >
            First time? Create the account
          </button>
        </form>
      </main>
    </div>
  )
}
