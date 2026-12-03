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
import { describe, expect, it } from 'vitest'

import { Button } from '../button'
import { DropdownMenu, DropdownMenuTrigger } from '../dropdown-menu'
import { Tooltip, TooltipProvider, TooltipTrigger } from '../tooltip'

/**
 * Trigger primitives (tooltip/dropdown/…) compose a Button through the
 * `render` prop and forward their own data-slot onto it. The composed element
 * is visually the button, so it must keep the button skin markers —
 * [data-slot='button'] drives the console capsule radius and ink recolor.
 */

describe('button skin markers under trigger composition', () => {
  it('keeps data-slot=button when composed as a tooltip trigger', () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger render={<Button variant='default'>Save</Button>} />
        </Tooltip>
      </TooltipProvider>
    )

    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveAttribute('data-slot', 'button')
  })

  it('keeps data-slot=button when composed as a dropdown menu trigger', () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant='default'>Open</Button>} />
      </DropdownMenu>
    )

    const button = screen.getByRole('button', { name: 'Open' })
    expect(button).toHaveAttribute('data-slot', 'button')
  })

  it('exposes the visual variant through data-variant under composition', () => {
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger render={<Button variant='ghost'>Ghost</Button>} />
        </Tooltip>
      </TooltipProvider>
    )

    expect(screen.getByRole('button', { name: 'Ghost' })).toHaveAttribute(
      'data-variant',
      'ghost'
    )
  })

  it('normalizes even authored data-slot overrides back to the button marker', () => {
    render(
      <Button data-slot='sidebar-trigger' variant='ghost'>
        Toggle
      </Button>
    )

    // Feature identity lives on dedicated attributes (data-sidebar=trigger);
    // data-slot is the skin hook and must stay truthful about what renders.
    expect(screen.getByRole('button', { name: 'Toggle' })).toHaveAttribute(
      'data-slot',
      'button'
    )
  })
})
