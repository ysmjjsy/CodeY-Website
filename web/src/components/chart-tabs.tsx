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
/*
 * chart-tabs — one series, three views: bars / trend / transposed table.
 *
 * Production port of the reference implementation
 * (design/ui-component/chart-tabs.html). Contracts kept verbatim:
 *  - switching views is DATA MORPHING, not panel fades: bars rescale one
 *    after another (30ms stagger spring), the trend line draws itself with
 *    pathLength as if ratifying settled data, table rows float up;
 *  - the trend is a SAME-SCALE moving average (3-day trailing window),
 *    never a cumulative — a cumulative in the same scale would spear the
 *    bars through the card;
 *  - bars are vermilion (chart primary series), the trend line is
 *    structural ink; in trend/table views bars recede to a quiet backing;
 *  - the internal segment keeps a sliding thumb and is the ONLY site-wide
 *    exception to gooey-nav — its choreography couples to the data morph
 *    (design-direction §7);
 *  - the transposed table is where exact numbers live: fixed header outside
 *    the masked scroll region, rows newest→oldest, right-aligned values,
 *    meta third column, full ARIA table roles, inert in other views;
 *  - the x-axis hides but keeps its space in the table view — the card's
 *    geometry never reshapes across views;
 *  - bars converge inside their column (width 100%, max-width 26px); ticks
 *    thin out beyond 10 entries (one in five survives);
 *  - arrow keys move across tabs; reduced motion swaps values instantly.
 */
import { animate } from 'motion'
import { useReducedMotion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

// spring.toggle from the design motion system (visualDuration 0.25 /
// bounce 0.15) — the same preset the reference uses for the bar morph.
const SPRING_TOGGLE = {
  type: 'spring',
  visualDuration: 0.25,
  bounce: 0.15,
} as const
const SVG_NS = 'http://www.w3.org/2000/svg'

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })

export type ChartTabView = 'bar' | 'trend' | 'table'

interface ChartTabsProps {
  /** Column labels oldest → newest (x-axis + table row headers). */
  labels: string[]
  /** Daily values oldest → newest, same length as labels. */
  values: number[]
  /** Optional third table column content per row (same order as labels). */
  meta?: string[]
  /** Table headers: [date, value, meta]. */
  headers: [string, string, string]
  /** Value formatter for the table cells. */
  formatValue: (value: number) => string
  /** Card title. */
  title: string
  /** Tab labels. */
  viewLabels: { bar: string; trend: string; table: string }
  /** tabpanel base aria-label; the active view name is appended. */
  panelLabel: string
  /** Segment aria-label. */
  segmentLabel: string
  defaultView?: ChartTabView
  className?: string
}

/** 3-day trailing moving average in the same scale as the input. */
function movingAverage(values: number[]): number[] {
  return values.map((_, i) => {
    const window = values.slice(Math.max(0, i - 2), i + 1)
    return window.reduce((a, b) => a + b, 0) / window.length
  })
}

export function ChartTabs(props: ChartTabsProps) {
  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(false)
  reducedRef.current = reducedMotion === true

  const [view, setView] = useState<ChartTabView>(props.defaultView ?? 'bar')
  const viewRef = useRef(view)
  viewRef.current = view
  const genRef = useRef(0)
  // Instance-unique zone id: two ChartTabs on one page must not share
  // aria-controls targets.
  const zoneId = useId()

  const zoneRef = useRef<HTMLDivElement>(null)
  const lineLayerRef = useRef<SVGSVGElement>(null)
  const trendRef = useRef<SVGPolylineElement>(null)
  const barRefs = useRef<Array<HTMLElement | null>>([])
  const rowRefs = useRef<Array<HTMLDivElement | null>>([])
  const segRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLSpanElement>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  const trendValues = useMemo(() => movingAverage(props.values), [props.values])
  const max = useMemo(
    () => Math.max(1e-9, ...props.values, ...trendValues),
    [props.values, trendValues]
  )
  // Thin the ticks beyond ten columns: one in five survives (reference).
  const sparse =
    props.labels.length > 10 ? Math.ceil(props.labels.length / 8) : 1

  /* ── Trend line geometry ───────────────────────────────── */
  const layoutTrend = () => {
    const zone = zoneRef.current
    const layer = lineLayerRef.current
    const line = trendRef.current
    if (!zone || !layer || !line) return []
    const zr = zone.getBoundingClientRect()
    layer.setAttribute('viewBox', `0 0 ${zr.width} ${zr.height}`)
    const pts = props.values.map((_, i) => {
      const bar = barRefs.current[i]
      const r = bar?.getBoundingClientRect()
      const x = r ? r.left + r.width / 2 - zr.left : 0
      const y = zr.height - (trendValues[i] / max) * zr.height
      return [x, Math.max(5, y)] as [number, number]
    })
    line.setAttribute('points', pts.map((p) => p.join(',')).join(' '))
    return pts
  }

  const clearDots = () => {
    lineLayerRef.current
      ?.querySelectorAll('circle')
      .forEach((dot) => dot.remove())
  }

  const showTrend = () => {
    const pts = layoutTrend()
    const line = trendRef.current
    const layer = lineLayerRef.current
    if (!line || !layer) return
    clearDots()
    if (reducedRef.current) {
      line.style.opacity = '1'
      line.setAttribute('stroke-dashoffset', '0')
      pts.forEach((pt) => {
        const dot = document.createElementNS(SVG_NS, 'circle')
        dot.setAttribute('cx', String(pt[0]))
        dot.setAttribute('cy', String(pt[1]))
        dot.setAttribute('r', '2.5')
        layer.append(dot)
      })
      return
    }
    // The bars are still re-sorting — the line starts a beat later, like
    // ratifying data that has already settled.
    line.style.opacity = '1'
    void animate(1, 0, {
      duration: 0.45,
      delay: 0.16,
      ease: [0.32, 0.72, 0, 1],
      onUpdate: (v) => line.setAttribute('stroke-dashoffset', String(v)),
    })
    pts.forEach((pt, i) => {
      const dot = document.createElementNS(SVG_NS, 'circle')
      dot.setAttribute('cx', String(pt[0]))
      dot.setAttribute('cy', String(pt[1]))
      dot.setAttribute('r', '2.5')
      dot.style.opacity = '0'
      layer.append(dot)
      void animate(
        dot,
        { opacity: [0, 1] },
        {
          duration: 0.15,
          delay: 0.16 + (i / Math.max(1, pts.length - 1)) * 0.4,
        }
      )
    })
  }

  const hideTrend = () => {
    const line = trendRef.current
    const layer = lineLayerRef.current
    if (!line || !layer) return
    const myGen = genRef.current
    if (reducedRef.current) {
      line.style.opacity = '0'
      line.setAttribute('stroke-dashoffset', '1')
      clearDots()
      return
    }
    void animate(line, { opacity: 0 }, { duration: 0.13, ease: 'easeIn' }).then(
      () => {
        // A switch back to trend during the fade must not reset the dash
        if (myGen === genRef.current && viewRef.current !== 'trend') {
          line.setAttribute('stroke-dashoffset', '1')
        }
      }
    )
    layer.querySelectorAll('circle').forEach((dot) => {
      void animate(dot, { opacity: 0 }, { duration: 0.1 }).then(() =>
        dot.remove()
      )
    })
  }

  /* ── View morphing ─────────────────────────────────────── */
  const applyView = (next: ChartTabView, instant = false) => {
    genRef.current += 1
    const myGen = genRef.current
    if (next !== 'trend') hideTrend()

    const isTable = next === 'table'
    const series = next === 'trend' ? trendValues : props.values

    barRefs.current.forEach((bar, i) => {
      if (!bar) return
      const target = isTable ? 0.035 : Math.max(0.035, series[i] / max)
      if (reducedRef.current || instant) {
        bar.style.transform = `scaleY(${target})`
        return
      }
      // Bars re-sort one after another, like a hand smoothing across them
      void animate(bar, { scaleY: target }, {
        ...SPRING_TOGGLE,
        delay: i * 0.03,
      } as never)
    })

    // Table rows float up one after another on entry / fade on exit
    if (!reducedRef.current && !instant) {
      rowRefs.current.forEach((row, i) => {
        if (!row) return
        if (isTable) {
          void animate(
            row,
            { opacity: [0, 1], y: [5, 0] },
            {
              duration: 0.22,
              ease: [0.16, 1, 0.3, 1],
              delay: 0.08 + i * 0.018,
            }
          )
        } else {
          void animate(
            row,
            { opacity: 0, y: 5 },
            { duration: 0.13, ease: 'easeIn' }
          )
        }
      })
    }

    if (next === 'trend') {
      if (reducedRef.current || instant) {
        showTrend()
      } else {
        // Wait for the bars to mostly land before measuring positions
        void wait(230).then(() => {
          if (myGen === genRef.current && viewRef.current === 'trend') {
            showTrend()
          }
        })
      }
    }
  }

  const selectView = (next: ChartTabView) => {
    if (next === viewRef.current) return
    setView(next)
    applyView(next)
  }

  // Mount: grow the bars in with the stagger.
  useEffect(() => {
    applyView(viewRef.current, reducedRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // New data (range/filter change): re-morph the current view in place.
  const seriesKey = `${props.values.join(',')}|${max}`
  const firstSeriesKey = useRef(seriesKey)
  useEffect(() => {
    if (firstSeriesKey.current === seriesKey) return
    firstSeriesKey.current = seriesKey
    applyView(viewRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seriesKey])

  // Segment thumb follows the selected tab; ResizeObserver keeps it aligned.
  useEffect(() => {
    const seg = segRef.current
    const thumb = thumbRef.current
    if (!seg || !thumb) return
    const place = () => {
      const idx = ['bar', 'trend', 'table'].indexOf(viewRef.current)
      const on = tabRefs.current[idx]
      if (!on || !on.offsetWidth) return
      thumb.style.width = `${on.offsetWidth}px`
      thumb.style.transform = `translateX(${on.offsetLeft - 2}px)`
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(seg)
    tabRefs.current.forEach((tab) => {
      if (tab) ro.observe(tab)
    })
    return () => ro.disconnect()
  }, [view])

  // Trend geometry follows zone resizes while visible.
  useEffect(() => {
    const zone = zoneRef.current
    if (!zone) return
    const ro = new ResizeObserver(() => {
      if (viewRef.current === 'trend') layoutTrend()
    })
    ro.observe(zone)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const views: ChartTabView[] = ['bar', 'trend', 'table']
  const activeViewLabel = props.viewLabels[view]

  return (
    <div className={cn('cg-ct-card', props.className)} data-view={view}>
      <div className='cg-ct-head'>
        <span className='cg-ct-title'>{props.title}</span>
        <div
          ref={segRef}
          className='cg-ct-seg'
          role='tablist'
          aria-label={props.segmentLabel}
        >
          <span ref={thumbRef} className='cg-ct-seg-thumb' aria-hidden='true' />
          {views.map((v, i) => (
            <button
              key={v}
              ref={(el) => {
                tabRefs.current[i] = el
              }}
              type='button'
              role='tab'
              className='cg-ct-seg-item'
              aria-selected={view === v}
              aria-controls={zoneId}
              tabIndex={view === v ? 0 : -1}
              onClick={() => selectView(v)}
              onKeyDown={(e) => {
                let j = -1
                if (e.key === 'ArrowRight') j = (i + 1) % views.length
                else if (e.key === 'ArrowLeft') {
                  j = (i - 1 + views.length) % views.length
                }
                if (j >= 0) {
                  e.preventDefault()
                  tabRefs.current[j]?.focus()
                  selectView(views[j])
                }
              }}
            >
              {props.viewLabels[v]}
            </button>
          ))}
        </div>
      </div>
      {/* Three tabs share one tabpanel; its accessible name follows the view */}
      <div
        ref={zoneRef}
        className='cg-ct-zone'
        id={zoneId}
        role='tabpanel'
        aria-label={`${props.panelLabel} · ${activeViewLabel}`}
      >
        <div className='cg-ct-plot'>
          {props.labels.map((label, i) => (
            <div key={label} className='cg-ct-col'>
              <i
                ref={(el) => {
                  barRefs.current[i] = el
                }}
                className='cg-ct-bar'
              />
            </div>
          ))}
        </div>
        <svg ref={lineLayerRef} className='cg-ct-line-layer' aria-hidden='true'>
          <polyline
            ref={trendRef}
            pathLength='1'
            strokeDasharray='1'
            strokeDashoffset='1'
            opacity='0'
            points=''
          />
        </svg>
        <div
          className='cg-ct-table'
          role='table'
          aria-label={props.title}
          inert={view !== 'table'}
        >
          <div className='cg-ct-thead' role='rowgroup'>
            <div className='cg-ct-head-row' role='row'>
              <span className='cg-ct-h-d' role='columnheader'>
                {props.headers[0]}
              </span>
              <span className='cg-ct-h-v' role='columnheader'>
                {props.headers[1]}
              </span>
              <span className='cg-ct-sp' aria-hidden='true' />
              <span className='cg-ct-h-m' role='columnheader'>
                {props.headers[2]}
              </span>
            </div>
          </div>
          <div className='cg-ct-scroll' role='rowgroup'>
            {props.labels
              .map((label, i) => ({ label, i }))
              .reverse()
              .map(({ label, i }, rowIndex) => (
                <div
                  key={`row-${label}`}
                  ref={(el) => {
                    rowRefs.current[rowIndex] = el
                  }}
                  className='cg-ct-row'
                  role='row'
                >
                  <b role='rowheader'>{label}</b>
                  <span className='cg-ct-v' role='cell'>
                    {props.formatValue(props.values[i] ?? 0)}
                  </span>
                  <span className='cg-ct-sp' aria-hidden='true' />
                  <span className='cg-ct-m' role='cell'>
                    {props.meta?.[i] ?? ''}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </div>
      <div className='cg-ct-x-axis' aria-hidden='true'>
        {props.labels.map((label, i) => (
          <span key={`tick-${label}`}>
            {i % sparse === 0 || i === props.labels.length - 1 ? label : ''}
          </span>
        ))}
      </div>
    </div>
  )
}
