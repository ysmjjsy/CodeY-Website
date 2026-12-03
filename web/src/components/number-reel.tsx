import { animate, motionValue, type MotionValue } from 'motion'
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
 * number-reel — odometer-style digit strips for big-picture statistics.
 *
 * Production port of the reference implementation
 * (design/ui-component/number-reel.html via design/prototypes/shared/proto.js).
 * Data-honesty ruling: ENTRY-ONLY. The reel may roll once when a statistic
 * enters the screen; live values must never be obscured by rolling digits,
 * and money (decimals) never uses a reel. Row height is locked to the
 * 28px strip line-height — not parameterisable.
 */
import { useEffect, useRef } from 'react'

import { cn } from '@/lib/utils'

const SPRING_TOGGLE = {
  type: 'spring',
  visualDuration: 0.5,
  bounce: 0.35,
} as const
const ROW = 28

interface NumberReelProps {
  /** integer value to display; clamped to the digit budget */
  value: number
  /** digit budget — leading zeroes pad the left; values above 10^digits-1 clamp */
  digits: number
  /** accessible text announced instead of the raw digits (e.g. "40 models on sale") */
  ariaText?: string
  className?: string
}

export function NumberReel(props: NumberReelProps) {
  const rootRef = useRef<HTMLSpanElement>(null)
  const stripsRef = useRef<HTMLSpanElement[]>([])
  const reducedMotion = useReducedMotion()
  const reducedRef = useRef(false)
  reducedRef.current = reducedMotion === true

  const state = useRef({
    pos: [] as number[],
    mvs: [] as Array<MotionValue<number>>,
    anims: [] as Array<null | { stop: () => void }>,
    built: false,
    balance: 0,
  })

  const target = Math.max(
    0,
    Math.min(10 ** props.digits - 1, Math.round(props.value))
  )

  const digitAt = (n: number, fromRight: number) =>
    Math.floor(n / 10 ** fromRight) % 10

  /* Build the strips once: 3 loops of 0–9 per digit so the strip can roll
     in either direction without a wrap seam. */
  useEffect(() => {
    const root = rootRef.current
    if (!root || state.current.built) return
    state.current.built = true
    const digits = props.digits
    for (let s = 0; s < digits; s += 1) {
      const box = document.createElement('span')
      box.className = 'cg-reel-digit'
      const strip = document.createElement('span')
      strip.className = 'cg-reel-strip'
      strip.setAttribute('aria-hidden', 'true')
      for (let r = 0; r < 3; r += 1) {
        for (let d = 0; d < 10; d += 1) {
          const cell = document.createElement('span')
          cell.textContent = String(d)
          strip.append(cell)
        }
      }
      box.append(strip)
      root.prepend(box)
      stripsRef.current.unshift(strip)
      state.current.pos.unshift(10)
    }
    for (let s = 0; s < digits; s += 1) {
      const mv = motionValue(state.current.pos[s])
      const idx = s
      mv.on('change', (v) => {
        const strip = stripsRef.current[idx]
        if (strip) {
          strip.style.transform = `translateY(${(-v * ROW).toFixed(2)}px)`
        }
      })
      state.current.mvs.push(mv)
      state.current.anims.push(null)
      const strip = stripsRef.current[s]
      if (strip) {
        strip.style.transform = `translateY(${-state.current.pos[s] * ROW}px)`
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- digit strips are built once per mount
  }, [])

  const render = (next: number) => {
    const digits = props.digits
    for (let s = 0; s < digits; s += 1) {
      const fromRight = digits - 1 - s
      const now = ((state.current.pos[s] % 10) + 10) % 10
      const want = digitAt(next, fromRight)
      if (now === want) continue
      if (reducedRef.current) {
        if (state.current.anims[s]) state.current.anims[s]?.stop()
        state.current.pos[s] = 10 + want
        state.current.mvs[s].set(state.current.pos[s])
        continue
      }
      const dir = next >= state.current.balance ? 1 : -1
      const steps = (want - now + 10) % 10
      const dist = dir > 0 ? steps : steps - 10
      const to = state.current.pos[s] + dist
      state.current.pos[s] = to
      const delay = fromRight * 0.06
      if (state.current.anims[s]) state.current.anims[s]?.stop()
      const anim = animate(state.current.mvs[s], to, {
        ...SPRING_TOGGLE,
        delay,
      })
      state.current.anims[s] = anim as unknown as { stop: () => void }
      void anim.then(() => {
        /* normalize back into the middle loop so long rolls never run out */
        if (state.current.pos[s] === to) {
          if (state.current.pos[s] >= 20) state.current.pos[s] -= 10
          else if (state.current.pos[s] < 10) state.current.pos[s] += 10
          state.current.mvs[s].set(state.current.pos[s])
        }
      })
    }
    state.current.balance = next
  }

  /* Entry roll: strips start at zero and cascade up to the value, once. */
  const enteredRef = useRef(false)
  useEffect(() => {
    if (!state.current.built) {
      const timer = window.setTimeout(() => {
        enteredRef.current = true
        render(target)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    if (!enteredRef.current) {
      enteredRef.current = true
      render(target)
      return
    }
    render(target)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- value is the only reactive input
  }, [target])

  const ariaText = props.ariaText ?? String(target)

  return (
    <span ref={rootRef} className={cn('cg-reel-value', props.className)}>
      <span className='sr-only'>{ariaText}</span>
    </span>
  )
}
