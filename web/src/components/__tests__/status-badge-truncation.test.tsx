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

import { StatusBadge } from '../status-badge'

test('by default the label truncates so arbitrary long copy can ellipsize', () => {
  render(
    <StatusBadge label='A very long status explanation' copyable={false} />
  )
  const label = screen.getByText('A very long status explanation')
  expect(label.className).toContain('truncate')
})

test('with truncate disabled the label stays whole so short fixed vocabularies never ellipsize', () => {
  render(<StatusBadge label='Enabled' copyable={false} truncate={false} />)
  const label = screen.getByText('Enabled')
  expect(label.className).not.toContain('truncate')
  expect(label.className).not.toContain('min-w-0')
})
