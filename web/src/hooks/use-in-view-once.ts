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
import { useEffect, useState, type RefObject } from 'react'

/**
 * One-shot in-view detection for scroll-driven entrances.
 *
 * Fires once when the element first intersects the viewport (15% early, so
 * the entrance finishes before the content reaches the reader's face) and
 * never resets — a reveal that replays on every scroll-back reads as cheap
 * theatre, and the re-hidden state would be a usability regression.
 *
 * Environments without IntersectionObserver (jsdom, ancient browsers) treat
 * every element as in view: the entrance system degrades to fully visible
 * content rather than gating it behind an observer that can never fire.
 */
export function useInViewOnce(
  ref: RefObject<Element | null>,
  rootMargin = '-15% 0px -15% 0px'
): boolean {
  const [inView, setInView] = useState(false)

  useEffect(() => {
    if (inView) return
    const element = ref.current
    if (!element) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true)
          observer.disconnect()
        }
      },
      { rootMargin }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, rootMargin, inView])

  return inView
}
