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
import { Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type MarketFiltersProps = {
  keyword: string
  model: string
  resultCount: number
  onKeywordChange: (value: string) => void
  onModelChange: (value: string) => void
  onClear: () => void
}

export function MarketFilters(props: MarketFiltersProps) {
  const { t } = useTranslation()
  const hasFilters = props.keyword !== '' || props.model !== ''

  return (
    <div className='ledger-filter-body'>
      <div className='ledger-filter-group'>
        <h3>{t('Keyword')}</h3>
        <div className='relative'>
          <Search
            className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2'
            aria-hidden='true'
          />
          <Input
            type='search'
            className='h-9 pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden'
            placeholder={t('Search packages')}
            aria-label={t('Search packages')}
            value={props.keyword}
            onChange={(event) => props.onKeywordChange(event.target.value)}
          />
          {props.keyword !== '' && (
            <Button
              variant='ghost'
              size='icon-xs'
              className='absolute top-1/2 right-1.5 -translate-y-1/2'
              aria-label={t('Clear search')}
              onClick={() => props.onKeywordChange('')}
            >
              <X aria-hidden='true' />
            </Button>
          )}
        </div>
      </div>
      <div className='ledger-filter-group'>
        <h3>{t('Model')}</h3>
        <div className='relative'>
          <Input
            className='h-9 pr-8'
            placeholder={t('Filter by model')}
            aria-label={t('Filter by model')}
            value={props.model}
            onChange={(event) => props.onModelChange(event.target.value)}
          />
          {props.model !== '' && (
            <Button
              variant='ghost'
              size='icon-xs'
              className='absolute top-1/2 right-1.5 -translate-y-1/2'
              aria-label={t('Clear model filter')}
              onClick={() => props.onModelChange('')}
            >
              <X aria-hidden='true' />
            </Button>
          )}
        </div>
      </div>
      {hasFilters && (
        <div className='ledger-filter-reset'>
          <Button
            variant='outline'
            size='sm'
            className='w-full'
            onClick={props.onClear}
          >
            {t('Clear filters')}
          </Button>
        </div>
      )}
      <div className='ledger-filter-count'>
        {t('{{count}} results', { count: props.resultCount })}
      </div>
    </div>
  )
}
