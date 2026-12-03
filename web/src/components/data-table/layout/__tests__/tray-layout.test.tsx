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
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DataTablePage } from '../data-table-page'

type Row = { id: number; name: string }

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'id', header: 'ID' },
  { accessorKey: 'name', header: 'Name' },
]

const rows: Row[] = [
  { id: 1, name: 'alpha' },
  { id: 2, name: 'beta' },
]

function setDesktopViewport() {
  const original = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    ...original(query),
    matches: false,
  }))
}

function Fixture(props: { variant?: 'continuous' | 'row-cards' | 'auto' }) {
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })
  return (
    <DataTablePage
      table={table}
      columns={columns}
      isLoading={false}
      toolbarProps={null}
      variant={props.variant}
    />
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('data table page tray layout', () => {
  it('shrink-wraps sparse tables instead of stretching the tray to the viewport bottom', () => {
    setDesktopViewport()
    render(<Fixture />)

    const tray = document.querySelector('[data-slot="data-table-view"]')
    expect(tray).not.toBeNull()
    // The dense-page clamp stays (min-h-0) so long tables scroll inside the
    // split scroller, but flex-1 must not force the tray to consume leftover
    // page height when the rows end early.
    expect(tray?.className).toContain('min-h-0')
    expect(tray?.className).not.toContain('flex-1')
  })

  it('threads the explicit soft-tray variant to the desktop table view', () => {
    setDesktopViewport()
    render(<Fixture variant='continuous' />)

    // Two rows would infer row-cards under the auto count rule; the explicit
    // dense-table variant must win so inventory tables never flip to cards
    // on a short page.
    expect(
      document.querySelector('[data-slot="data-table-view"]')
    ).toHaveAttribute('data-table-variant', 'continuous')
  })
})
