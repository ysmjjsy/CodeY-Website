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
import { render, screen } from '@testing-library/react'
import { prefersReducedMotion } from 'motion-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { Reveal } from '@/components/reveal'

function setReducedMotion(reduced: boolean) {
  // motion reads this module-global once per hook evaluation; the test
  // setup's matchMedia mock cannot flip it after first import.
  prefersReducedMotion.current = reduced
}

afterEach(() => {
  setReducedMotion(true)
})

describe('Reveal scroll entrance contract', () => {
  it('renders content fully visible without motion wrappers when reduced motion is preferred', () => {
    setReducedMotion(true)
    render(
      <Reveal>
        <p>Section body</p>
      </Reveal>
    )

    const body = screen.getByText('Section body')
    expect(body).toBeVisible()
    // No inline hidden state may gate the content: the reveal never
    // makes a reduced-motion reader wait for anything.
    expect(body.parentElement?.style.opacity ?? '').toBe('')
    expect(body.parentElement?.style.transform ?? '').toBe('')
  })

  it('degrades to visible content when IntersectionObserver is unavailable', () => {
    setReducedMotion(false)
    // jsdom has no IntersectionObserver. The fallback contract: an
    // observer that can never fire must not gate content — the block
    // renders plainly visible instead of hiding behind a first frame
    // the reader may never see recover.
    render(
      <Reveal delay={80}>
        <p>Section body</p>
      </Reveal>
    )

    const body = screen.getByText('Section body')
    expect(body).toBeVisible()
    expect(body.parentElement?.style.opacity ?? '').toBe('')
    expect(body.parentElement?.style.transform ?? '').toBe('')
  })
})
