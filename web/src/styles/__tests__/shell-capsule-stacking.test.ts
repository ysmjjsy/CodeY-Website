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
 * The public capsule nav renders as an absolutely-positioned overlay that
 * precedes the header's content row in the DOM. Both are positioned elements
 * at the same stacking level, so the row paints on top in DOM order — and its
 * container plus flex-1 spacer cover the capsule's hit area. Without a
 * z-index on the wrap the capsule is visible but dead: every click lands on
 * the inert row. This is the regression a user hit after the shell rewrite.
 *
 * jsdom cannot hit-test paint order, so this file pins the three parts of
 * the layering contract that the hit-test outcome depends on.
 */
const css = readFileSync(resolve(import.meta.dirname, '../shell.css'), 'utf8')

function ruleBlock(selector: string): string {
  const start = css.indexOf(selector)
  if (start === -1) return ''
  const open = css.indexOf('{', start)
  const close = css.indexOf('}', open)
  return css.slice(open, close)
}

describe('capsule nav stacking contract', () => {
  it('raises the nav wrap above the header content row with z-index', () => {
    const wrap = ruleBlock('.cg-pubnav-wrap')
    expect(wrap).toMatch(/z-index\s*:/)
    // The raise only means anything while the wrap is a positioned element;
    // z-index on a static box is ignored and the bug comes back.
    expect(wrap).toMatch(/position\s*:\s*absolute/)
  })

  it('keeps the wrap click-transparent so the brand and buttons beneath still work', () => {
    const wrap = ruleBlock('.cg-pubnav-wrap')
    expect(wrap).toMatch(/pointer-events\s*:\s*none/)
  })

  it('re-enables clicks on the capsule itself', () => {
    const capsule = ruleBlock('.cg-pubnav {')
    expect(capsule).toMatch(/pointer-events\s*:\s*auto/)
  })
})
