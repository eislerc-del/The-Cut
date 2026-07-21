import { describe, expect, it } from 'vitest'
import { addDays } from './format'

describe('addDays', () => {
  it('shifts forward and backward across month boundaries', () => {
    expect(addDays('2026-07-21', -1)).toBe('2026-07-20')
    expect(addDays('2026-08-01', -1)).toBe('2026-07-31')
    expect(addDays('2026-07-31', 1)).toBe('2026-08-01')
  })
})
import { dayName, num, shortDate, toDate, todayStr } from './format'

describe('num', () => {
  it('parses plain and comma-formatted numbers', () => {
    expect(num('203.4')).toBe(203.4)
    expect(num('1,550')).toBe(1550)
  })

  it('rejects junk, empty, zero, and negatives', () => {
    expect(num('abc')).toBeNull()
    expect(num('')).toBeNull()
    expect(num('0')).toBeNull()
    expect(num('-5')).toBeNull()
  })
})

describe('date helpers', () => {
  it('todayStr returns YYYY-MM-DD', () => {
    expect(todayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('toDate parses as local midnight', () => {
    const d = toDate('2026-07-20')
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(6)
    expect(d.getDate()).toBe(20)
    expect(d.getHours()).toBe(0)
  })

  it('formats short date and day name', () => {
    expect(shortDate('2026-07-20')).toBe('7/20')
    expect(dayName('2026-07-20')).toBe('Mon')
  })
})
