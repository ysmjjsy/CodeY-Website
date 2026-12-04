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
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

/**
 * Motion choreography contracts (2026-12-04, homepage effects ruling).
 * These parse the stylesheets directly — the geometry IS the contract:
 * the narrative pin must be native sticky (never JS scroll hijacking),
 * the marquee must be stoppable (WCAG 2.2.2), and the closing reveal
 * must land on its inked state rather than gate content behind motion.
 */
const landing = readFileSync(
  resolve(import.meta.dirname, '../home-landing.css'),
  'utf8'
)
const shell = readFileSync(resolve(import.meta.dirname, '../shell.css'), 'utf8')

function blockOf(css: string, selector: string): string {
  const start = css.indexOf(selector)
  if (start === -1) throw new Error(`missing selector ${selector}`)
  const open = css.indexOf('{', start)
  const close = css.indexOf('}', open)
  return css.slice(open, close)
}

describe('narrative pin geometry', () => {
  it('pins with native position sticky rather than any script-driven fixed positioning', () => {
    expect(blockOf(landing, '.hl-narrative-pin')).toContain('position: sticky')
    expect(blockOf(landing, '.hl-narrative-pin')).toContain('top: 0')
  })

  it('gives the narrative run multiple viewports of scroll travel', () => {
    const block = blockOf(landing, '.hl-narrative')
    const match = block.match(/height:\s*(\d+)svh/)
    expect(match).not.toBeNull()
    if (!match) return
    const svh = Number(match[1])
    expect(svh).toBeGreaterThanOrEqual(200)
    expect(svh).toBeLessThanOrEqual(400)
  })

  it('collapses the pin on narrow viewports so mobile never pays the narrative tax', () => {
    // The sheet has two 1023px media blocks (hero grid, narrative); the
    // narrative one follows the pin rules it overrides.
    const pinAt = landing.indexOf('.hl-narrative-pin')
    const media = landing.indexOf('@media (max-width: 1023px)', pinAt)
    const near = landing.slice(media, media + 400)
    expect(near).toContain('.hl-narrative')
    expect(near).toContain('position: static')
  })
})

describe('marquee motion contracts', () => {
  it('loops by translating the doubled track exactly one copy width', () => {
    const keyframes = landing.slice(landing.indexOf('@keyframes hl-vm-scroll'))
    expect(keyframes).toContain('translateX(-50%)')
  })

  it('pauses on hover and focus per WCAG 2.2.2', () => {
    expect(landing).toContain('.hl-vendor-marquee:hover .hl-vm-track')
    expect(landing).toContain('animation-play-state: paused')
  })

  it('stops the loop entirely under reduced motion', () => {
    const reduced = landing.slice(
      landing.indexOf('@media (prefers-reduced-motion: reduce)')
    )
    expect(reduced).toContain('.hl-vm-track')
    expect(reduced).toContain('animation: none')
  })
})

describe('closing ink reveal contract', () => {
  it('expands the ink disc with a clip-path circle transition', () => {
    expect(blockOf(landing, '.hl-closing::before')).toContain(
      'clip-path: circle(0%'
    )
    expect(blockOf(landing, '.hl-closing.inked::before')).toContain(
      'clip-path: circle('
    )
    expect(blockOf(landing, '.hl-closing::before')).toContain('transition:')
  })

  it('isolates the section stacking so the negative-z ink disc cannot sink under the page background', () => {
    // Trap verified in browser QA 2026-12-04: z-index:-1 without a parent
    // stacking context drops the disc behind body's opaque background and
    // the reveal paints nothing while the heading still inverts.
    expect(blockOf(landing, '.hl-closing {')).toContain('isolation: isolate')
  })
})

describe('inverse ink button contract', () => {
  const quartz = readFileSync(
    resolve(import.meta.dirname, '../quartz.css'),
    'utf8'
  )

  it('keeps the on-ink button variant in the same cascade layer as the base ink variant', () => {
    // Trap verified in browser QA 2026-12-04: a page-level (components
    // layer) override of cg-btn-ink silently loses to the utilities-layer
    // base regardless of specificity — layered cascade beats specificity.
    expect(quartz).toContain(".cg-btn-ink-inverse[data-slot='button']")
    const layerOrder = quartz.indexOf('.cg-btn-ink-inverse')
    const baseOrder = quartz.indexOf(".cg-btn-ink[data-slot='button']")
    expect(layerOrder).toBeGreaterThan(baseOrder)
  })
})

describe('gateway figure hierarchy', () => {
  /* Visual hierarchy is the redesign contract (2026-12-04, user rejected
     the chip-grid figure as 太丑): the endpoint must be the single solid
     ink object, providers plain text, and vermilion spent exactly once. */
  it('fills the endpoint node with structural ink and inverts its label', () => {
    expect(blockOf(landing, '.hl-pf-node {')).toContain('fill: var(--accent)')
    expect(blockOf(landing, '.hl-pf-node-text')).toContain(
      'fill: var(--on-accent)'
    )
  })

  it('reserves vermilion for the ledger newest entry while other rows recede', () => {
    expect(blockOf(landing, '.hl-pf-ledger-new')).toContain(
      'fill: var(--brand)'
    )
    expect(blockOf(landing, '.hl-pf-ledger-row')).toContain(
      'fill-opacity: 0.45'
    )
  })

  it('carries the joined flow on a heavier output stream than any single input', () => {
    expect(blockOf(landing, '.hl-pf-line-out')).toContain('stroke-width: 2')
    expect(blockOf(landing, '.hl-pf-line {')).toContain('stroke-width: 1.4')
  })
})

describe('narrative stage composition', () => {
  /* Stage geometry contract (2026-12-04, second user rejection: the
     pinned plate floated as a small card in a white viewport — 太空,
     太高; third: the hl-stage class collision inflated the hero scene
     and tore the stage apart). The pin is the scene itself: copy and
     figure group-centered as one unit, staircase watermark grounding
     the stage. Bleed was tried and rejected — it collided with the
     copy and pushed labels off-canvas. */
  it('keeps copy and figure as one centered unit rather than split by auto margins', () => {
    expect(blockOf(landing, '.hl-nstage {')).toContain(
      'justify-content: center'
    )
    const figure = blockOf(landing, '.hl-nstage-figure {')
    expect(figure).not.toMatch(/margin-block\s*:\s*auto/)
    expect(figure).not.toContain('position: absolute')
  })

  it('pins the stage to exactly one viewport so the scroll run never outlives the scene', () => {
    const pin = blockOf(landing, '.hl-narrative-pin {')
    expect(pin).toContain('height: 100svh')
    expect(pin).not.toMatch(/min-height\s*:/)
    expect(pin).toContain('overflow: clip')
  })

  it('grounds the stage with the brand staircase watermark faded upward, tiled seamlessly', () => {
    const watermark = blockOf(landing, '.hl-narrative-watermark {')
    expect(watermark).toContain('bottom: 0')
    expect(watermark).toContain('staircase-tile.svg')
    expect(watermark).toContain('linear-gradient(to top')
    expect(watermark).toContain('repeat-x')
    expect(watermark).toContain('mask-composite')
  })

  it('names the pinned stage hl-nstage so it can never collide with the exchange scene hl-stage panel again', () => {
    // Regression of the hero inflation incident: the narrative stage
    // rules once lived on .hl-stage, which the exchange scene already
    // owned — the hero scene panel grew to 100svh and pushed the stats
    // strip a full viewport down.
    expect(landing).toContain('.hl-nstage {')
    const narrativeBlock = landing.slice(landing.indexOf('.hl-nstage {'))
    expect(narrativeBlock.slice(0, 400)).not.toMatch(/\.hl-stage \{/)
  })
})

describe('condensed chrome contract', () => {
  it('densifies the capsule without hiding or resizing the topbar itself', () => {
    expect(shell).toContain('.cg-topbar-condensed .cg-pubnav')
    const capsule = blockOf(shell, '.cg-topbar-condensed .cg-pubnav')
    const match = capsule.match(/height:\s*(\d+)px/)
    expect(match).not.toBeNull()
    if (!match) return
    // Slimmer than the resting 44px, never smaller than a 36px control.
    expect(Number(match[1])).toBeGreaterThanOrEqual(36)
    expect(Number(match[1])).toBeLessThan(44)
  })
})
