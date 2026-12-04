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
 * Reveal — the public site's section entrance instrument. One gentle
 * rise-and-fade (y 12px + opacity, --dur-base / --ease-enter at 220ms),
 * fired once when the block first enters the viewport and never replayed.
 *
 * Contract notes:
 * - Reduced motion renders the content fully visible with no transition —
 *   the reveal never gates content behind motion a reader opted out of.
 * - The first frame paints at the from-state (initial={false} applies the
 *   animate target's current value, which is the hidden state on mount),
 *   so content never flashes visible before the entrance starts.
 * - Interactive children stay in the accessibility tree the whole time:
 *   the reveal is positional, nothing unmounts.
 */
import { motion, useReducedMotion } from 'motion/react'
import { useRef, type ReactNode } from 'react'

import { useInViewOnce } from '@/hooks/use-in-view-once'

/* Token twins: keep in step with tokens.css --dur-base/--ease-enter. */
const ENTER_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]
const ENTER_DURATION = 0.22

interface RevealProps {
  children: ReactNode
  className?: string
  /** Extra stagger for grouped content, in milliseconds. */
  delay?: number
}

export function Reveal(props: RevealProps) {
  const reducedMotion = useReducedMotion() === true
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInViewOnce(ref)

  /* No entrance without an observer: in environments that cannot ever
     fire one (jsdom, ancient browsers) the honest fallback is plain
     visible content, not a hidden first frame racing a 220ms recovery
     the reader never asked for. Same logic as the reduced-motion path. */
  if (reducedMotion || typeof IntersectionObserver === 'undefined') {
    return <div className={props.className}>{props.children}</div>
  }

  return (
    <motion.div
      ref={ref}
      className={props.className}
      initial={false}
      animate={inView ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
      transition={{
        duration: ENTER_DURATION,
        ease: ENTER_EASE,
        delay: (props.delay ?? 0) / 1000,
      }}
    >
      {props.children}
    </motion.div>
  )
}
