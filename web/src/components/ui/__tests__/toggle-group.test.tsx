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
import { expect, test } from 'vitest'

import { ToggleGroup, ToggleGroupItem } from '../toggle-group'

test('the segmented container is a capsule so it matches pill buttons', () => {
  render(
    <ToggleGroup aria-label='Price mode'>
      <ToggleGroupItem value='a'>A</ToggleGroupItem>
      <ToggleGroupItem value='b'>B</ToggleGroupItem>
    </ToggleGroup>
  )
  expect(screen.getByRole('group', { name: 'Price mode' }).className).toContain(
    'rounded-full'
  )
})

test('fused horizontal end items cap the capsule with full radii', () => {
  render(
    <ToggleGroup aria-label='Price mode'>
      <ToggleGroupItem value='a'>A</ToggleGroupItem>
      <ToggleGroupItem value='b'>B</ToggleGroupItem>
    </ToggleGroup>
  )
  const first = screen.getByRole('button', { name: 'A' })
  expect(first.className).toContain('first:rounded-l-full')
  expect(first.className).not.toContain('first:rounded-l-lg')
  const last = screen.getByRole('button', { name: 'B' })
  expect(last.className).toContain('last:rounded-r-full')
})
