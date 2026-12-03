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
 * Section rhythm ruling (2026-12-03): the homepage's editorial whitespace
 * between two sections is the SUM of the bottom padding of one section and
 * the top padding of the next — 2 × padding-block. At --s-20 (80px) the gap
 * was 160px-plus and read as a blank canyon rather than breathing room; the
 * ruling caps it at 80–120px of combined whitespace.
 */
const quartz = readFileSync(
  resolve(import.meta.dirname, '../quartz.css'),
  'utf8'
)
const tokens = readFileSync(
  resolve(import.meta.dirname, '../tokens.css'),
  'utf8'
)

function tokenPx(name: string): number {
  const match = tokens.match(new RegExp(`${name}:\\s*(\\d+)px`))
  if (!match) throw new Error(`missing spacing token ${name}`)
  return Number(match[1])
}

function sectionPaddingPx(css: string): number {
  const start = css.indexOf('.cg-pub-section')
  const open = css.indexOf('{', start)
  const close = css.indexOf('}', open)
  const block = css.slice(open, close)
  const match = block.match(/padding-block:\s*var\((--s-\d+)\)/)
  if (!match) throw new Error('cg-pub-section padding is not a spacing token')
  return tokenPx(match[1])
}

describe('homepage section whitespace ruling', () => {
  it('keeps the mobile combined whitespace at or below 120px', () => {
    const padding = sectionPaddingPx(quartz)
    expect(padding * 2).toBeLessThanOrEqual(120)
  })

  it('keeps the mobile combined whitespace at or above 80px so sections still breathe', () => {
    const padding = sectionPaddingPx(quartz)
    expect(padding * 2).toBeGreaterThanOrEqual(80)
  })

  it('widens no further than 120px combined at the desktop breakpoint', () => {
    const md = quartz.indexOf('@media (min-width: 768px)')
    const desktopBlock = quartz.slice(md, md + 300)
    const match = desktopBlock.match(/padding-block:\s*var\((--s-\d+)\)/)
    expect(match).not.toBeNull()
    if (!match) return
    expect(tokenPx(match[1]) * 2).toBeLessThanOrEqual(120)
  })
})
