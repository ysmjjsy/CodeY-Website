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
 * ring-menu — a fan of quick actions arcing out of a row-end trigger.
 *
 * Production port of the reference implementation
 * (design/ui-component/ring-menu.html). Contracts kept verbatim:
 *  - actions fly out along a polar arc: angle and radius grow with the same
 *    progress p from the center, spring overshoot like shaken beads; the
 *    center plus rotates 135° into an x; closing pulls the outermost in
 *    first, accelerating back;
 *  - desktop: the trigger surfaces on row hover/focus-within (the host row
 *    is found by walking to the closest `tr`, falling back to the anchor's
 *    parent — it gets `data-ring-host`), 140ms hover intent opens, 260ms
 *    grace closes; coarse pointers: trigger always visible, tap toggles;
 *  - rows near the bottom edge flip the fan to the upper half-ring: the
 *    bounds are the nearest `[data-ring-bounds]` scroll container, falling
 *    back to the viewport; if there is no room above either, the fan stays
 *    downward — instances with explicit angles never flip;
 *  - actions are 32px circles (40px coarse + ::before hit expansion);
 *    bare icons read poorly, every action carries a name tag on hover /
 *    focus-visible that flips above the action in flipped fans;
 *  - keyboard: arrows walk the arc in DOM order (Down/Right forward,
 *    Up/Left back, wrap-around), Home/End the ends, Esc closes and focus
 *    returns to the trigger, Tab leaves with the focus following document
 *    order (suppress-return); menu-mode items stay tabindex=-1; a keyboard
 *    click on the trigger (detail 0) focuses the first item;
 *  - reduced motion: no flying — items fade in place on the ring.
 */
import { animate, type AnimationPlaybackControls } from 'motion'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

const RADIUS = 62
/** Net space the fan needs below: radius + button radius + tag margin. */
const NEEDED = 120
const SPRING_TOGGLE = {
  type: 'spring',
  visualDuration: 0.25,
  bounce: 0.15,
} as const

function clamp01(v: number): number {
  if (v < 0) return 0
  if (v > 1) return 1
  return v
}

export interface RingMenuAction {
  key: string
  /** Bare icon node (Hugeicons); rendered inside a 15px .icon wrapper. */
  icon: ReactNode
  /** Action name — aria-label AND the hover/focus tag. Required. */
  label: string
  /** Danger actions tint crimson (e.g. delete). */
  danger?: boolean
  /** Disabled actions are skipped by keyboard traversal and never fire. */
  disabled?: boolean
  onSelect: () => void
}

interface RingMenuProps {
  actions: RingMenuAction[]
  /** aria-label of the trigger and the menu. */
  ariaLabel: string
  /**
   * Explicit arc angles per action (reference: 20/55/90/125/160). When
   * omitted they distribute evenly across that range. Pinned fans never
   * flip upward, per the reference ruling.
   */
  angles?: number[]
  /** Trigger icon (defaults to a plus drawn in CSS-free SVG). */
  triggerIcon?: ReactNode
  className?: string
}

const DefaultPlus = (
  <svg
    viewBox='0 0 24 24'
    fill='none'
    stroke='currentColor'
    strokeWidth='1.75'
    strokeLinecap='round'
    strokeLinejoin='round'
    aria-hidden='true'
    width='15'
    height='15'
  >
    <path d='M5 12h14' />
    <path d='M12 5v14' />
  </svg>
)

export function RingMenu(props: RingMenuProps) {
  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(false)
  reducedRef.current = reducedMotion === true

  const anchorRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLSpanElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const controlsRef = useRef<Array<AnimationPlaybackControls | null>>([])
  const progressRef = useRef<number[]>(props.actions.map(() => 0))
  const openRef = useRef(false)
  const flipRef = useRef(false)
  const suppressReturnRef = useRef(false)
  const timersRef = useRef<{ open: number; close: number }>({
    open: 0,
    close: 0,
  })

  const [open, setOpen] = useState(false)
  const [flip, setFlip] = useState(false)

  const pinned = props.angles !== undefined
  const angles = props.actions.map((_, i) => {
    if (props.angles?.[i] !== undefined) return props.angles[i]
    // Even distribution across the reference range 20°–160°
    if (props.actions.length === 1) return 90
    return 20 + (i / (props.actions.length - 1)) * 140
  })

  /* ── Polar placement ───────────────────────────────────── */
  const place = (index: number) => {
    const el = itemRefs.current[index]
    if (!el) return
    const sign = flipRef.current ? -1 : 1
    const p = progressRef.current[index] ?? 0
    const deg = -90 + (sign * angles[index] + 90) * p
    const rad = RADIUS * Math.max(0, p)
    const a = (deg * Math.PI) / 180
    const x = Math.cos(a) * rad
    const y = Math.sin(a) * rad
    const s = 0.5 + 0.5 * clamp01(p)
    el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${s.toFixed(3)})`
    el.style.opacity = String(Math.min(1, Math.max(0, p) * 2.2))
  }

  const drive = (index: number, to: number, opts: Record<string, unknown>) => {
    controlsRef.current[index]?.stop()
    controlsRef.current[index] = animate(progressRef.current[index] ?? 0, to, {
      ...opts,
      onUpdate: (v: number) => {
        progressRef.current[index] = v
        place(index)
      },
    } as never)
  }

  /** Flip only when below-space lacks AND above-space fits; pinned fans
   *  never flip. Bounds: nearest [data-ring-bounds] or the viewport. */
  const measureFlip = () => {
    if (pinned) return false
    const anchor = anchorRef.current
    const trigger = triggerRef.current
    if (!anchor || !trigger) return false
    const host = anchor.closest('[data-ring-bounds]')
    const bounds = host
      ? host.getBoundingClientRect()
      : { top: 0, bottom: window.innerHeight }
    const tr = trigger.getBoundingClientRect()
    const lackBelow = tr.bottom + NEEDED > bounds.bottom
    const roomAbove = tr.top - NEEDED > bounds.top
    return lackBelow && roomAbove
  }

  const touchMode = () => window.matchMedia('(pointer: coarse)').matches

  const show = () => {
    openRef.current = true
    const nextFlip = measureFlip()
    flipRef.current = nextFlip
    setFlip(nextFlip)
    setOpen(true)
    props.actions.forEach((_, i) => {
      const el = itemRefs.current[i]
      if (!el) return
      if (reducedRef.current) {
        progressRef.current[i] = 1
        place(i)
        controlsRef.current[i]?.stop()
        controlsRef.current[i] = animate(
          el,
          { opacity: [0, 1] },
          { duration: 0.15, delay: i * 0.02 }
        )
      } else {
        drive(i, 1, { ...SPRING_TOGGLE, delay: i * 0.025 })
      }
    })
  }

  const hide = () => {
    if (!openRef.current) return
    openRef.current = false
    setOpen(false)
    props.actions.forEach((_, i) => {
      const el = itemRefs.current[i]
      if (!el) return
      if (reducedRef.current) {
        controlsRef.current[i]?.stop()
        const ctrl = animate(el, { opacity: 0 }, { duration: 0.12 })
        controlsRef.current[i] = ctrl
        void ctrl.then(() => {
          if (!openRef.current) {
            progressRef.current[i] = 0
            place(i)
          }
        })
      } else {
        // The outermost retracts first, accelerating back to the center
        const reverseDelay = (props.actions.length - 1 - i) * 0.02
        drive(i, 0, {
          duration: 0.18,
          ease: [0.4, 0, 1, 1],
          delay: reverseDelay,
        })
      }
    })
    // Focus must not stay on an invisible control — return it to the
    // trigger, except on Tab-out where focus follows document order.
    const inMenu = menuRef.current?.contains(document.activeElement)
    if (inMenu && !suppressReturnRef.current) triggerRef.current?.focus()
    suppressReturnRef.current = false
  }

  // Geometry changes (resize / device rotation) close a flying or open fan
  useEffect(() => {
    const onResize = () => {
      window.clearTimeout(timersRef.current.open)
      window.clearTimeout(timersRef.current.close)
      hide()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openRef.current) hide()
    }
    const onPointerDown = (e: PointerEvent) => {
      if (
        openRef.current &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        hide()
      }
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('resize', onResize)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Mark the host row: closest <tr> (table rows) else the anchor's parent —
  // the skin surfaces the trigger on host hover/focus-within. While the fan
  // is open the host lifts via .cg-ring-open so the arc covers later rows.
  useEffect(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    const host = anchor.closest('tr') ?? anchor.parentElement
    host?.setAttribute('data-ring-host', '')
    return () => {
      host?.removeAttribute('data-ring-host')
    }
  }, [])

  useEffect(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    const host = anchor.closest('tr') ?? anchor.parentElement
    host?.classList.toggle('cg-ring-open', open)
    return () => {
      host?.classList.remove('cg-ring-open')
    }
  }, [open])

  // Initial placement: everything folded into the center.
  useEffect(() => {
    props.actions.forEach((_, i) => place(i))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleTriggerClick = (e: React.MouseEvent) => {
    if (openRef.current) {
      hide()
    } else {
      show()
      // detail 0 = keyboard click (Enter/Space): focus follows into the menu
      if (e.detail === 0) {
        itemRefs.current[firstEnabledIndex()]?.focus()
      }
    }
  }

  /** First non-disabled item; falls back to 0 when everything is disabled. */
  const firstEnabledIndex = () => {
    const idx = props.actions.findIndex((a) => !a.disabled)
    return idx >= 0 ? idx : 0
  }

  /** Last non-disabled item; falls back to the final item. */
  const lastEnabledIndex = () => {
    for (let k = props.actions.length - 1; k >= 0; k -= 1) {
      if (!props.actions[k].disabled) return k
    }
    return props.actions.length - 1
  }

  /** One step along the arc in `dir`, skipping disabled items. */
  const stepEnabled = (from: number, dir: 1 | -1) => {
    const count = props.actions.length
    for (let step = 1; step <= count; step += 1) {
      const j = (from + dir * step + count * step) % count
      if (!props.actions[j].disabled) return j
    }
    return from
  }

  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!openRef.current) show()
      itemRefs.current[
        e.key === 'ArrowUp' ? lastEnabledIndex() : firstEnabledIndex()
      ]?.focus()
    }
  }

  const handleItemKeyDown = (e: React.KeyboardEvent, i: number) => {
    let j = -1
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = stepEnabled(i, 1)
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      j = stepEnabled(i, -1)
    } else if (e.key === 'Home') j = firstEnabledIndex()
    else if (e.key === 'End') j = lastEnabledIndex()
    if (j >= 0) {
      e.preventDefault()
      itemRefs.current[j]?.focus()
    } else if (e.key === 'Tab') {
      suppressReturnRef.current = true
      hide()
    }
  }

  const handleItemClick = (action: RingMenuAction, i: number) => {
    const el = itemRefs.current[i]
    if (el) {
      el.classList.add('hit')
      window.setTimeout(() => el.classList.remove('hit'), 600)
    }
    hide()
    action.onSelect()
  }

  // Hover intent: 140ms to open, 260ms grace to close — coarse pointers
  // have no hover, they tap-toggle instead.
  const handlePointerOver = (e: React.PointerEvent) => {
    if (touchMode()) return
    const anchor = anchorRef.current
    if (!anchor) return
    if (e.relatedTarget instanceof Node && anchor.contains(e.relatedTarget)) {
      return
    }
    window.clearTimeout(timersRef.current.close)
    timersRef.current.close = 0
    if (!openRef.current && !timersRef.current.open) {
      timersRef.current.open = window.setTimeout(() => {
        timersRef.current.open = 0
        show()
      }, 140)
    }
  }

  const handlePointerOut = (e: React.PointerEvent) => {
    if (touchMode()) return
    const anchor = anchorRef.current
    if (!anchor) return
    if (e.relatedTarget instanceof Node && anchor.contains(e.relatedTarget)) {
      return
    }
    if (timersRef.current.open) {
      window.clearTimeout(timersRef.current.open)
      timersRef.current.open = 0
    }
    if (openRef.current && !timersRef.current.close) {
      timersRef.current.close = window.setTimeout(() => {
        timersRef.current.close = 0
        hide()
      }, 260)
    }
  }

  return (
    <span
      ref={anchorRef}
      className={cn('cg-ring-anchor', open && 'open', props.className)}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      <button
        ref={triggerRef}
        type='button'
        className='cg-ring-trigger'
        aria-expanded={open}
        aria-haspopup='menu'
        aria-label={props.ariaLabel}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
      >
        <i className='icon' aria-hidden='true'>
          {props.triggerIcon ?? DefaultPlus}
        </i>
      </button>
      <span
        ref={menuRef}
        className='cg-ring-menu'
        role='menu'
        aria-label={props.ariaLabel}
      >
        {props.actions.map((action, i) => (
          <button
            key={action.key}
            ref={(el) => {
              itemRefs.current[i] = el
            }}
            type='button'
            role='menuitem'
            tabIndex={-1}
            className={cn(
              'cg-ring-item',
              flip && 'tip-above',
              action.danger && 'danger'
            )}
            aria-label={action.label}
            disabled={action.disabled}
            onClick={() => {
              if (!action.disabled) handleItemClick(action, i)
            }}
            onKeyDown={(e) => handleItemKeyDown(e, i)}
          >
            <i className='icon' aria-hidden='true'>
              {action.icon}
            </i>
            <span className='cg-ring-item-tip' aria-hidden='true'>
              {action.label}
            </span>
          </button>
        ))}
      </span>
    </span>
  )
}
