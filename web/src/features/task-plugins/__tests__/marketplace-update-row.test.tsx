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
 * Semantic-token contract for marketplace update rows: outcomes use the
 * success/warning status tokens, never raw Tailwind palette colors that
 * break with the theme.
 */
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'

import {
  MarketplaceUpdateRow,
  type UpdateResult,
} from '../components/marketplace-update-row'
import type { MarketplaceUpdate } from '../lib/marketplace'

const update: MarketplaceUpdate = {
  plugin: {
    key: 'weather',
    name: 'Weather',
    latest: '2',
    task: true,
    versions: [
      { version: '1', path: 'weather/1.js' },
      { version: '2', path: 'weather/2.js' },
    ],
  } as MarketplaceUpdate['plugin'],
  installed: {
    meta: {
      key: 'weather',
      name: 'Weather',
      version: '1',
      apiVersion: 1,
      author: { name: 'test' },
      models: null,
      fetchMode: 'per_task',
    },
    enabled: true,
    active: true,
    has_icon: false,
    source_hash: 'a'.repeat(64),
    source: 'override',
    runtime_status: 'registered',
    remark: '',
    in_flight_count: 0,
    channel_count: 0,
  } as MarketplaceUpdate['installed'],
  target: { version: '2', path: 'weather/2.js' } as MarketplaceUpdate['target'],
}

function renderRow(result: UpdateResult | undefined) {
  return render(
    <ul>
      <MarketplaceUpdateRow
        item={update}
        result={result}
        current={false}
        busy={false}
        onReview={vi.fn()}
      />
    </ul>
  )
}

test('a successful update uses the success status token, not raw palette colors', () => {
  renderRow({ status: 'updated', issues: undefined })

  const outcome = screen.getByText('Updated successfully')
  expect(outcome).toHaveClass('text-success-strong')
  expect(outcome.className).not.toMatch(/emerald|green-[0-9]/)
})

test('pricing issues after an update use the warning status token, not raw palette colors', () => {
  const { container } = renderRow({
    status: 'updated',
    issues: [
      {
        model_name: 'gpt-4o',
        plugin_key: 'weather',
        plugin_name: 'Weather',
        reason: 'unconfigured',
      },
    ],
  })

  const issuesText = screen.getByText('Prices of these models need attention:')
  expect(issuesText.closest('.text-warning-strong')).not.toBeNull()
  expect(container.querySelectorAll('[class*="amber"]')).toHaveLength(0)
})
