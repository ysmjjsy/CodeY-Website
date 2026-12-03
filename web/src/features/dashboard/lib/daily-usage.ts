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
import { toStartOfDay } from '@/lib/time'

import type { QuotaDataItem } from '../types'

export interface DailyUsageSeries {
  /** Quota summed per local calendar day, oldest → newest. */
  values: number[]
  /** Request count summed per day, same alignment as values. */
  counts: number[]
  /**
   * Start-of-day Unix timestamps (seconds) per series entry, oldest →
   * newest. The last entry is always today — the usage-heat contract.
   */
  dayStarts: number[]
}

function startOfLocalDay(date: Date): Date {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

/**
 * Fold per-model quota rows into exactly `days` calendar-day buckets.
 *
 * Contract (mirrors the usage-heat series contract):
 *  - the LAST entry is today; days missing from the data are 0, not absent;
 *  - bucketing follows the local calendar. Rows are keyed by their
 *    start-of-local-day timestamp so DST transitions keep whole-day buckets;
 *  - rows outside the window or with a non-finite timestamp are ignored;
 *  - rows are per-day×model aggregates (quota/count may repeat a day), so
 *    values accumulate, never overwrite;
 *  - quota is additive in both directions: refund rows (negative quota)
 *    subtract from their day.
 */
export function buildDailyUsageSeries(
  rows: QuotaDataItem[],
  days: number,
  now: Date = new Date()
): DailyUsageSeries {
  const today = startOfLocalDay(now)
  const first = new Date(today)
  first.setDate(first.getDate() - (days - 1))

  const dayStarts: number[] = []
  const indexByDayStart = new Map<number, number>()
  for (let i = 0; i < days; i += 1) {
    const day = new Date(first)
    day.setDate(day.getDate() + i)
    const startSec = Math.floor(day.getTime() / 1000)
    dayStarts.push(startSec)
    indexByDayStart.set(startSec, i)
  }

  const values = Array.from({ length: days }, () => 0)
  const counts = Array.from({ length: days }, () => 0)

  for (const row of rows) {
    const timestamp = Number(row.created_at)
    if (!Number.isFinite(timestamp)) continue
    const index = indexByDayStart.get(toStartOfDay(timestamp))
    if (index === undefined) continue
    values[index] += Number(row.quota) || 0
    counts[index] += Number(row.count) || 0
  }

  return { values, counts, dayStarts }
}
