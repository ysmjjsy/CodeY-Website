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
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { PublicLayout, PublicSiteFooter } from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { Skeleton } from '@/components/ui/skeleton'

import {
  getMarketExtension,
  MARKET_ERROR_MARKET_OFFLINE,
  MARKET_ERROR_NOT_FOUND,
  marketErrorCode,
} from '../api'
import { marketDetailErrorCopy } from '../lib/market-error-copy'
import { MarketExtensionInfo } from './market-extension-info'

interface MarketDetailSearch {
  type?: 'skill' | 'mcp' | 'plugin'
  q?: string
  category?: string
  sort?: 'featured' | 'newest' | 'updated'
  page?: number
}

interface MarketDetailPageProps {
  slug: string
  search: MarketDetailSearch
}

/**
 * Extension detail. The back link rebuilds the browse screen with the
 * filters the visitor arrived with (they rode along on this page's URL), so
 * a shared deep link degrades to the unfiltered catalog instead of breaking.
 */
export function MarketDetailPage(props: MarketDetailPageProps) {
  const { t } = useTranslation()

  const query = useQuery({
    queryKey: ['codey-market-extension', props.slug],
    queryFn: () => getMarketExtension(props.slug),
    retry: (count, error) => {
      const code = marketErrorCode(error)
      if (
        code === MARKET_ERROR_NOT_FOUND ||
        code === MARKET_ERROR_MARKET_OFFLINE
      ) {
        return false
      }
      return count < 1
    },
    meta: { errorToast: false },
  })

  const extension = query.data?.extension
  const releases = query.data?.releases ?? []

  const backSearch = {
    type: props.search.type,
    q: props.search.q || undefined,
    category: props.search.category || undefined,
    sort: props.search.sort ?? 'featured',
    page: props.search.page ?? 1,
  } as const

  let body
  if (query.isError) {
    const copy = marketDetailErrorCopy(marketErrorCode(query.error))
    body = (
      <ErrorState
        title={t(copy.title)}
        description={t(copy.description)}
        onRetry={() => void query.refetch()}
      />
    )
  } else if (query.isLoading || !extension) {
    body = (
      <div aria-busy='true' aria-label={t('Loading extension...')}>
        <div className='flex items-center gap-4'>
          <Skeleton className='size-14 rounded-xl' />
          <div className='flex-1'>
            <Skeleton className='h-6 w-2/5' />
            <Skeleton className='mt-2 h-4 w-3/5' />
          </div>
        </div>
        <Skeleton className='mt-8 h-32 w-full' />
        <Skeleton className='mt-4 h-48 w-full' />
      </div>
    )
  } else {
    body = <MarketExtensionInfo extension={extension} releases={releases} />
  }

  return (
    <div data-product='codey' className='cg-market-page'>
      <PublicLayout showMainContainer={false}>
        <div className='relative'>
          <PageTransition>
            <main>
              <div className='cg-market-detail'>
                <Link
                  to='/products/codey/market'
                  search={backSearch}
                  className='cg-market-back'
                >
                  <HugeiconsIcon
                    icon={ArrowLeft01Icon}
                    className='size-4'
                    aria-hidden='true'
                  />
                  {t('Back to the marketplace')}
                </Link>
                <div className='wrap-anywhere'>{body}</div>
              </div>
            </main>
          </PageTransition>
          <PublicSiteFooter />
        </div>
      </PublicLayout>
    </div>
  )
}
