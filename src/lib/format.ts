/** Today's date as YYYY-MM-DD in the local timezone. */
export const todayStr = (): string => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** Parse a YYYY-MM-DD string as local midnight. */
export const toDate = (s: string): Date => new Date(s + 'T00:00:00')

/** Shift a YYYY-MM-DD string by n days (negative = past). */
export const addDays = (s: string, n: number): string => {
  const d = toDate(s)
  d.setDate(d.getDate() + n)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

export const shortDate = (s: string): string =>
  toDate(s).toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' })

export const dayName = (s: string): string =>
  toDate(s).toLocaleDateString('en-US', { weekday: 'short' })

/** Parse user input into a positive number, tolerating commas. Returns null for anything else. */
export const num = (v: string): number | null => {
  const n = parseFloat(v.replace(/,/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}
