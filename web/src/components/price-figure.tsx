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
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export interface PriceFigureItem {
  /** What the amount buys, e.g. "Input" or "Credit". */
  label: string
  /** Already formatted amount, including its currency symbol. */
  amount: ReactNode
  /** Unit the amount is quoted in, e.g. "1M tokens" or "request". */
  unit?: ReactNode
  /** Extra context, e.g. "60% of the platform price". */
  note?: ReactNode
}

interface PriceFigureProps {
  items: PriceFigureItem[]
  /** Shared context for every item, e.g. "Current period price". */
  caption?: ReactNode
  /** "row" reads as a table cell; "stack" reads as a card price block. */
  layout?: 'row' | 'stack'
  /** "end" right-aligns the amount, for ledger columns. */
  align?: 'start' | 'end'
  /**
   * The column already names the price, so the item label only shows where
   * that column heading is hidden.
   */
  'data-labeled'?: boolean
  className?: string
}

/**
 * One price, said the same way everywhere: the amount, the unit it is quoted
 * in, and what the money buys. Callers format the amount; this only lays it out.
 */
export function PriceFigure(props: PriceFigureProps) {
  const layout = props.layout ?? 'row'
  const align = props.align ?? 'start'

  return (
    <div
      data-labeled={props['data-labeled'] ? '' : undefined}
      className={cn(
        'group/price flex min-w-0 flex-col gap-1',
        align === 'end' && 'items-end text-right',
        props.className
      )}
    >
      <div
        className={cn(
          layout === 'stack'
            ? 'flex flex-col gap-2'
            : 'flex flex-wrap items-baseline gap-x-4 gap-y-1'
        )}
      >
        {props.items.map((item) => (
          <div
            key={item.label}
            className={cn(
              'flex min-w-0 flex-col gap-0.5',
              align === 'end' && 'items-end'
            )}
          >
            <span className='text-muted-foreground text-xs leading-none group-data-[labeled]/price:max-[850px]:sr-only'>
              {item.label}
            </span>
            <span className='flex flex-wrap items-baseline gap-x-1 font-mono text-sm font-semibold tabular-nums'>
              <span className='min-w-0 break-words whitespace-normal'>
                {item.amount}
              </span>
              {item.unit != null && item.unit !== '' && (
                <span className='text-muted-foreground text-xs font-normal whitespace-nowrap'>
                  / {item.unit}
                </span>
              )}
            </span>
            {item.note != null && item.note !== '' && (
              <span className='text-brand-accent-strong text-xs leading-snug'>
                {item.note}
              </span>
            )}
          </div>
        ))}
      </div>
      {props.caption != null && props.caption !== '' && (
        <p className='text-muted-foreground text-xs leading-snug break-words whitespace-normal'>
          {props.caption}
        </p>
      )}
    </div>
  )
}
