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
import { useReducedMotion } from 'motion/react'
/*
 * usage-heat — the rhythm view of console usage.
 *
 * Production port of the reference implementation
 * (design/ui-component/usage-heat.html). Contracts kept verbatim:
 *  - week columns × day rows, Monday first, 16-week window by default;
 *    lead/trail invisible spacers align the grid to whole week columns;
 *  - colour levels are cyan (--chart-2) alpha steps laid out by RANK quartile —
 *    usage clusters in the upper range, any linear scale would peg half
 *    the days; lv0 is reserved for near-zero days (ratio ≤ 0.005).
 *    Density is quantity, so it paints in the chart quantity hue: red means
 *    warning elsewhere and must not scream from a neutral rhythm view;
 *  - cells carry no numbers: this is a rhythm view, precision belongs to
 *    chart-tabs' table view (data-honesty ruling);
 *  - three dimensions: daily / weekly (whole column one colour, project
 *    rhythm) / cumulative (burn acceleration); switching repaints in place;
 *  - reveal staggers by week column once on mount (14ms per column, 900ms
 *    fallback so hidden tabs never leave the grid invisible), press
 *    feedback must not inherit leftover delays;
 *  - hover/focus tooltips are inverse capsules; the top two rows flip them
 *    downward; coarse pointers hide tooltips — selection + the detail line
 *    is the touch reading path;
 *  - cells are buttons with aria-labels; clicking toggles .sel and reads
 *    the value in the aria-live detail line.
 *  - the host must NEVER put overflow-x on the grid container (overflow-y
 *    becomes auto too and clips the tooltips); cells shrink naturally.
 */
import { useEffect, useMemo, useRef, useState } from 'react'

import { GooeyNav } from '@/components/gooey-nav'
import { cn } from '@/lib/utils'

function startOfDay(date: Date): Date {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

export type UsageHeatDim = 'day' | 'week' | 'total'

export interface UsageHeatTips {
  /** (date label, formatted value) → tooltip for one day */
  day: (dateLabel: string, value: string) => string
  /** (monday label, formatted week total) → tooltip for the week's cells */
  week: (mondayLabel: string, value: string) => string
  /** (date label, formatted cumulative) → tooltip for cumulative view */
  total: (dateLabel: string, value: string) => string
}

interface UsageHeatProps {
  /**
   * Daily values oldest → newest, exactly `weeks * 7` entries, aligned so
   * the LAST entry is today. Missing leading days should be 0, not absent.
   */
  series: number[]
  weeks?: number
  /** Format one value for tooltips and the detail line (host owns units). */
  formatValue: (value: number) => string
  /** Tip templates — pass t()-backed callbacks; defaults are English. */
  tips?: UsageHeatTips
  dimLabels?: { day: string; week: string; total: string }
  /** Detail-line resting copy ("select a cell to read a day"). */
  idleDetail: string
  /** Less/more legend labels. */
  legendLess: string
  legendMore: string
  /** Grid aria-label. */
  ariaLabel: string
  /** Dimension switcher aria-label. */
  dimAriaLabel: string
  /** Render the head row with the dimension gooey-nav (default true). */
  showDimensions?: boolean
  className?: string
}

const DEFAULT_TIPS: UsageHeatTips = {
  day: (date, value) => `${date} · ${value}`,
  week: (monday, value) => `Week of ${monday} · ${value}`,
  total: (date, value) => `Up to ${date}, total ${value}`,
}

export function UsageHeat(props: UsageHeatProps) {
  const weeks = props.weeks ?? 16
  const total = weeks * 7
  const tips = props.tips ?? DEFAULT_TIPS
  const showDimensions = props.showDimensions ?? true

  const reducedMotion = useReducedMotion()
  const gridRef = useRef<HTMLDivElement>(null)
  const [revealed, setRevealed] = useState(false)
  const [dim, setDim] = useState<UsageHeatDim>('day')
  const [selected, setSelected] = useState<number | null>(null)
  const [detail, setDetail] = useState<string | null>(null)

  // Dates: index 0 is (total-1) days before today, last index is today.
  const today = useMemo(() => startOfDay(new Date()), [])
  const dates = useMemo(() => {
    const first = new Date(today)
    first.setDate(first.getDate() - (total - 1))
    return Array.from({ length: total }, (_, i) => {
      const d = new Date(first)
      d.setDate(d.getDate() + i)
      return d
    })
  }, [today, total])

  const dateLabel = (d: Date): string => {
    const md = `${d.getMonth() + 1}/${d.getDate()}`
    return d.getFullYear() === today.getFullYear()
      ? md
      : `${d.getFullYear()}/${md}`
  }

  // Leading/trailing invisible spacers align the grid to Monday-first weeks.
  const lead = useMemo(() => {
    if (dates.length === 0) return 0
    return (dates[0].getDay() + 6) % 7
  }, [dates])
  const trail = useMemo(() => {
    if (dates.length === 0) return 0
    return 6 - ((today.getDay() + 6) % 7)
  }, [dates, today])

  // Normalize the series to exactly `total` entries (host contract).
  const values = useMemo(() => {
    const out = Array.from({ length: total }, () => 0)
    const src = props.series
    const offset = src.length - total
    for (let i = 0; i < total; i += 1) {
      const v = src[i + offset]
      out[i] = typeof v === 'number' && Number.isFinite(v) ? v : 0
    }
    return out
  }, [props.series, total])

  // Derived series per dimension: raw / week totals / cumulative.
  const dimSeries = useMemo(() => {
    const weekTotals = Array.from({ length: weeks }, (_, w) => {
      let sum = 0
      for (let d = 0; d < 7; d += 1) sum += values[w * 7 + d] || 0
      return sum
    })
    const weekly = values.map((_, i) => weekTotals[Math.floor(i / 7)] ?? 0)
    const cumulative: number[] = []
    values.reduce((acc, v, i) => {
      cumulative[i] = acc + v
      return acc + v
    }, 0)
    return { day: values, week: weekly, total: cumulative } as const
  }, [values, weeks])

  // Rank-quartile levels painted over the active dimension's series.
  // Cheap enough (≤ 7·weeks cells) to compute inline — no memo needed.
  const activeSeries = dimSeries[dim]
  const sortedSeries = [...activeSeries].sort((a, b) => a - b)
  const peak = sortedSeries.at(-1) || 1
  const cells = activeSeries.map((v, i) => {
    const ratio = v / peak
    const rank = sortedSeries.indexOf(v)
    const lv =
      ratio <= 0.005
        ? 0
        : Math.min(4, 1 + Math.floor((rank / activeSeries.length) * 4))
    const d = dates[i]
    let tip: string
    if (dim === 'week') {
      const monday = new Date(d)
      monday.setDate(d.getDate() - ((d.getDay() + 6) % 7))
      tip = tips.week(dateLabel(monday), props.formatValue(v))
    } else if (dim === 'total') {
      tip = tips.total(dateLabel(d), props.formatValue(v))
    } else {
      tip = tips.day(dateLabel(d), props.formatValue(v))
    }
    return { index: i, lv, tip, date: d }
  })

  // One-time staggered reveal by week column; 900ms fallback guarantees the
  // grid never stays invisible in a hidden tab (rAF starvation).
  useEffect(() => {
    if (reducedMotion) {
      setRevealed(true)
      return
    }
    let raf1 = 0
    let raf2 = 0
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setRevealed(true))
    })
    const fallback = window.setTimeout(() => setRevealed(true), 900)
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      window.clearTimeout(fallback)
    }
  }, [reducedMotion])

  // After the stagger finishes, clear per-cell transition delays — press
  // feedback must not wait on leftover column delays.
  useEffect(() => {
    if (!revealed || reducedMotion) return
    const grid = gridRef.current
    if (!grid) return
    const timer = window.setTimeout(
      () => {
        grid.querySelectorAll<HTMLElement>('.cg-uh-cell').forEach((cell) => {
          cell.style.transitionDelay = ''
        })
      },
      (weeks - 1) * 14 + 600
    )
    return () => window.clearTimeout(timer)
  }, [revealed, reducedMotion, weeks])

  const handleSelect = (index: number) => {
    if (selected === index) {
      setSelected(null)
      setDetail(null)
      return
    }
    setSelected(index)
    setDetail(cells[index]?.tip ?? null)
  }

  const dimItems = [
    { key: 'day', label: props.dimLabels?.day ?? 'Daily' },
    { key: 'week', label: props.dimLabels?.week ?? 'Weekly' },
    { key: 'total', label: props.dimLabels?.total ?? 'Total' },
  ]

  return (
    <div className={cn('cg-uh-card', props.className)}>
      <div className='cg-uh-head'>
        <span className='cg-uh-title'>{props.ariaLabel}</span>
        <span className='flex-1' />
        {showDimensions && (
          <GooeyNav
            items={dimItems}
            activeKey={dim}
            onChange={(key) => {
              setDim(key as UsageHeatDim)
              setSelected(null)
              setDetail(null)
            }}
            mode='filter'
            size='s'
            ariaLabel={props.dimAriaLabel}
          />
        )}
      </div>
      <div
        ref={gridRef}
        className={cn('cg-usage-heat', revealed && 'revealed')}
        role='grid'
        aria-label={props.ariaLabel}
      >
        {Array.from({ length: lead }, (_, i) => (
          <i
            key={`lead-${i}`}
            className='cg-uh-cell cg-uh-spacer'
            aria-hidden='true'
          />
        ))}
        {cells.map((cell) => (
          <button
            key={cell.index}
            type='button'
            className={cn(
              'cg-uh-cell',
              cell.lv > 0 && `lv${cell.lv}`,
              cell.index % 7 < 2 && 'tip-flip',
              selected === cell.index && 'sel'
            )}
            style={
              reducedMotion
                ? undefined
                : { transitionDelay: `${Math.floor(cell.index / 7) * 14}ms` }
            }
            data-tip={cell.tip}
            aria-label={cell.tip}
            aria-pressed={selected === cell.index}
            onClick={() => handleSelect(cell.index)}
          />
        ))}
        {Array.from({ length: trail }, (_, i) => (
          <i
            key={`trail-${i}`}
            className='cg-uh-cell cg-uh-spacer'
            aria-hidden='true'
          />
        ))}
      </div>
      <div className='cg-uh-foot'>
        <span className='cg-uh-detail' aria-live='polite'>
          {detail ?? props.idleDetail}
        </span>
        <span className='cg-uh-legend'>
          <span>{props.legendLess}</span>
          <i />
          <i className='lv1' />
          <i className='lv2' />
          <i className='lv3' />
          <i className='lv4' />
          <span>{props.legendMore}</span>
        </span>
      </div>
    </div>
  )
}
