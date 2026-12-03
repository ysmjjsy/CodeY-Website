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
 * useTouchRipple — one ripple at a time per host.
 *
 * Production port of the reference implementation
 * (design/ui-component/touch-ripple.html). Contracts kept verbatim:
 *  - the ripple radii reach the FARTHEST corner from the touch point, so
 *    the circle covers the whole row before it fades;
 *  - expand 450ms easeOut, then 180ms fade, the two tweens chained (tween
 *    promises resolve at completion, unlike springs);
 *  - one ripple at a time per host: a press during an active ripple does
 *    not stack;
 *  - keyboard activation (Enter/Space, i.e. a click with detail 0) ripples
 *    from the host's center;
 *  - the host needs overflow:hidden + isolation:isolate — it gets the
 *    `cg-ripple-host` class; reduced motion falls back to the skin's
 *    :active fill-press and no ripple is painted;
 *  - NOT a global default: apply only to rows with real consequences.
 */
import { animate } from 'motion'
import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, type RefObject } from 'react'

/**
 * Attach the ripple behavior to a host element. The host gets the
 * `cg-ripple-host` skin class (overflow/isolation/children z-index) while
 * the hook is mounted.
 */
export function useTouchRipple<T extends HTMLElement>(
  hostRef: RefObject<T | null>
): void {
  const reducedMotion = useReducedMotion()
  const ripplingRef = useRef(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    host.classList.add('cg-ripple-host')

    const rippleAt = (px: number | null, py: number | null) => {
      if (reducedMotion || ripplingRef.current) return
      ripplingRef.current = true

      const r = host.getBoundingClientRect()
      const x = px ?? r.width / 2
      const y = py ?? r.height / 2
      const reach = Math.max(
        Math.hypot(x, y),
        Math.hypot(r.width - x, y),
        Math.hypot(x, r.height - y),
        Math.hypot(r.width - x, r.height - y)
      )
      const size = Math.ceil(reach * 2)

      const dot = document.createElement('i')
      dot.className = 'cg-ripple'
      dot.setAttribute('aria-hidden', 'true')
      dot.style.width = dot.style.height = `${size}px`
      dot.style.left = `${x - size / 2}px`
      dot.style.top = `${y - size / 2}px`
      host.append(dot)

      void animate(
        dot,
        { scale: [0.02, 1] },
        { duration: 0.45, ease: 'easeOut' }
      )
        .then(() =>
          animate(dot, { opacity: [1, 0] }, { duration: 0.18, ease: 'easeOut' })
        )
        .then(() => {
          dot.remove()
          ripplingRef.current = false
        })
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.button > 0) return
      const r = host.getBoundingClientRect()
      rippleAt(
        e.clientX ? e.clientX - r.left : null,
        e.clientY ? e.clientY - r.top : null
      )
    }

    const onClick = (e: MouseEvent) => {
      // Keyboard activation (detail 0) ripples from the host center
      if (e.detail === 0) rippleAt(null, null)
    }

    host.addEventListener('pointerdown', onPointerDown)
    host.addEventListener('click', onClick)
    return () => {
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('click', onClick)
      host.classList.remove('cg-ripple-host')
      host.querySelectorAll('.cg-ripple').forEach((dot) => dot.remove())
      ripplingRef.current = false
    }
  }, [hostRef, reducedMotion])
}
