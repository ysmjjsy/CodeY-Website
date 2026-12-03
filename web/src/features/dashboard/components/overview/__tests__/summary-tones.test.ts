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
import { expect, test } from 'vitest'

import { summaryCardTone } from '../../../hooks/use-dashboard-config'

test('money metrics wear the brand hue rather than a positional rainbow', () => {
  expect(summaryCardTone('todayUsage')).toBe('accent-1')
  expect(summaryCardTone('usage')).toBe('accent-1')
})

test('quantity metrics wear the chart quantity hue so indigo never appears', () => {
  expect(summaryCardTone('requests')).toBe('accent-2')
  expect(summaryCardTone('unknown-future-key')).toBe('accent-2')
})
