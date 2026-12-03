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
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ChartTabs } from '@/components/chart-tabs'

function renderChart(labels?: string[]) {
  const cols = labels ?? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  return render(
    <ChartTabs
      labels={cols}
      values={[10, 30, 20, 50, 40]}
      meta={['a', 'b', 'c', 'd', 'e']}
      headers={['Date', 'Usage', 'Models']}
      formatValue={(v) => `${v}k`}
      title='Usage statistics'
      viewLabels={{ bar: 'Bars', trend: 'Trend', table: 'Table' }}
      panelLabel='Usage statistics'
      segmentLabel='Chart view'
    />
  )
}

describe('chart-tabs', () => {
  it('renders one bar column per label with bars as the default view', () => {
    const { container } = renderChart()
    expect(container.querySelectorAll('.cg-ct-col')).toHaveLength(5)
    expect(container.querySelector('.cg-ct-card')).toHaveAttribute(
      'data-view',
      'bar'
    )
  })

  it('the transposed table is newest-first with the third meta column', async () => {
    const user = userEvent.setup()
    const { container } = renderChart()
    await user.click(screen.getByRole('tab', { name: 'Table' }))

    const rows = [...container.querySelectorAll('.cg-ct-row')]
    expect(rows).toHaveLength(5)
    // Newest first: the last label leads
    expect(rows[0].querySelector('b')?.textContent).toBe('Fri')
    expect(rows[0].querySelector('.cg-ct-v')?.textContent).toBe('40k')
    expect(rows[0].querySelector('.cg-ct-m')?.textContent).toBe('e')
    expect(rows[4].querySelector('b')?.textContent).toBe('Mon')
  })

  it('the table carries ARIA table roles and is inert in non-table views', async () => {
    const user = userEvent.setup()
    const { container } = renderChart()
    const table = container.querySelector('.cg-ct-table')
    expect(table).toHaveAttribute('role', 'table')
    expect(table).toHaveAttribute('inert')
    expect(container.querySelectorAll('[role="columnheader"]')).toHaveLength(3)
    expect(container.querySelectorAll('[role="rowheader"]')).toHaveLength(5)

    await user.click(screen.getByRole('tab', { name: 'Table' }))
    expect(table).not.toHaveAttribute('inert')
  })

  it('only the active tab is in the tab sequence; arrow keys move and select', async () => {
    const user = userEvent.setup()
    renderChart()
    const bars = screen.getByRole('tab', { name: 'Bars' })
    const trend = screen.getByRole('tab', { name: 'Trend' })
    const table = screen.getByRole('tab', { name: 'Table' })

    expect(bars).toHaveAttribute('aria-selected', 'true')
    expect(bars.tabIndex).toBe(0)
    expect(trend.tabIndex).toBe(-1)
    expect(table.tabIndex).toBe(-1)

    bars.focus()
    await user.keyboard('{ArrowRight}')
    expect(trend).toHaveFocus()
    expect(trend).toHaveAttribute('aria-selected', 'true')
    expect(trend.tabIndex).toBe(0)
    expect(bars.tabIndex).toBe(-1)

    await user.keyboard('{ArrowRight}{ArrowRight}')
    // Wraps around to Bars
    expect(bars).toHaveFocus()
    expect(bars).toHaveAttribute('aria-selected', 'true')
  })

  it('the shared tabpanel accessible name follows the active view', async () => {
    const user = userEvent.setup()
    renderChart()
    const panel = screen.getByRole('tabpanel')
    expect(panel).toHaveAccessibleName('Usage statistics · Bars')

    await user.click(screen.getByRole('tab', { name: 'Trend' }))
    expect(panel).toHaveAccessibleName('Usage statistics · Trend')
  })

  it('x-axis ticks thin out beyond ten columns', () => {
    const labels = Array.from({ length: 29 }, (_, i) => `D${i + 1}`)
    const { container } = render(
      <ChartTabs
        labels={labels}
        values={labels.map((_, i) => i)}
        headers={['Date', 'Usage', 'Models']}
        formatValue={(v) => `${v}k`}
        title='Usage statistics'
        viewLabels={{ bar: 'Bars', trend: 'Trend', table: 'Table' }}
        panelLabel='Usage statistics'
        segmentLabel='Chart view'
      />
    )
    const ticks = [...container.querySelectorAll('.cg-ct-x-axis span')].filter(
      (span) => span.textContent !== ''
    )
    // One in five survives, plus the final tick — far fewer than 29
    expect(ticks.length).toBeLessThanOrEqual(8)
    expect(ticks.length).toBeGreaterThanOrEqual(5)
  })
})
