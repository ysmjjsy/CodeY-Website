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

import { UsageHeat } from '@/components/usage-heat'

function renderHeat(series?: number[]) {
  const values = series ?? Array.from({ length: 112 }, (_, i) => (i % 9) * 10)
  return render(
    <UsageHeat
      series={values}
      formatValue={(v) => `${v} units`}
      idleDetail='Select a cell to read a day'
      legendLess='Less'
      legendMore='More'
      ariaLabel='Usage heat'
      dimAriaLabel='Heat dimension'
    />
  )
}

describe('usage-heat', () => {
  it('renders exactly weeks*7 day cells plus invisible alignment spacers', () => {
    const { container } = renderHeat()
    const cells = container.querySelectorAll('button.cg-uh-cell')
    expect(cells).toHaveLength(112)
    const spacers = container.querySelectorAll('.cg-uh-spacer')
    // Lead + trail align the grid to whole Monday-first weeks: total cells
    // plus spacers must be a multiple of 7
    expect((112 + spacers.length) % 7).toBe(0)
    spacers.forEach((spacer) =>
      expect(spacer).toHaveAttribute('aria-hidden', 'true')
    )
  })

  it('every cell carries its tip as the accessible name', () => {
    const { container } = renderHeat()
    const cells = container.querySelectorAll('button.cg-uh-cell')
    cells.forEach((cell) => {
      expect(cell.getAttribute('aria-label')).toBeTruthy()
      expect(cell.getAttribute('aria-label')).toContain('units')
    })
  })

  it('clicking a cell selects it and reads the value in the aria-live detail line', async () => {
    const user = userEvent.setup()
    const { container } = renderHeat()
    const first = container.querySelector<HTMLElement>('button.cg-uh-cell')
    if (!first) throw new Error('expected heat cells to render')

    await user.click(first)
    expect(first).toHaveAttribute('aria-pressed', 'true')
    const detail = container.querySelector('.cg-uh-detail')
    expect(detail?.textContent).toBe(first.getAttribute('aria-label'))

    await user.click(first)
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(detail?.textContent).toBe('Select a cell to read a day')
  })

  it('near-zero days stay lv0 while real values take rank levels', () => {
    const series = Array.from({ length: 112 }, () => 0)
    series[100] = 500
    series[101] = 400
    const { container } = renderHeat(series)
    const cells = [...container.querySelectorAll('button.cg-uh-cell')]
    // Zero-ratio cells never take a level
    expect(cells[0].className).not.toMatch(/lv[1-4]/)
    // The two hot cells do
    expect(cells[100].className).toMatch(/lv[1-4]/)
    expect(cells[101].className).toMatch(/lv[1-4]/)
  })

  it('switching the dimension clears the selection and repaints tips', async () => {
    const user = userEvent.setup()
    const { container } = renderHeat()
    const first = container.querySelector<HTMLElement>('button.cg-uh-cell')
    if (!first) throw new Error('expected heat cells to render')
    await user.click(first)
    expect(first).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Weekly' }))
    expect(first).toHaveAttribute('aria-pressed', 'false')
    // Weekly tips describe the week, not the day
    expect(first.getAttribute('aria-label')).toMatch(/week/i)
  })
})
