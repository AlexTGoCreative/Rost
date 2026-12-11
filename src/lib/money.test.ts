import { describe, expect, it } from 'vitest'
import { convert, formatAmount, formatMoney, parseAmount, toInputValue } from './money'

describe('parseAmount', () => {
  it.each([
    ['250', 25000], ['250,5', 25050], ['250.50', 25050], ['1.250', 125000], ['1.250,50', 125050],
    ['1,250.50', 125050], ['1 250', 125000], ['12.345.678', 1234567800], ['0,99', 99], ['.5', 50], ['-20', -2000],
  ])('%s', (input, expected) => expect(parseAmount(input)).toBe(expected))
  it('rejects text', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
  })
})

describe('formatting', () => {
  it('formats in Romanian and English', () => {
    expect(formatAmount(125050, 'ro')).toBe('1.250,50')
    expect(formatAmount(125000, 'ro')).toBe('1.250')
    expect(formatAmount(125050, 'en')).toBe('1,250.50')
    expect(formatMoney(-2000, 'EUR', 'ro')).toBe('−20 €')
    expect(formatMoney(2000, 'RON', 'en', { sign: true })).toBe('+20 lei')
    expect(formatAmount(1234500, 'en', { compact: true })).toBe('12.3K')
    expect(formatAmount(123450000, 'en', { compact: true })).toBe('1.2M')
    expect(formatAmount(99900, 'en', { compact: true })).toBe('999')
  })
  it('round-trips the input value', () => {
    expect(toInputValue(125050, 'ro')).toBe('1250,50')
    expect(parseAmount(toInputValue(125050, 'ro'))).toBe(125050)
    expect(toInputValue(0, 'ro')).toBe('')
  })
})

describe('convert', () => {
  const rates = { RON: 1, EUR: 5, USD: 4.5 }
  it('converts through the base currency', () => {
    expect(convert(10000, 'EUR', 'RON', rates)).toBe(50000)
    expect(convert(50000, 'RON', 'EUR', rates)).toBe(10000)
    expect(convert(10000, 'EUR', 'USD', rates)).toBe(11111)
    expect(convert(123, 'RON', 'RON', rates)).toBe(123)
    expect(convert(123, 'XXX', 'RON', rates)).toBe(123)
  })
})
