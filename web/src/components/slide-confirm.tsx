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
 * slide-confirm — drag-to-confirm for irreversible or payment actions.
 *
 * Production port of the reference implementation
 * (design/ui-component/slide-confirm.html via design/prototypes/shared/proto.js).
 * Contracts kept verbatim:
 *  - release at ≥98% confirms, otherwise the thumb springs back;
 *  - onConfirm fires only after the flip choreography (squash + check pop +
 *    track shake) — the host sees the confirmed face before consuming it;
 *  - keyboard equivalence: arrows step 8%, End confirms, Home resets,
 *    holding Enter fills over 700ms; click on the bare track peeks to 50%;
 *  - role=slider with aria-valuenow/valuetext; completion announced in an
 *    aria-live sibling;
 *  - the flip colour follows semantics: danger by default, brand for payment
 *    (the ONLY brand-red fill moment of the purchase flow).
 */
import { useCallback, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/utils'

const SNAP = { type: 'spring', visualDuration: 0.3, bounce: 0.25 } as const
const JELLY = { type: 'spring', visualDuration: 0.4, bounce: 0.5 } as const
const POP = { type: 'spring', visualDuration: 0.5, bounce: 0.6 } as const

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms)
  })

interface SlideConfirmProps {
  /** Fires after the flip choreography completes — never mid-drag. */
  onConfirm: () => void
  /** Disabled track: half opacity, no interaction. Host explains via hint. */
  disabled?: boolean
  /** Resting hint copy inside the track (host owns state-dependent text). */
  hint: string
  /** Copy shown on the flipped (confirmed) face. */
  doneHint: string
  /** 'danger' (default) for destructive actions; 'brand' for payment. */
  kind?: 'danger' | 'brand'
  /** Accessible name for the slider thumb. */
  sliderLabel: string
  /** aria-valuetext before confirming. */
  valueTextUnconfirmed: string
  /** aria-valuetext after confirming. */
  valueTextConfirmed: string
  /** Change this value to reset the control to its resting state. */
  resetKey?: string | number
  className?: string
}

export function SlideConfirm(props: SlideConfirmProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLButtonElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLSpanElement>(null)
  const chevRef = useRef<HTMLSpanElement>(null)
  const checkRef = useRef<HTMLSpanElement>(null)
  const stateRef = useRef<HTMLSpanElement>(null)

  const [done, setDone] = useState(false)

  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(false)
  reducedRef.current = reducedMotion === true

  const disabledRef = useRef(props.disabled)
  disabledRef.current = props.disabled
  const onConfirmRef = useRef(props.onConfirm)
  onConfirmRef.current = props.onConfirm
  const doneHintRef = useRef(props.doneHint)
  doneHintRef.current = props.doneHint
  const valueTextConfirmedRef = useRef(props.valueTextConfirmed)
  valueTextConfirmedRef.current = props.valueTextConfirmed

  const anim = useRef({
    p: 0,
    dragging: false,
    confirmed: false,
    busy: false,
    startX: 0,
    startP: 0,
    enterHold: null as { raf: number; start: number; from: number } | null,
  })

  const travel = useCallback(() => {
    const track = trackRef.current
    const thumb = thumbRef.current
    if (!track || !thumb) return 1
    return Math.max(1, track.clientWidth - thumb.offsetWidth - 6)
  }, [])

  const paint = useCallback(
    (v: number) => {
      const thumb = thumbRef.current
      const fill = fillRef.current
      const hint = hintRef.current
      const chev = chevRef.current
      const check = checkRef.current
      if (!thumb || !fill || !hint || !chev || !check) return
      anim.current.p = v
      animate(thumb, { x: v * travel() }, { duration: 0 })
      fill.style.transform = `scaleX(${v})`
      chev.style.opacity = String(Math.max(0, 1 - v * 1.6))
      check.style.opacity = String(Math.max(0, (v - 0.35) / 0.6))
      hint.style.opacity = String(Math.max(0, 1 - v * 2.2))
      thumb.setAttribute(
        'aria-valuenow',
        String(Math.min(100, Math.round(v * 100)))
      )
    },
    [travel]
  )

  const isDisabled = useCallback(
    () =>
      disabledRef.current === true ||
      trackRef.current?.getAttribute('aria-disabled') === 'true',
    []
  )

  const snapBack = useCallback(() => {
    const state = anim.current
    if (reducedRef.current) {
      paint(0)
      return
    }
    state.busy = true
    const from = state.p
    void animate(from, 0, {
      ...SNAP,
      onUpdate: (v) => paint(v),
    }).then(() => {
      state.busy = false
    })
  }, [paint])

  const confirmIt = useCallback(() => {
    const state = anim.current
    if (state.confirmed || state.busy) return
    state.busy = true
    state.confirmed = true
    const thumb = thumbRef.current
    const track = trackRef.current
    const check = checkRef.current
    const stateEl = stateRef.current
    thumb?.setAttribute('aria-valuetext', valueTextConfirmedRef.current)

    const finish = () => {
      setDone(true)
      if (track) {
        track.classList.add('done')
        if (props.kind === 'brand') track.classList.add('brand-done')
      }
      if (hintRef.current) hintRef.current.style.opacity = '1'
      if (stateEl) stateEl.textContent = doneHintRef.current
      if (thumb) thumb.style.pointerEvents = 'none'
    }

    if (reducedRef.current) {
      paint(1)
      finish()
      state.busy = false
      onConfirmRef.current()
      return
    }

    const run = async () => {
      const from = state.p
      animate(from, 1, { ...SNAP, onUpdate: (v) => paint(v) })
      await wait(280)
      finish()
      if (thumb) {
        void animate(
          thumb,
          { scaleX: 1.22, scaleY: 0.78 },
          { duration: 0.09, ease: 'easeOut' }
        ).then(() => {
          void animate(thumb, { scaleX: 1, scaleY: 1 }, { ...JELLY })
        })
      }
      if (check) animate(check, { scale: [0.4, 1] }, { ...POP })
      if (track) {
        await animate(
          track,
          { x: [0, 1.5, -1.5, 1, -1, 0] },
          { duration: 0.26, ease: 'easeInOut' }
        )
      }
      state.busy = false
      onConfirmRef.current()
    }
    void run()
  }, [paint, props.kind])

  /* ── Reset when the host cycles resetKey (dialog reopen etc.) ── */
  const resetKey = props.resetKey
  useEffect(() => {
    const state = anim.current
    state.p = 0
    state.dragging = false
    state.confirmed = false
    state.busy = false
    state.enterHold = null
    const track = trackRef.current
    const thumb = thumbRef.current
    if (track) track.classList.remove('done', 'brand-done')
    if (thumb) {
      thumb.style.pointerEvents = ''
      thumb.setAttribute('aria-valuetext', '')
    }
    if (stateRef.current) stateRef.current.textContent = ''
    setDone(false)
    paint(0)
  }, [resetKey, paint])

  /* ── Pointer drag ────────────────────────────────────────── */
  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = anim.current
    if (state.confirmed || state.busy || isDisabled()) return
    state.dragging = true
    state.startX = e.clientX
    state.startP = state.p
    thumbRef.current?.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = anim.current
    if (!state.dragging) return
    const dx = e.clientX - state.startX
    const t = travel()
    const next = Math.max(0, Math.min((t + 8) / t, state.startP + dx / t))
    paint(next)
  }

  const onPointerRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = anim.current
    if (!state.dragging) return
    state.dragging = false
    try {
      thumbRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      /* capture may already be released */
    }
    if (state.p >= 0.98) {
      confirmIt()
      return
    }
    snapBack()
  }

  /* ── Keyboard ────────────────────────────────────────────── */
  const stopHold = useCallback(
    (revert: boolean) => {
      const state = anim.current
      if (!state.enterHold) return
      cancelAnimationFrame(state.enterHold.raf)
      state.enterHold = null
      if (revert && !state.confirmed && state.p < 1) snapBack()
    },
    [snapBack]
  )

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const state = anim.current
    if (state.confirmed || state.busy || isDisabled()) return
    const step = 0.08
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      paint(Math.min(1, state.p + step))
      if (state.p >= 0.98) confirmIt()
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      paint(Math.max(0, state.p - step))
    } else if (e.key === 'End') {
      e.preventDefault()
      paint(1)
      confirmIt()
    } else if (e.key === 'Home') {
      e.preventDefault()
      paint(0)
    } else if (e.key === 'Enter' && !e.repeat) {
      if (reducedRef.current) return
      state.enterHold = { raf: 0, start: performance.now(), from: state.p }
      const tick = () => {
        if (!state.enterHold) return
        const held = performance.now() - state.enterHold.start
        paint(Math.min(1, state.enterHold.from + held / 700))
        if (state.p >= 1) {
          stopHold(false)
          confirmIt()
          return
        }
        state.enterHold.raf = requestAnimationFrame(tick)
      }
      state.enterHold.raf = requestAnimationFrame(tick)
    }
  }

  const onKeyUp = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter') stopHold(true)
  }

  /* ── Click on the bare track: peek to 50% then spring back ── */
  const onTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const state = anim.current
    if (state.confirmed || state.busy || state.dragging || isDisabled()) return
    const thumb = thumbRef.current
    if (thumb && (e.target === thumb || thumb.contains(e.target as Node))) {
      return
    }
    if (reducedRef.current) return
    state.busy = true
    void animate(state.p, 0.5, {
      duration: 0.2,
      ease: 'easeOut',
      onUpdate: (v) => paint(v),
    }).then(() => {
      state.busy = false
      snapBack()
    })
  }

  /* Cancel any in-flight Enter hold when unmounting */
  useEffect(
    () => () => {
      const state = anim.current
      if (state.enterHold) cancelAnimationFrame(state.enterHold.raf)
    },
    []
  )

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- click-to-peek is a supplementary shortcut; the slider thumb carries full keyboard equivalence
    <div
      ref={trackRef}
      className={cn(
        'cg-slide-track',
        done && 'done',
        done && props.kind === 'brand' && 'brand-done'
      )}
      data-kind={props.kind === 'brand' ? 'brand' : undefined}
      aria-disabled={props.disabled === true ? 'true' : undefined}
      onClick={onTrackClick}
    >
      <div ref={fillRef} className='cg-slide-fill' aria-hidden='true' />
      <span ref={hintRef} className='cg-slide-hint'>
        {done ? props.doneHint : props.hint}
      </span>
      <button
        ref={thumbRef}
        type='button'
        // The reference contract: the thumb IS the slider. role=slider
        // deliberately overrides the button semantics.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role
        role='slider'
        aria-label={props.sliderLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        aria-valuetext={
          done ? props.valueTextConfirmed : props.valueTextUnconfirmed
        }
        aria-disabled={props.disabled === true ? 'true' : undefined}
        className='cg-slide-thumb'
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerRelease}
        onPointerCancel={onPointerRelease}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
      >
        <span ref={chevRef} className='icon chev' aria-hidden='true'>
          <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2.4'
            strokeLinecap='round'
            strokeLinejoin='round'
          >
            <path d='m9 18 6-6-6-6' />
          </svg>
        </span>
        <span ref={checkRef} className='icon check' aria-hidden='true'>
          <svg
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2.8'
            strokeLinecap='round'
            strokeLinejoin='round'
          >
            <path d='M20 6 9 17l-5-5' />
          </svg>
        </span>
      </button>
      <span ref={stateRef} className='sr-only' aria-live='polite' />
    </div>
  )
}
