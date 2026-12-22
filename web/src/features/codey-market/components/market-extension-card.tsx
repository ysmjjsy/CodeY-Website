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
import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import {
  MARKET_KIND_LABEL_KEYS,
  MARKET_CATEGORY_LABEL_KEYS,
} from '../constants'
import { marketIcon } from '../lib/market-icons'
import { resolveMarketText } from '../lib/market-localized-text'
import type { MarketExtensionListItem, MarketSort } from '../types'

interface MarketExtensionCardProps {
  item: MarketExtensionListItem
  /** Current list filters, carried onto the detail link so Back restores them. */
  listSearch: {
    type?: 'skill' | 'mcp' | 'plugin'
    q?: string
    category?: string
    sort: MarketSort
    page: number
  }
}

export function MarketExtensionCard(props: MarketExtensionCardProps) {
  const { t, i18n } = useTranslation()
  const item = props.item
  const language = i18n.resolvedLanguage || i18n.language
  const name = resolveMarketText(item.displayName, language, item.extensionId)
  const summary = resolveMarketText(item.summary, language)
  const publisher = resolveMarketText(item.publisher, language)
  const categoryKey =
    item.category && Object.hasOwn(MARKET_CATEGORY_LABEL_KEYS, item.category)
      ? MARKET_CATEGORY_LABEL_KEYS[item.category]
      : undefined
  const version = item.latestVersion ?? item.latestRelease?.version

  return (
    <Link
      to='/products/codey/market/$slug'
      params={{ slug: item.slug }}
      search={{
        type: props.listSearch.type,
        q: props.listSearch.q || undefined,
        category: props.listSearch.category || undefined,
        sort: props.listSearch.sort,
        page: props.listSearch.page,
      }}
      className='cg-market-card group focus-visible:ring-ring/50 outline-none focus-visible:ring-2'
    >
      <div className='cg-market-card-top'>
        <div className='cg-market-card-identity'>
          <span aria-hidden='true' className='cg-market-card-icon'>
            <HugeiconsIcon icon={marketIcon(item.icon)} className='size-5' />
          </span>
          <div className='min-w-0'>
            <div className='cg-market-card-name'>{name}</div>
            <div className='cg-market-card-kind'>
              {t(MARKET_KIND_LABEL_KEYS[item.kind] ?? 'Extension')}
            </div>
          </div>
        </div>
        {item.featured && (
          <span
            aria-label={t('Featured')}
            className='cg-market-card-featured'
            role='img'
          />
        )}
      </div>

      <p className='cg-market-card-summary'>{summary}</p>

      <div className='cg-market-card-foot'>
        {publisher && <span>{publisher}</span>}
        {categoryKey && <span>{t(categoryKey)}</span>}
        {item.category && !categoryKey && <span>{item.category}</span>}
        {version && <span className='font-mono tabular-nums'>v{version}</span>}
      </div>
      <HugeiconsIcon
        aria-hidden='true'
        className='cg-market-card-arrow size-4'
        icon={ArrowRight01Icon}
      />
    </Link>
  )
}
