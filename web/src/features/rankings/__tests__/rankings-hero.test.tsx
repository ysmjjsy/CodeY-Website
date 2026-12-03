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
/*
 * Rankings public-density contract: the hero keeps the quiet kicker
 * (brand hue is a conversion signal and this page carries none), the
 * clamped display title, and the period tablist as its only control.
 */
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'

import { RankingsHero } from '../components/rankings-hero'

test('the rankings hero keeps the quiet public kicker and display title', () => {
  render(<RankingsHero period='week' onPeriodChange={vi.fn()} />)

  expect(screen.getByText('Usage')).toHaveClass(
    'cg-pub-kicker',
    'cg-pub-kicker-quiet'
  )
  expect(
    screen.getByRole('heading', { level: 1, name: 'Rankings' })
  ).toHaveClass('cg-pub-display')
})

test('the period tabs expose tab semantics and report the selection', async () => {
  const user = userEvent.setup()
  const onPeriodChange = vi.fn()
  render(<RankingsHero period='week' onPeriodChange={onPeriodChange} />)

  const tabs = screen.getAllByRole('tab')
  expect(tabs).toHaveLength(4)
  expect(screen.getByRole('tab', { name: 'Week' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  expect(screen.getByRole('tab', { name: 'Today' })).toHaveAttribute(
    'aria-selected',
    'false'
  )

  await user.click(screen.getByRole('tab', { name: 'Month' }))
  expect(onPeriodChange).toHaveBeenCalledWith('month')
})
