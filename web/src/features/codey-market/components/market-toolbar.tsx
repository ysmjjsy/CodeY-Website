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
import { useTranslation } from 'react-i18next'

import { ElasticSearch } from '@/components/elastic-search'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import {
  MARKET_CATEGORY_LABEL_KEYS,
  MARKET_PLUGIN_CATEGORIES,
  MARKET_SORT_OPTIONS,
} from '../constants'
import type { MarketKind, MarketSort } from '../types'

interface MarketToolbarProps {
  type?: MarketKind
  q: string
  category?: string
  sort: MarketSort
  onTypeChange: (type: MarketKind | undefined) => void
  onQueryChange: (q: string) => void
  onCategoryChange: (category: string | undefined) => void
  onSortChange: (sort: MarketSort) => void
}

/**
 * Filter row for the public catalog. Every control writes back into the URL
 * through the callbacks, so the address bar stays shareable and the kind tab
 * doubles as a document-level affordance (proper tablist, arrow keys).
 */
export function MarketToolbar(props: MarketToolbarProps) {
  const { t } = useTranslation()

  return (
    <div className='cg-market-toolbar'>
      <Tabs
        value={props.type ?? 'all'}
        onValueChange={(value) =>
          props.onTypeChange(
            value === 'all' ? undefined : (value as MarketKind)
          )
        }
      >
        <TabsList>
          <TabsTrigger value='all'>{t('All')}</TabsTrigger>
          <TabsTrigger value='skill'>{t('Skills')}</TabsTrigger>
          <TabsTrigger value='mcp'>{t('MCP')}</TabsTrigger>
          <TabsTrigger value='plugin'>{t('Plugins')}</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className='cg-market-filter-row'>
        <ElasticSearch
          value={props.q}
          onValueChange={props.onQueryChange}
          placeholder={t('Search extensions')}
          expandLabel={t('Search')}
          collapseLabel={t('Collapse search')}
        />
        <NativeSelect
          aria-label={t('Category')}
          value={props.category ?? ''}
          onChange={(event) =>
            props.onCategoryChange(event.target.value || undefined)
          }
        >
          <NativeSelectOption value=''>
            {t('All categories')}
          </NativeSelectOption>
          {props.category &&
            !Object.hasOwn(MARKET_CATEGORY_LABEL_KEYS, props.category) && (
              <NativeSelectOption value={props.category}>
                {props.category}
              </NativeSelectOption>
            )}
          {MARKET_PLUGIN_CATEGORIES.map((category) => (
            <NativeSelectOption key={category} value={category}>
              {t(MARKET_CATEGORY_LABEL_KEYS[category] ?? category)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t('Sort')}
          value={props.sort}
          onChange={(event) =>
            props.onSortChange(event.target.value as MarketSort)
          }
        >
          {MARKET_SORT_OPTIONS.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {t(option.labelKey)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
    </div>
  )
}
