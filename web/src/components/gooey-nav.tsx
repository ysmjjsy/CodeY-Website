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
 * gooey-nav — liquid segmented control for navigation and tab switching.
 *
 * Production port of the reference implementation
 * (design/ui-component/gooey-nav.html via design/prototypes/shared/proto.js).
 * Contracts kept verbatim:
 *  - two blobs behind a goo SVG filter (fast main spring + soft tail jelly);
 *    the text layer lives OUTSIDE the filter — the alpha threshold eats
 *    fine strokes otherwise;
 *  - squash settle on the main blob after the flight lands;
 *  - mode 'tablist' uses tab semantics (aria-selected, roving tabindex,
 *    arrow-key movement); mode 'filter' uses aria-pressed buttons;
 *  - reduced motion: both blobs move together quickly without deformation;
 *  - selection carries weight AND colour, never the blob fill alone;
 *  - 'brand' is a conversion-context variant only (mutually exclusive with
 *    the one-brand-red-per-screen budget).
 */
import { useCallback, useEffect, useId, useRef } from 'react'

import { cn } from '@/lib/utils'

const SPRING_TOGGLE = {
  type: 'spring',
  visualDuration: 0.5,
  bounce: 0.35,
} as const
const JELLY = { type: 'spring', visualDuration: 0.4, bounce: 0.5 } as const

export interface GooeyNavItem {
  key: string
  label: React.ReactNode
  disabled?: boolean
}

interface GooeyNavProps {
  items: GooeyNavItem[]
  activeKey: string
  onChange: (key: string) => void
  ariaLabel: string
  /** 'tablist' switches content (tab/panel semantics); 'filter' only filters */
  mode?: 'tablist' | 'filter'
  variant?: 'default' | 'brand'
  size?: 'default' | 's'
  className?: string
}

export function GooeyNav(props: GooeyNavProps) {
  const mode = props.mode ?? 'tablist'
  const variant = props.variant ?? 'default'
  const size = props.size ?? 'default'

  const rootRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLSpanElement>(null)
  const tailRef = useRef<HTMLSpanElement>(null)
  const tabsRef = useRef<Array<HTMLButtonElement | null>>([])
  const filterId = useId().replaceAll(/[^a-zA-Z0-9]/g, '')

  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(false)
  reducedRef.current = reducedMotion === true

  const beads = useRef({
    main: { x: 0, sx: 1, sy: 1, anim: null as null | { stop: () => void } },
    tail: { x: 0, sx: 1, sy: 1, anim: null as null | { stop: () => void } },
  })

  const measure = useCallback(() => {
    const root = rootRef.current
    if (!root) return []
    const base = root.getBoundingClientRect()
    return tabsRef.current.map((tab) => {
      if (!tab) return { x: 0, w: 0 }
      const rect = tab.getBoundingClientRect()
      return { x: rect.left - base.left, w: rect.width }
    })
  }, [])

  const paint = useCallback((bead: 'main' | 'tail') => {
    const el = (bead === 'main' ? mainRef : tailRef).current
    const b = beads.current[bead]
    if (!el) return
    el.style.transform = `translateX(${b.x}px) scale(${b.sx}, ${b.sy})`
  }, [])

  const slide = useCallback(
    (bead: 'main' | 'tail', tx: number, soft: boolean, instant: boolean) => {
      const b = beads.current[bead]
      if (b.anim) {
        b.anim.stop()
        b.anim = null
      }
      if (instant) {
        b.x = tx
        paint(bead)
        return null
      }
      if (reducedRef.current) {
        const x0 = b.x
        b.anim = animate(x0, tx, {
          duration: 0.15,
          ease: [0.32, 0.72, 0, 1],
          onUpdate: (v) => {
            b.x = v
            paint(bead)
          },
        }) as unknown as { stop: () => void }
        return null
      }
      const x0 = b.x
      const anim = animate(x0, tx, {
        ...(soft ? JELLY : SPRING_TOGGLE),
        onUpdate: (v) => {
          b.x = v
          paint(bead)
        },
      }) as unknown as {
        stop: () => void
        then: (fn: () => void) => Promise<unknown>
      }
      b.anim = anim
      return anim
    },
    [paint]
  )

  const settle = useCallback(
    (bead: 'main' | 'tail') => {
      if (reducedRef.current) return
      const b = beads.current[bead]
      void animate(0, 1, {
        duration: 0.3,
        ease: 'easeOut',
        onUpdate: (v) => {
          const k = v < 0.4 ? v / 0.4 : 1 - (v - 0.4) / 0.6
          b.sx = 1 + 0.08 * k
          b.sy = 1 - 0.1 * k
          paint(bead)
        },
      }).then(() => {
        b.sx = 1
        b.sy = 1
        paint(bead)
      })
    },
    [paint]
  )

  const placeAt = useCallback(
    (index: number, instant: boolean) => {
      const geo = measure()
      if (!geo[index] || geo[index].w === 0) return
      const tx = geo[index].x
      const w = geo[index].w
      if (mainRef.current) mainRef.current.style.width = `${w}px`
      if (tailRef.current) tailRef.current.style.width = `${w}px`
      const flight = slide('main', tx, false, instant)
      slide('tail', tx, true, instant)
      const flightResult = flight as unknown as {
        then?: (fn: () => void) => unknown
      } | null
      if (flightResult && typeof flightResult.then === 'function') {
        void Promise.resolve(flightResult.then(() => settle('main')))
      }
    },
    [measure, slide, settle]
  )

  const activeIndex = Math.max(
    0,
    props.items.findIndex((item) => item.key === props.activeKey)
  )
  const activeIndexRef = useRef(activeIndex)
  activeIndexRef.current = activeIndex
  const placeAtRef = useRef(placeAt)
  placeAtRef.current = placeAt

  const mountedRef = useRef(false)

  /* Drive the blobs whenever selection or item geometry changes; the very
     first placement snaps without animation (same as the reference). */
  useEffect(() => {
    const instant = !mountedRef.current
    mountedRef.current = true
    placeAtRef.current(activeIndexRef.current, instant)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- imperative animation driven by selection + geometry
  }, [activeIndex, props.items])

  /* Geometry re-measurement: resize + font loading change tab widths —
     snap without animation (same contract as the reference proto-touch path) */
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const snap = () => placeAtRef.current(activeIndexRef.current, true)
    const observer = new ResizeObserver(snap)
    observer.observe(root)
    if (document.fonts?.ready) void document.fonts.ready.then(snap)
    return () => observer.disconnect()
  }, [])

  function select(index: number) {
    const item = props.items[index]
    if (!item || item.disabled) return
    props.onChange(item.key)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const dir = e.key === 'ArrowRight' ? 1 : -1
    const next = Math.min(
      props.items.length - 1,
      Math.max(0, activeIndexRef.current + dir)
    )
    if (next === activeIndexRef.current) return
    select(next)
    tabsRef.current[next]?.focus()
  }

  return (
    <div
      ref={rootRef}
      className={cn(
        'cg-gn',
        variant === 'brand' && 'cg-gn-brand',
        size === 's' && 's',
        props.className
      )}
      role={mode === 'tablist' ? 'tablist' : 'group'}
      aria-label={props.ariaLabel}
      onKeyDown={onKeyDown}
    >
      <svg
        width='0'
        height='0'
        style={{ position: 'absolute' }}
        aria-hidden='true'
      >
        <defs>
          <filter id={`goo-${filterId}`}>
            <feGaussianBlur in='SourceGraphic' stdDeviation='3' result='blur' />
            <feColorMatrix
              in='blur'
              mode='matrix'
              values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 30 -14'
              result='goo'
            />
            <feComposite in='SourceGraphic' in2='goo' operator='atop' />
          </filter>
        </defs>
      </svg>
      <span
        className='cg-gn-goo'
        style={{ filter: `url(#goo-${filterId})` }}
        aria-hidden='true'
      >
        <span ref={mainRef} className='cg-gn-blob' data-role='main' />
        <span ref={tailRef} className='cg-gn-blob' data-role='tail' />
      </span>
      <span className='cg-gn-tabs'>
        {props.items.map((item, index) => {
          const selected = item.key === props.activeKey
          const stateProps =
            mode === 'tablist'
              ? {
                  role: 'tab' as const,
                  'aria-selected': selected,
                  tabIndex: selected ? 0 : -1,
                }
              : {
                  'aria-pressed': selected,
                }
          return (
            <button
              key={item.key}
              ref={(el) => {
                tabsRef.current[index] = el
              }}
              type='button'
              className='cg-gn-tab'
              disabled={item.disabled === true}
              {...stateProps}
              onClick={() => select(index)}
            >
              {item.label}
            </button>
          )
        })}
      </span>
    </div>
  )
}
