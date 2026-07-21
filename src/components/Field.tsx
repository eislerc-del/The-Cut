import type { Ref } from 'react'
import { BODY, BORDER, CHALK, GOLD, INPUT_BG, MUTED, RED_TEXT } from '../theme'

interface FieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  inputMode: 'decimal' | 'numeric'
  required?: boolean
  error?: string
  inputRef?: Ref<HTMLInputElement>
}

export function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  required,
  error,
  inputRef,
}: FieldProps) {
  return (
    <div>
      <label
        htmlFor={id}
        style={{
          display: 'block',
          fontSize: 11,
          letterSpacing: 1.2,
          color: MUTED,
          fontWeight: 600,
          marginBottom: 4,
          fontFamily: BODY,
        }}
      >
        {label}
        {required && (
          <>
            <span aria-hidden="true" style={{ color: GOLD }}>
              {' '}
              *
            </span>
            <span className="sr-only"> (required)</span>
          </>
        )}
      </label>
      <input
        id={id}
        name={id}
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? id + '-error' : undefined}
        className="w-full rounded-xl px-3 py-3"
        style={{
          background: INPUT_BG,
          border: `1px solid ${BORDER}`,
          color: CHALK,
          fontSize: 16,
          fontFamily: BODY,
        }}
      />
      {error ? (
        <p id={id + '-error'} role="alert" style={{ color: RED_TEXT, fontSize: 12, marginTop: 6 }}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
