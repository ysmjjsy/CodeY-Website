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
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { useDataTable } from '../use-data-table'

/**
 * URL-driven column filters double as server-side filter state on manually
 * filtered tables (e.g. the my-channels "bound" toolbar filter has no data
 * column of its own). TanStack keys filter state by column id and errors in
 * dev for ids nothing backs, so the hook bridges every such id with a hidden
 * passthrough column — keeping the filter state intact and the toolbar
 * faceted chips functional.
 */

type Row = { id: number; status: string }

const data: Row[] = [{ id: 1, status: 'enabled' }]

const columns = [
  { accessorKey: 'id', header: 'ID' },
  { accessorKey: 'status', header: 'Status' },
] as never[]

describe('useDataTable server-side filter bridging', () => {
  it('bridges filter ids without a backing column instead of erroring', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const { result } = renderHook(() =>
      useDataTable({
        data,
        columns,
        manualFiltering: true,
        columnFilters: [
          { id: 'bound', value: ['bound'] },
          { id: 'status', value: ['enabled'] },
        ],
      })
    )

    const table = result.current.table
    const tableFilters = table.getState().columnFilters ?? []
    expect(tableFilters.map((filter) => filter.id)).toEqual(['bound', 'status'])
    expect(table.getColumn('bound')).toBeDefined()
    const noisyCalls = [...warn.mock.calls, ...error.mock.calls].filter(
      (args) => args.some((arg) => String(arg).includes('bound'))
    )
    expect(noisyCalls).toEqual([])

    warn.mockRestore()
    error.mockRestore()
  })

  it('never renders the bridged passthrough column as a visible column', () => {
    const { result } = renderHook(() =>
      useDataTable({
        data,
        columns,
        manualFiltering: true,
        columnFilters: [{ id: 'bound', value: ['bound'] }],
      })
    )

    const table = result.current.table
    expect(table.getState().columnVisibility?.bound).toBe(false)
    expect(
      table.getVisibleLeafColumns().map((column) => column.id)
    ).not.toContain('bound')
  })

  it('does not synthesize columns for ids real columns already back', () => {
    const { result } = renderHook(() =>
      useDataTable({
        data,
        columns,
        manualFiltering: true,
        columnFilters: [{ id: 'status', value: ['enabled'] }],
      })
    )

    const table = result.current.table
    expect(
      table.getAllLeafColumns().filter((column) => column.id === 'status')
    ).toHaveLength(1)
    expect(table.getState().columnVisibility?.status).not.toBe(false)
  })
})
