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
import { fireEvent, render, screen } from '@testing-library/react'
import { prefersReducedMotion } from 'motion-dom'
import { useRef } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import { useTouchRipple } from '@/hooks/use-touch-ripple'

// motion v14 resolves reduced motion ONCE into a module-global state
// object (initPrefersReducedMotion); useReducedMotion then only mirrors
// prefersReducedMotion.current at mount. matchMedia mocks after the first
// init can never reach it, so the tests drive the documented state seam
// directly — the same object the media listener would write.
function setReducedMotion(reduced: boolean) {
  prefersReducedMotion.current = reduced
}

afterEach(() => {
  prefersReducedMotion.current = false
})

function RippleRow() {
  const ref = useRef<HTMLDivElement>(null)
  useTouchRipple(ref)
  return (
    <div ref={ref} data-testid='row' style={{ width: 200, height: 40 }}>
      row content
    </div>
  )
}

describe('useTouchRipple', () => {
  it('the host gets the ripple-host skin class while mounted', () => {
    const { unmount } = render(<RippleRow />)
    const row = screen.getByTestId('row')
    expect(row).toHaveClass('cg-ripple-host')
    unmount()
    expect(row).not.toHaveClass('cg-ripple-host')
  })

  it('pointerdown paints exactly one ripple inside the host', () => {
    render(<RippleRow />)
    const row = screen.getByTestId('row')
    fireEvent.pointerDown(row, { button: 0, clientX: 10, clientY: 10 })
    expect(row.querySelectorAll('.cg-ripple')).toHaveLength(1)
  })

  it('a press during an active ripple does not stack a second one', () => {
    render(<RippleRow />)
    const row = screen.getByTestId('row')
    fireEvent.pointerDown(row, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerDown(row, { button: 0, clientX: 100, clientY: 20 })
    fireEvent.pointerDown(row, { button: 0, clientX: 190, clientY: 30 })
    expect(row.querySelectorAll('.cg-ripple')).toHaveLength(1)
  })

  it('non-primary buttons never ripple', () => {
    render(<RippleRow />)
    const row = screen.getByTestId('row')
    fireEvent.pointerDown(row, { button: 2, clientX: 10, clientY: 10 })
    expect(row.querySelectorAll('.cg-ripple')).toHaveLength(0)
  })

  it('keyboard activation (click with detail 0) ripples from the center', () => {
    render(<RippleRow />)
    const row = screen.getByTestId('row')
    fireEvent.click(row, { detail: 0 })
    expect(row.querySelectorAll('.cg-ripple')).toHaveLength(1)
  })

  it('a mouse click (detail > 0) does not double-ripple after pointerdown', () => {
    render(<RippleRow />)
    const row = screen.getByTestId('row')
    fireEvent.pointerDown(row, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.click(row, { detail: 1 })
    expect(row.querySelectorAll('.cg-ripple')).toHaveLength(1)
  })

  it('reduced motion paints no ripple at all', () => {
    setReducedMotion(true)
    render(<RippleRow />)
    const row = screen.getByTestId('row')
    fireEvent.pointerDown(row, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.click(row, { detail: 0 })
    expect(row.querySelectorAll('.cg-ripple')).toHaveLength(0)
  })
})
