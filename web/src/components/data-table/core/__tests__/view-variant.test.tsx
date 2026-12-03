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
import { describe, expect, it } from 'vitest'

import { DataTableView, type DataTableViewProps } from '../data-table-view'

/**
 * The soft-tray spec contract: small lists float as row-cards inside the
 * tray, larger datasets stay continuous, and every cell carries its column
 * label as a data-th attribute so the narrow-container card conversion can
 * label fields without the hidden header.
 */

type Row = { id: number; name: string }

function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `row ${i + 1}`,
  }))
}

const columns: ColumnDef<Row, unknown>[] = [
  { accessorKey: 'id', header: 'ID' },
  {
    accessorKey: 'name',
    header: 'Name',
    meta: { label: 'Short name', mobileHidden: false },
  },
]

function Fixture(
  props: Omit<DataTableViewProps<Row>, 'table' | 'rows'> & { rows: Row[] }
) {
  const { rows, ...viewProps } = props
  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })
  return <DataTableView {...viewProps} table={table} />
}

describe('the soft-tray table variant', () => {
  it('floats small lists as row-cards inside the tray', () => {
    render(<Fixture rows={makeRows(3)} />)

    expect(
      document.querySelector('[data-slot="data-table-view"]')
    ).toHaveAttribute('data-table-variant', 'row-cards')
  })

  it('keeps larger datasets continuous', () => {
    render(<Fixture rows={makeRows(11)} />)

    expect(
      document.querySelector('[data-slot="data-table-view"]')
    ).toHaveAttribute('data-table-variant', 'continuous')
  })

  it('honors an explicit variant over the row count', () => {
    render(<Fixture rows={makeRows(3)} variant='continuous' />)

    expect(
      document.querySelector('[data-slot="data-table-view"]')
    ).toHaveAttribute('data-table-variant', 'continuous')
  })

  it('labels every cell with its column label for the card conversion', () => {
    render(<Fixture rows={makeRows(2)} />)

    const cells = document.querySelectorAll('[data-slot="table-cell"]')
    expect(cells.length).toBeGreaterThan(0)
    for (const cell of cells) {
      expect(cell).toHaveAttribute('data-th')
    }
    // meta.label wins over the header string so dense headers can stay terse
    expect(document.querySelector('td[data-column-id="name"]')).toHaveAttribute(
      'data-th',
      'Short name'
    )
    expect(document.querySelector('td[data-column-id="id"]')).toHaveAttribute(
      'data-th',
      'ID'
    )
  })

  it('marks mobile-hidden columns for the card conversion', () => {
    const hiddenColumns: ColumnDef<Row, unknown>[] = [
      { accessorKey: 'id', header: 'ID', meta: { mobileHidden: true } },
      { accessorKey: 'name', header: 'Name' },
    ]
    function HiddenFixture() {
      const table = useReactTable({
        data: makeRows(1),
        columns: hiddenColumns,
        getCoreRowModel: getCoreRowModel(),
      })
      return <DataTableView table={table} />
    }
    render(<HiddenFixture />)

    expect(document.querySelector('td[data-column-id="id"]')).toHaveAttribute(
      'data-mobile-hidden',
      'true'
    )
    expect(
      document.querySelector('td[data-column-id="name"]')
    ).not.toHaveAttribute('data-mobile-hidden')
  })
})
