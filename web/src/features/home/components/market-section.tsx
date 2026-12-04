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
 * 首页内嵌市场 — the pre-redesign market section's full interaction
 * restored (the homepage is itself an entry, accepting the overlap with
 * /pricing): vendor filter chips driven by the live vendor list, elastic
 * search, rows that open the quote dialog. Rows are the whole catalog,
 * capped at six with the preview caption; narrow endpoints degrade the
 * table to card rows with data-th labels.
 */
import { Link } from '@tanstack/react-router'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ElasticSearch } from '@/components/elastic-search'
import { EmptyState } from '@/components/empty-state'
import { PriceFigure } from '@/components/price-figure'
import { Reveal } from '@/components/reveal'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DEFAULT_TOKEN_UNIT,
  QUOTA_TYPE_VALUES,
} from '@/features/pricing/constants'
import { formatPrice, formatRequestPrice } from '@/features/pricing/lib/price'
import type { PricingModel, PricingVendor } from '@/features/pricing/types'
import { getLobeIcon } from '@/lib/lobe-icon'

const PREVIEW_ROWS = 6
const LEAD_VENDOR_TAGS = 4
const SKELETON_KEYS = Array.from({ length: 4 }, (_, i) => `row-skeleton-${i}`)

function unitPrice(
  model: PricingModel,
  type: 'input' | 'output',
  priceRate: number,
  usdExchangeRate: number
): string {
  if (model.quota_type === QUOTA_TYPE_VALUES.REQUEST) {
    return type === 'input'
      ? formatRequestPrice(model, false, priceRate, usdExchangeRate)
      : '—'
  }
  return formatPrice(
    model,
    type,
    DEFAULT_TOKEN_UNIT,
    false,
    priceRate,
    usdExchangeRate
  )
}

interface MarketSectionProps {
  models: PricingModel[]
  vendors: PricingVendor[]
  isLoading: boolean
  priceRate: number
  usdExchangeRate: number
  onOpenDetails: (model: PricingModel) => void
}

export function MarketSection(props: MarketSectionProps) {
  const { t } = useTranslation()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')

  /* Vendor chips are honest: 'all' plus the vendors that actually carry
     models in the catalog, most-models-first, capped — never hardcoded
     vendor names. */
  const vendorTags = useMemo(() => {
    const counts = new Map<number, number>()
    for (const m of props.models) {
      if (m.vendor_id) {
        counts.set(m.vendor_id, (counts.get(m.vendor_id) ?? 0) + 1)
      }
    }
    return props.vendors
      .filter((v) => counts.has(v.id))
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
      .slice(0, LEAD_VENDOR_TAGS)
  }, [props.models, props.vendors])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return props.models.filter((m) => {
      if (filter !== 'all' && String(m.vendor_id) !== filter) return false
      if (!q) return true
      const hay = `${m.model_name} ${m.vendor_name ?? ''}`.toLowerCase()
      return hay.includes(q)
    })
  }, [props.models, filter, query])

  const rows = filtered.slice(0, PREVIEW_ROWS)

  function renderRows() {
    if (props.isLoading) {
      return SKELETON_KEYS.map((key) => (
        <tr key={key} aria-hidden='true'>
          <td colSpan={4}>
            <Skeleton className='h-9 w-full' />
          </td>
        </tr>
      ))
    }
    return rows.map((m) => (
      <tr
        key={m.id ?? m.model_name}
        className='cursor-pointer'
        onClick={() => props.onOpenDetails(m)}
      >
        <td className='hl-td-model'>
          <div className='flex items-center gap-2.5'>
            {(m.icon || m.vendor_icon) && (
              <span className='flex-none' aria-hidden='true'>
                {getLobeIcon(m.icon || m.vendor_icon, 16)}
              </span>
            )}
            <div className='flex min-w-32 flex-col'>
              <strong className='font-medium'>{m.model_name}</strong>
              <span className='text-muted-foreground text-xs'>
                {m.vendor_name ?? t('Platform')}
              </span>
            </div>
          </div>
        </td>
        <td className='num' data-th={t('Input')}>
          <PriceFigure
            align='end'
            data-labeled
            items={[
              {
                label: t('Input'),
                amount: unitPrice(
                  m,
                  'input',
                  props.priceRate,
                  props.usdExchangeRate
                ),
                unit:
                  m.quota_type === QUOTA_TYPE_VALUES.REQUEST
                    ? undefined
                    : t('1M tokens'),
              },
            ]}
          />
        </td>
        <td className='num' data-th={t('Output')}>
          <PriceFigure
            align='end'
            data-labeled
            items={[
              {
                label: t('Output'),
                amount: unitPrice(
                  m,
                  'output',
                  props.priceRate,
                  props.usdExchangeRate
                ),
                unit:
                  m.quota_type === QUOTA_TYPE_VALUES.REQUEST
                    ? undefined
                    : t('1M tokens'),
              },
            ]}
          />
        </td>
        <td className='hl-td-act'>
          <Button
            variant='ghost'
            size='sm'
            onClick={(e) => {
              e.stopPropagation()
              props.onOpenDetails(m)
            }}
          >
            {t('View pricing')}
            <ChevronRight aria-hidden='true' />
          </Button>
        </td>
      </tr>
    ))
  }

  return (
    <section
      id='market'
      className='cg-pub-section'
      aria-labelledby='landing-market'
    >
      <Reveal>
        <div className='mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-2'>
          <div>
            <p className='cg-pub-kicker cg-pub-kicker-quiet'>
              01 · {t('Model market')}
            </p>
            <h2 id='landing-market' className='cg-pub-title mt-1'>
              {t('For your next call,')}
              <br />
              {t('find the right model.')}
            </h2>
          </div>
          <p className='cg-pub-lead max-w-sm'>
            {t(
              'Compare model capability, provider, and call price, and spend your credit on the capability that fits the job.'
            )}
          </p>
        </div>
      </Reveal>

      {/* Controls ride their own early reveal — the entrance is positional
          only, and once it completes (220ms) nothing ever gates them again. */}
      <Reveal delay={60}>
        <div className='mb-4 flex flex-wrap items-center gap-3'>
          <div
            className='flex flex-wrap items-center gap-1.5'
            role='group'
            aria-label={t('Filter by vendor')}
          >
            <button
              type='button'
              className='cg-tag'
              data-pick
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
            >
              {t('All models')}
            </button>
            {vendorTags.map((vendor) => (
              <button
                key={vendor.id}
                type='button'
                className='cg-tag'
                data-pick
                aria-pressed={filter === String(vendor.id)}
                onClick={() =>
                  setFilter(
                    filter === String(vendor.id) ? 'all' : String(vendor.id)
                  )
                }
              >
                {vendor.name}
              </button>
            ))}
          </div>
          <span className='flex-1' />
          <ElasticSearch
            value={query}
            onValueChange={setQuery}
            placeholder={t('Search a model or provider')}
            expandLabel={t('Search')}
            collapseLabel={t('Collapse search')}
          />
        </div>
      </Reveal>

      <Reveal delay={120}>
        <div className='cg-table-soft hl-mk-table overflow-x-auto'>
          <table>
            <thead>
              <tr>
                <th scope='col'>{t('Model / Provider')}</th>
                <th scope='col' className='num'>
                  {t('Input / 1M Token')}
                </th>
                <th scope='col' className='num'>
                  {t('Output / 1M Token')}
                </th>
                <th scope='col'>
                  <span className='sr-only'>{t('Action')}</span>
                </th>
              </tr>
            </thead>
            <tbody>{renderRows()}</tbody>
          </table>
          {!props.isLoading && rows.length === 0 && (
            <div className='py-6'>
              <EmptyState
                title={t('No matching models')}
                action={
                  <Button
                    variant='outline'
                    size='sm'
                    onClick={() => {
                      setQuery('')
                      setFilter('all')
                    }}
                  >
                    {t('Clear filters')}
                  </Button>
                }
              />
            </div>
          )}
        </div>
      </Reveal>

      <div className='mt-3 flex flex-wrap items-center gap-3'>
        <span className='inline-flex items-center gap-1.5'>
          <span className='hl-live-dot' aria-hidden='true' />
          <span className='text-muted-foreground text-xs'>
            {t('Showing a preview of the live model market.')}
          </span>
        </span>
        <Link
          to='/pricing'
          className='text-muted-foreground hover:text-foreground ml-auto inline-flex items-center gap-1 text-xs font-medium transition-colors'
        >
          {t('View all models and prices')}
          <ArrowRight aria-hidden='true' className='size-3.5' />
        </Link>
      </div>
    </section>
  )
}
