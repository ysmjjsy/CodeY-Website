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
  CodeIcon,
  MailIcon,
  PuzzleIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { PublicLayout, PublicSiteFooter } from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { SwimPagination } from '@/components/swim-pagination'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebounce } from '@/hooks/use-debounce'

import { listMarketExtensions, marketErrorCode } from '../api'
import { MARKET_PAGE_SIZE } from '../constants'
import { marketListErrorCopy } from '../lib/market-error-copy'
import type { MarketKind, MarketSort } from '../types'
import { MarketExtensionCard } from './market-extension-card'
import { MarketToolbar } from './market-toolbar'

export interface MarketListSearch {
  type?: MarketKind
  q?: string
  category?: string
  sort: MarketSort
  page: number
}

interface MarketListPageProps {
  search: MarketListSearch
  onSearchChange: (next: Partial<MarketListSearch>) => void
}

const SCENES = [
  {
    label: 'Work with documents',
    icon: Search01Icon,
    type: 'plugin' as const,
    category: 'productivity',
  },
  {
    label: 'Connect knowledge',
    icon: PuzzleIcon,
    type: 'mcp' as const,
    category: 'research',
  },
  {
    label: 'Bring in messages',
    icon: MailIcon,
    type: 'plugin' as const,
    category: 'channel',
  },
  {
    label: 'Control the computer',
    icon: CodeIcon,
    type: 'plugin' as const,
    category: 'dev',
  },
] as const

/**
 * Public catalog browse screen. The URL owns every filter; `revision` tracks
 * the catalog snapshot the visitor started from so paging deeper never mixes
 * two catalog revisions. A revision-conflict restarts at page one, per the
 * contract.
 */
export function MarketListPage(props: MarketListPageProps) {
  const { t } = useTranslation()
  const { type, q, category, sort, page } = props.search

  const [keyword, setKeyword] = useState(q ?? '')
  useEffect(() => {
    setKeyword(q ?? '')
  }, [q])
  const debouncedKeyword = useDebounce(keyword, 300)

  useEffect(() => {
    const next = debouncedKeyword.trim()
    if (next !== (q ?? '')) {
      props.onSearchChange({ q: next || undefined, page: 1 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedKeyword])

  // Only subsequent pages must pin the snapshot. Avoid re-fetching page
  // one after its first successful response, and discard stale page errors.
  const queryClient = useQueryClient()
  const [snapshot, setSnapshot] = useState<string>()
  const revision = page > 1 ? snapshot : undefined
  const query = useQuery({
    queryKey: [
      'codey-market-extensions',
      type,
      q,
      category,
      sort,
      page,
      revision,
    ],
    queryFn: () =>
      listMarketExtensions({
        kind: type,
        q,
        category,
        sort,
        page,
        pageSize: MARKET_PAGE_SIZE,
        revision,
      }),
    retry: (count, error) =>
      marketErrorCode(error) !== 'revision-conflict' && count < 1,
    meta: { errorToast: false },
  })
  const change = props.onSearchChange
  useEffect(() => {
    if (page > 1 && marketErrorCode(query.error) === 'revision-conflict') {
      void queryClient.invalidateQueries({
        queryKey: ['codey-market-extensions', type, q, category, sort, 1],
      })
      change({ page: 1 })
    }
  }, [page, query.error, change, queryClient, type, q, category, sort])

  const items = query.data?.items ?? []
  const total = query.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / MARKET_PAGE_SIZE))
  const filtered = Boolean(type || q || category)

  let content
  if (query.isError) {
    const copy = marketListErrorCopy(marketErrorCode(query.error))
    content = (
      <ErrorState
        title={t(copy.title)}
        description={t(copy.description)}
        onRetry={() => void query.refetch()}
      />
    )
  } else if (query.isLoading) {
    content = (
      <div
        aria-busy='true'
        aria-label={t('Loading extensions...')}
        className='cg-market-grid'
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className='cg-market-loading-card'>
            <div className='flex items-center gap-3'>
              <Skeleton className='size-11 rounded-xl' />
              <div className='flex-1'>
                <Skeleton className='h-4 w-2/5' />
                <Skeleton className='mt-1.5 h-3 w-3/5' />
              </div>
            </div>
            <Skeleton className='mt-8 h-10 w-full' />
            <Skeleton className='mt-4 h-3 w-1/3' />
          </div>
        ))}
      </div>
    )
  } else if (items.length === 0) {
    content = (
      <EmptyState
        title={
          filtered ? t('No matching extensions') : t('Nothing published yet')
        }
        description={
          filtered
            ? t('Try adjusting your search')
            : t(
                'Published skills, MCP connections, and plugins will appear here.'
              )
        }
        action={
          filtered ? (
            <Button
              variant='outline'
              onClick={() => {
                setKeyword('')
                props.onSearchChange({
                  type: undefined,
                  q: undefined,
                  category: undefined,
                  page: 1,
                })
              }}
            >
              {t('Clear filters')}
            </Button>
          ) : undefined
        }
      />
    )
  } else {
    content = (
      <div className='cg-market-grid'>
        {items.map((item) => (
          <MarketExtensionCard
            key={item.extensionId}
            item={item}
            listSearch={{ type, q, category, sort, page }}
          />
        ))}
      </div>
    )
  }

  return (
    <div data-product='codey' className='cg-market-page'>
      <PublicLayout showMainContainer={false}>
        <div className='relative'>
          <PageTransition>
            <main>
              <section className='cg-market-hero'>
                <div className='cg-market-hero-inner'>
                  <div>
                    <div className='cg-market-eyebrow'>CodeY</div>
                    <h1 className='cg-market-title'>
                      {t('Give CodeY new capabilities')}
                    </h1>
                    <p className='cg-market-lead'>
                      {t(
                        'Skills, MCP connections, and plugins live here. Find a capability, install it in the CodeY desktop app, and give your Bot one more thing it can do.'
                      )}
                    </p>
                    <p className='cg-market-meta'>
                      {t(
                        'Signed catalog · Confirm permissions before install · Install in CodeY desktop'
                      )}
                    </p>
                  </div>
                  <div>
                    <div className='cg-market-eyebrow mb-3'>
                      {t('What do you want to do?')}
                    </div>
                    <div className='cg-market-scenes'>
                      {SCENES.map((scene) => {
                        const active =
                          type === scene.type && category === scene.category
                        return (
                          <button
                            key={scene.label}
                            type='button'
                            data-active={active}
                            aria-pressed={active}
                            className='cg-market-scene'
                            onClick={() => {
                              if (active) {
                                props.onSearchChange({
                                  type: undefined,
                                  category: undefined,
                                  page: 1,
                                })
                                return
                              }
                              props.onSearchChange({
                                type: scene.type,
                                category: scene.category,
                                q: undefined,
                                page: 1,
                              })
                              setKeyword('')
                            }}
                          >
                            <HugeiconsIcon
                              aria-hidden='true'
                              className='cg-market-scene-icon size-4'
                              icon={scene.icon}
                            />
                            <span>{t(scene.label)}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </section>

              <section
                className='cg-market-body'
                aria-label={t('Open capabilities')}
              >
                <MarketToolbar
                  type={type}
                  q={keyword}
                  category={category}
                  sort={sort}
                  onTypeChange={(next) =>
                    props.onSearchChange({ type: next, page: 1 })
                  }
                  onQueryChange={setKeyword}
                  onCategoryChange={(next) =>
                    props.onSearchChange({ category: next, page: 1 })
                  }
                  onSortChange={(next) =>
                    props.onSearchChange({ sort: next, page: 1 })
                  }
                />
                <div className='mt-8'>{content}</div>
                {!query.isLoading &&
                  !query.isError &&
                  total > MARKET_PAGE_SIZE && (
                    <div className='mt-10 flex justify-center'>
                      <SwimPagination
                        page={Math.min(page, pageCount)}
                        pageCount={pageCount}
                        onPageChange={(next) => {
                          setSnapshot(query.data?.catalogRevision)
                          props.onSearchChange({ page: next })
                        }}
                        ariaLabel={t('Pagination')}
                        prevLabel={t('Go to previous page')}
                        nextLabel={t('Go to next page')}
                        pageLabel={(target) =>
                          t('Go to page {{page}}', { page: target })
                        }
                      />
                    </div>
                  )}
              </section>
            </main>
          </PageTransition>
          <PublicSiteFooter />
        </div>
      </PublicLayout>
    </div>
  )
}
