import { animate } from 'motion'
import { useReducedMotion } from 'motion/react'
/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.
For commercial licensing, please contact support@quantumnous.com
*/
/*
 * swim-pagination — page numbers with a swimming ink indicator.
 *
 * Production port of the reference implementation
 * (design/ui-component/swim-pagination.html via design/prototypes/shared/proto.js).
 * Contracts kept verbatim:
 *  - the indicator swims with spring.toggle plus a y-dip and squash; page
 *    numbers passed on the way ripple ±3px with a stagger;
 *  - translateX and aria-current stay in sync — the indicator is purely
 *    visual, selection state is authoritative in aria;
 *  - more than 7 pages elide the middle (…); the arrow buttons carry names
 *    and disabled states;
 *  - coarse pointers: 40px numbers with a ::before hit expansion (which
 *    requires position:relative on the host — reference trap);
 *  - reduced motion: the indicator switches position directly, no arc, no
 *    squash.
 */
import { useCallback, useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

const SPRING_TOGGLE = {
  type: 'spring',
  visualDuration: 0.5,
  bounce: 0.35,
} as const

type PageItem = number | 'gap-start' | 'gap-end'

/** Classic windowing: all pages up to 7; otherwise first/last plus a
    one-page neighbourhood of the current page, eliding the middle. */
function windowPages(current: number, count: number): PageItem[] {
  if (count <= 7) {
    return Array.from({ length: count }, (_, i) => i + 1)
  }
  const pages = new Set<number>([1, count, current - 1, current, current + 1])
  if (current <= 3) {
    for (let p = 1; p <= 4; p += 1) pages.add(p)
  }
  if (current >= count - 2) {
    for (let p = count - 3; p <= count; p += 1) pages.add(p)
  }
  const sorted = [...pages]
    .filter((p) => p >= 1 && p <= count)
    .sort((a, b) => a - b)
  const items: PageItem[] = []
  let prev = 0
  for (const page of sorted) {
    if (prev !== 0 && page - prev > 1) {
      items.push(page > current ? 'gap-end' : 'gap-start')
    }
    items.push(page)
    prev = page
  }
  return items
}

interface SwimPaginationProps {
  /** 1-based current page */
  page: number
  pageCount: number
  onPageChange: (page: number) => void
  ariaLabel: string
  prevLabel: string
  nextLabel: string
  /** accessible name builder for a page number, e.g. "Go to page {{page}}" */
  pageLabel: (page: number) => string
  className?: string
}

export function SwimPagination(props: SwimPaginationProps) {
  const pagesRef = useRef<HTMLDivElement>(null)
  const indRef = useRef<HTMLSpanElement>(null)
  const numsRef = useRef<Map<number, HTMLButtonElement>>(new Map())

  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(false)
  reducedRef.current = reducedMotion === true

  const items = windowPages(props.page, props.pageCount)
  const visibleNums = items.filter(
    (item): item is number => typeof item === 'number'
  )

  const placeIndicator = useCallback(
    (target: number, from: number | null, instant: boolean) => {
      const ind = indRef.current
      const toEl = numsRef.current.get(target)
      if (!ind || !toEl) return
      const targetX = toEl.offsetLeft
      const jump = () => {
        ind.style.transform = `translateX(${targetX}px)`
      }
      if (
        instant ||
        from === null ||
        reducedRef.current ||
        !numsRef.current.get(from)
      ) {
        jump()
        return
      }
      const fromEl = numsRef.current.get(from)
      const startX = fromEl ? fromEl.offsetLeft : targetX
      animate(ind, { x: [startX, targetX] }, { ...SPRING_TOGGLE })
      animate(
        ind,
        { y: [0, 5, 0] },
        { duration: 0.42, ease: 'easeInOut', times: [0, 0.5, 1] }
      )
      animate(
        ind,
        { scaleX: [1, 1.3, 1], scaleY: [1, 0.82, 1] },
        { duration: 0.42, ease: 'easeInOut', times: [0, 0.45, 1] }
      )
      const dir = target > from ? 1 : -1
      const lo = Math.min(from, target)
      const hi = Math.max(from, target)
      const passed = visibleNums.filter((n) => n > lo && n < hi)
      passed.forEach((n, k) => {
        const el = numsRef.current.get(n)
        if (!el) return
        animate(
          el,
          { x: [0, dir * 3, 0] },
          {
            duration: 0.4,
            ease: [0.32, 0.72, 0, 1],
            times: [0, 0.45, 1],
            delay: 0.05 + k * 0.05,
          }
        )
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- visibleNums derives deterministically from page/pageCount
    []
  )

  const prevPageRef = useRef(props.page)
  const mountedRef = useRef(false)
  const placeRef = useRef(placeIndicator)
  placeRef.current = placeIndicator

  /* Swim the indicator when the page changes; first placement is instant
     (fonts may shift widths, so re-place once they settle too). */
  useEffect(() => {
    const from = prevPageRef.current
    prevPageRef.current = props.page
    const instant = !mountedRef.current
    mountedRef.current = true
    placeRef.current(props.page, instant ? null : from, instant)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- animation driven by page only
  }, [props.page])

  useEffect(() => {
    const snap = () => placeRef.current(prevPageRef.current, null, true)
    if (document.fonts?.ready) void document.fonts.ready.then(snap)
    const observer = new ResizeObserver(snap)
    if (pagesRef.current) observer.observe(pagesRef.current)
    return () => observer.disconnect()
  }, [])

  if (props.pageCount <= 1) return null

  return (
    <nav className={cn('cg-pg', props.className)} aria-label={props.ariaLabel}>
      <button
        type='button'
        className='cg-pg-arrow prev'
        aria-label={props.prevLabel}
        disabled={props.page <= 1}
        onClick={() => props.onPageChange(props.page - 1)}
      >
        <svg
          className='icon'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
          aria-hidden='true'
        >
          <path d='m15 18-6-6 6-6' />
        </svg>
      </button>
      <div ref={pagesRef} className='cg-pg-pages'>
        <span ref={indRef} className='cg-pg-ind' aria-hidden='true' />
        {items.map((item) => {
          if (typeof item !== 'number') {
            return (
              <span key={item} className='cg-pg-gap' aria-hidden='true'>
                …
              </span>
            )
          }
          const current = item === props.page
          return (
            <button
              key={item}
              ref={(el) => {
                if (el) numsRef.current.set(item, el)
                else numsRef.current.delete(item)
              }}
              type='button'
              className='cg-pg-num'
              aria-label={props.pageLabel(item)}
              aria-current={current ? 'page' : undefined}
              onClick={() => {
                if (!current) props.onPageChange(item)
              }}
            >
              {item}
            </button>
          )
        })}
      </div>
      <button
        type='button'
        className='cg-pg-arrow next'
        aria-label={props.nextLabel}
        disabled={props.page >= props.pageCount}
        onClick={() => props.onPageChange(props.page + 1)}
      >
        <svg
          className='icon'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
          aria-hidden='true'
        >
          <path d='m9 18 6-6-6-6' />
        </svg>
      </button>
    </nav>
  )
}
