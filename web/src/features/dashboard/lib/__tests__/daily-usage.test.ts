/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.
For commercial licensing, please contact support@quantumnous.com
*/
import { describe, expect, test } from 'vitest'

import type { QuotaDataItem } from '@/features/dashboard/types'

import { buildDailyUsageSeries } from '../daily-usage'

const DAY = 24 * 60 * 60
const DAYS = 7

// Noon is used for `now` so the series never depends on sub-day rounding.
const NOW = new Date(2026, 5, 10, 12, 0, 0)
const TODAY_START = Math.floor(new Date(2026, 5, 10).getTime() / 1000)

function secondsOf(date: Date): number {
  return Math.floor(date.getTime() / 1000)
}

function localDay(daysAgo: number, hour = 10): Date {
  const date = new Date(2026, 5, 10, hour)
  date.setDate(date.getDate() - daysAgo)
  return date
}

function row(overrides: Partial<QuotaDataItem>): QuotaDataItem {
  return {
    created_at: secondsOf(localDay(0)),
    model_name: 'model-a',
    quota: 0,
    count: 0,
    ...overrides,
  }
}

function build(rows: QuotaDataItem[], days = DAYS) {
  return buildDailyUsageSeries(rows, days, NOW)
}

describe('buildDailyUsageSeries', () => {
  test('returns exactly `days` entries whose last entry is today', () => {
    const series = build([], 112)

    expect(series.values).toHaveLength(112)
    expect(series.counts).toHaveLength(112)
    expect(series.dayStarts).toHaveLength(112)
    expect(series.dayStarts[111]).toBe(TODAY_START)
    expect(series.dayStarts[0]).toBe(TODAY_START - 111 * DAY)
  })

  test('produces a zero series for empty input', () => {
    const series = build([])

    expect(series.values).toEqual(Array.from({ length: DAYS }, () => 0))
    expect(series.counts).toEqual(Array.from({ length: DAYS }, () => 0))
  })

  test('accumulates repeated per-model rows into the same calendar day', () => {
    const when = secondsOf(localDay(2, 9))
    const sameHour = secondsOf(localDay(2, 21))
    const series = build([
      row({ created_at: when, model_name: 'model-a', quota: 300, count: 2 }),
      row({ created_at: when, model_name: 'model-b', quota: 200, count: 3 }),
      row({
        created_at: sameHour,
        model_name: 'model-a',
        quota: 100,
        count: 1,
      }),
    ])

    const index = DAYS - 1 - 2
    expect(series.values[index]).toBe(600)
    expect(series.counts[index]).toBe(6)
  })

  test('refund rows subtract from their day instead of clamping away', () => {
    const series = build([
      row({ created_at: secondsOf(localDay(1)), quota: 500, count: 5 }),
      row({ created_at: secondsOf(localDay(1)), quota: -200, count: 0 }),
    ])

    expect(series.values[DAYS - 2]).toBe(300)
  })

  test('today usage lands in the last entry regardless of hour-of-day', () => {
    const series = build([
      row({ created_at: secondsOf(new Date(2026, 5, 10, 0, 0, 1)), quota: 42 }),
      row({ created_at: secondsOf(new Date(2026, 5, 10, 23, 59)), quota: 8 }),
    ])

    expect(series.values[DAYS - 1]).toBe(50)
  })

  test('rows outside the window or with invalid timestamps are ignored', () => {
    const series = build([
      row({ created_at: secondsOf(localDay(DAYS)), quota: 999, count: 9 }), // one day too old
      row({ created_at: secondsOf(localDay(-1)), quota: 999, count: 9 }), // tomorrow
      row({ created_at: Number.NaN, quota: 999, count: 9 }),
      row({ created_at: 0, quota: 999, count: 9 }),
    ])

    expect(series.values).toEqual(Array.from({ length: DAYS }, () => 0))
    expect(series.counts).toEqual(Array.from({ length: DAYS }, () => 0))
  })

  test('missing days stay zero between populated days', () => {
    const series = build([
      row({ created_at: secondsOf(localDay(6)), quota: 10 }),
      row({ created_at: secondsOf(localDay(0)), quota: 70 }),
    ])

    expect(series.values).toEqual([10, 0, 0, 0, 0, 0, 70])
  })

  test('non-numeric quota and count fields contribute nothing', () => {
    const series = build([
      row({
        created_at: secondsOf(localDay(0)),
        quota: undefined,
        count: undefined,
      }),
      row({ created_at: secondsOf(localDay(0)), quota: 5, count: 1 }),
    ])

    expect(series.values[DAYS - 1]).toBe(5)
    expect(series.counts[DAYS - 1]).toBe(1)
  })

  test('dayStarts advance by whole calendar days even across DST', () => {
    // A fixed seven-entry window is calendar-correct regardless of the host
    // zone: consecutive day starts differ by 23h/24h/25h, never by more.
    const series = build([])
    for (let i = 1; i < series.dayStarts.length; i += 1) {
      const gap = series.dayStarts[i] - series.dayStarts[i - 1]
      expect(gap).toBeGreaterThanOrEqual(23 * 3600)
      expect(gap).toBeLessThanOrEqual(25 * 3600)
    }
  })
})
