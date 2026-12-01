import { describe, expect, it } from 'vitest'
import { compareNumericValues, formatPercentChange, formatSignedValue } from './compare-utils'

describe('comparison deltas', () => {
  it('calculates absolute and relative change using repository A as the baseline', () => {
    expect(compareNumericValues(10, 12)).toEqual({ difference: 2, percentChange: 20 })
    expect(formatSignedValue(-2)).toBe('−2')
    expect(formatPercentChange(20)).toBe('+20.0%')
  })

  it('does not divide by zero when repository A has no measured value', () => {
    expect(compareNumericValues(0, 0)).toEqual({ difference: 0, percentChange: 0 })
    expect(compareNumericValues(0, 5)).toEqual({ difference: 5, percentChange: null })
    expect(formatPercentChange(null)).toBe('n/a (A is 0)')
  })

  it('treats missing or non-finite metrics as unavailable', () => {
    expect(compareNumericValues(null, 5)).toBeNull()
    expect(compareNumericValues(5, Number.NaN)).toBeNull()
  })
})
