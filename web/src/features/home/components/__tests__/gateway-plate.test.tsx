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
import { describe, expect, it } from 'vitest'

import { GatewayPlate } from '../gateway-plate'

function setReducedMotion(reduced: boolean) {
  // motion reads this module-global once per hook evaluation; the test
  // setup's matchMedia mock cannot flip it after first import.
  prefersReducedMotion.current = reduced
}

describe('GatewayPlate narrative degradation', () => {
  it('renders the routing figure fully drawn for reduced-motion readers — no paths hidden behind scroll progress', () => {
    setReducedMotion(true)
    const { container } = render(<GatewayPlate />)

    // Static fallback: plain paths, never motion-driven pathLength —
    // a reduced-motion reader gets the complete figure, not a blank
    // plate waiting for a scroll gesture that draws nothing.
    expect(container.querySelectorAll('path.hl-pf-line')).toHaveLength(4)
    expect(container.querySelector('.hl-narrative')).toBeNull()
    expect(screen.getByText('One protocol, many providers')).toBeVisible()
    setReducedMotion(true)
  })

  it('keeps the figure decorative-hidden from assistive tech while the copy stays labelled', () => {
    setReducedMotion(true)
    const { container } = render(<GatewayPlate />)

    // The Check glyphs in the copy are SVGs too — the figure is the one
    // inside the min-w-0 wrapper, not the first svg in document order.
    const figure = container.querySelector('.min-w-0 > svg')?.parentElement
    expect(figure?.getAttribute('aria-hidden')).toBe('true')
    expect(
      screen.getByRole('heading', { name: 'One protocol, many providers' })
    ).toBeInTheDocument()
    setReducedMotion(true)
  })

  it('draws the static figure with legible provider labels, one solid endpoint node, and a visible ledger', () => {
    setReducedMotion(true)
    const { container } = render(<GatewayPlate />)

    // Hierarchy is the story: provider names sit beside the streams as
    // plain proper-case text (the ALL-CAPS chip labels were illegible
    // at 9px), the endpoint is the single ink node, and the ledger is
    // present in full — a reduced-motion reader never waits on scroll.
    const labels = [...container.querySelectorAll('text.hl-pf-label')].map(
      (el) => el.textContent
    )
    expect(labels).toEqual(['Claude', 'OpenAI', 'DeepSeek'])
    expect(container.querySelectorAll('rect.hl-pf-node')).toHaveLength(1)
    const ledger = container.querySelector('g.hl-pf-ledger')
    expect(ledger).not.toBeNull()
    expect(ledger?.querySelectorAll('rect')).toHaveLength(4)
    expect(ledger?.querySelectorAll('rect.hl-pf-ledger-new')).toHaveLength(1)
    setReducedMotion(true)
  })
})
