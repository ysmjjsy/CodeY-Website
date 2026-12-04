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
 * Topbar clearance ruling (2026-12-04): the fixed topbar overlaps the page
 * beneath it, so the public shell pays the bar's height ONCE at the root —
 * page bodies never compensate individually. Before this ruling every
 * public page invented its own clearance (the default container's pt-20,
 * legal pages' pt-24/28) and the cg-pub pages (home, market, rankings,
 * catalog, about) paid nothing at all: first content rendered jammed under
 * or visually behind the bar, worst on mobile where the bar grows to 56px
 * and nothing accounted for it.
 */
const shell = readFileSync(resolve(import.meta.dirname, '../shell.css'), 'utf8')
const theme = readFileSync(resolve(import.meta.dirname, '../theme.css'), 'utf8')
const landing = readFileSync(
  resolve(import.meta.dirname, '../home-landing.css'),
  'utf8'
)
const publicLayout = readFileSync(
  resolve(
    import.meta.dirname,
    '../../components/layout/components/public-layout.tsx'
  ),
  'utf8'
)

function blockOf(css: string, selector: string): string {
  const start = css.indexOf(selector)
  if (start === -1) throw new Error(`missing selector ${selector}`)
  const open = css.indexOf('{', start)
  const close = css.indexOf('}', open)
  return css.slice(open, close)
}

describe('public shell topbar clearance', () => {
  it('pays the bar height once at the shell root, keyed to the shared token', () => {
    const block = blockOf(shell, '.cg-public-shell {')
    expect(block).toContain('padding-top: var(--app-header-height)')
  })

  it('defines the mobile bar compression unlayered in theme.css beside the base token', () => {
    // Double trap, verified live 2026-12-04: (1) scoping the override to
    // .codey-console/.codey-public missed the homepage, whose public
    // wrapper carries no .codey-public; (2) moving it into shell.css's
    // @layer utilities as :root silently lost to theme.css's UNLAYERED
    // :root base definition — layered cascade beats source order, so the
    // override never applied at any width. The token and its compression
    // must live together, unlayered, in theme.css.
    const media = theme.indexOf('@media (max-width: 767px)')
    expect(media).toBeGreaterThan(-1)
    const near = theme.slice(media, media + 200)
    expect(near).toContain(':root')
    expect(near).toContain('--app-header-height: 3.5rem')
    expect(theme).toContain('--app-header-height: 3.25rem')
    // Equal-specificity unlayered custom properties resolve by source
    // order: an override written BEFORE the base is dead at every width.
    expect(theme.indexOf('--app-header-height: 3.5rem')).toBeGreaterThan(
      theme.indexOf('--app-header-height: 3.25rem')
    )
    // And shell.css must not try to re-own the token from inside a layer.
    expect(shell).not.toContain('--app-header-height: 3.5rem')
  })

  it('keeps in-page anchors clear of the fixed bar when scrolled to', () => {
    const block = blockOf(shell, '.cg-public-shell [id]')
    expect(block).toContain('scroll-margin-top')
    expect(block).toContain('var(--app-header-height)')
  })

  it('wires the clearance class onto both public wrapper variants', () => {
    // The homepage branch and the default branch must both carry it —
    // dropping either one silently re-opens the overlap on those pages.
    const occurrences = publicLayout.split('cg-public-shell').length - 1
    expect(occurrences).toBeGreaterThanOrEqual(2)
  })

  it('leaves no hand-rolled top compensation in the default main container', () => {
    // pt-20 was the old per-page compensation; with the shell paying the
    // bar height, keeping it would double the gap.
    const main = publicLayout.slice(publicLayout.indexOf('<main'))
    expect(main.slice(0, 200)).not.toContain('pt-')
  })
})

describe('hero first-screen frame against the bar', () => {
  it('subtracts the token rather than a hardcoded bar height', () => {
    // The bar compresses to 56px under 768px; a literal 52px here left the
    // mobile frame 4px short and, worse, documented the wrong invariant.
    expect(landing).toContain(
      'calc(min(76svh, 860px) - var(--app-header-height))'
    )
    expect(blockOf(landing, '.hl-hero {')).not.toContain('- 52px')
  })
})
