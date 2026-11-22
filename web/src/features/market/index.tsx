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
import { Link } from '@tanstack/react-router'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  LayoutGrid,
  Rows3,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import {
  PublicAmbientGlow,
  PublicLayout,
  PublicSiteFooter,
} from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { RiskAcknowledgementDialog } from '@/components/risk-acknowledgement-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useDebounce } from '@/hooks/use-debounce'
import { useMediaQuery } from '@/hooks/use-media-query'
import { handleServerError } from '@/lib/handle-server-error'
import { createServerError } from '@/lib/server-error-message'
import { cn, getPageNumbers } from '@/lib/utils'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

import '@/styles/ledger-catalog.css'

import {
  fetchMarketPackages,
  PACKAGE_BUYER_UNVERIFIED_CODE,
  purchasePackage,
} from '../token-package/api'
import { BuyerVerificationDialog } from '../token-package/components/buyer-verification-dialog'
import { useMyVerification } from '../token-package/hooks/use-my-verification'
import type {
  PackageSKU,
  PublicTokenPackage,
  VerificationState,
} from '../token-package/types'
import { MarketFilters } from './components/market-filters'
import { MarketHero } from './components/market-hero'
import { MarketRules, MarketSteps } from './components/market-info-sections'
import {
  MarketPackageCard,
  MarketPackageRow,
} from './components/market-package-card'
import { MarketTradeDialog } from './components/market-trade-dialog'

type MarketView = 'grid' | 'ledger'

const marketPageSize = 12

function MarketPagination(props: {
  page: number
  total: number
  onPageChange: (page: number) => void
}) {
  const { t } = useTranslation()
  const pageCount = Math.max(1, Math.ceil(props.total / marketPageSize))
  const current = Math.min(props.page, pageCount)
  const pages = getPageNumbers(current, pageCount)
  const start = props.total === 0 ? 0 : (current - 1) * marketPageSize + 1
  const end = Math.min(current * marketPageSize, props.total)

  return (
    <nav className='ledger-results-foot' aria-label={t('Pagination')}>
      <span>
        {t('Showing {{start}}–{{end}} of {{total}}', {
          start,
          end,
          total: props.total,
        })}
      </span>
      <div className='flex items-center gap-1'>
        <Button
          variant='outline'
          size='icon-sm'
          aria-label={t('Go to first page')}
          disabled={current <= 1}
          onClick={() => props.onPageChange(1)}
        >
          <ChevronsLeft aria-hidden='true' />
        </Button>
        <Button
          variant='outline'
          size='icon-sm'
          aria-label={t('Go to previous page')}
          disabled={current <= 1}
          onClick={() => props.onPageChange(current - 1)}
        >
          <ChevronLeft aria-hidden='true' />
        </Button>
        {pages.map((entry, index) => {
          if (entry === '...') {
            return (
              <span
                key={`gap-${String(pages[index - 1])}`}
                className='text-muted-foreground px-1'
                aria-hidden='true'
              >
                ...
              </span>
            )
          }
          const pageNumber = entry
          return (
            <Button
              key={pageNumber}
              variant={pageNumber === current ? 'default' : 'outline'}
              size='icon-sm'
              aria-label={t('Go to page {{page}}', { page: pageNumber })}
              aria-current={pageNumber === current ? 'page' : undefined}
              className={cn(
                'tabular-nums',
                pageNumber === current && 'font-semibold'
              )}
              onClick={() => props.onPageChange(pageNumber)}
            >
              {pageNumber}
            </Button>
          )
        })}
        <Button
          variant='outline'
          size='icon-sm'
          aria-label={t('Go to next page')}
          disabled={current >= pageCount}
          onClick={() => props.onPageChange(current + 1)}
        >
          <ChevronRight aria-hidden='true' />
        </Button>
        <Button
          variant='outline'
          size='icon-sm'
          aria-label={t('Go to last page')}
          disabled={current >= pageCount}
          onClick={() => props.onPageChange(pageCount)}
        >
          <ChevronsRight aria-hidden='true' />
        </Button>
      </div>
    </nav>
  )
}

export function Market() {
  const { t } = useTranslation()
  const [packages, setPackages] = useState<PublicTokenPackage[]>([])
  const [keyword, setKeyword] = useState('')
  const [model, setModel] = useState('')
  // Wide screens read prices better as a ledger; the visitor's own choice
  // sticks and is not overridden when the window is resized.
  const wideScreen = useMediaQuery('(min-width: 1024px)')
  const [view, setView] = useState<MarketView>(wideScreen ? 'ledger' : 'grid')
  const [viewChosen, setViewChosen] = useState(false)
  if (!viewChosen && view !== (wideScreen ? 'ledger' : 'grid')) {
    setView(wideScreen ? 'ledger' : 'grid')
  }
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [selected, setSelected] = useState<PublicTokenPackage | null>(null)
  const [selectedSKU, setSelectedSKU] = useState('')
  const [purchasing, setPurchasing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [checkingVerification, setCheckingVerification] = useState(false)
  const [verificationDialogOpen, setVerificationDialogOpen] = useState(false)
  const [verificationDialogStatus, setVerificationDialogStatus] =
    useState<VerificationState>('unverified')
  const purchasingRef = useRef(false)
  const [purchased, setPurchased] = useState<PublicTokenPackage | null>(null)
  const user = useAuthStore((state) => state.auth.user)
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  const verificationQuery = useMyVerification(false)
  const balance = user?.quota ?? 0

  // Search runs once typing pauses, not on every keystroke.
  const debouncedKeyword = useDebounce(keyword, 300)
  const debouncedModel = useDebounce(model, 300)
  const filtered = keyword.trim() !== '' || model.trim() !== ''
  const activeFilterCount =
    (keyword.trim() !== '' ? 1 : 0) + (model.trim() !== '' ? 1 : 0)

  // The request reads its parameters from here, so a page change starts a
  // fetch immediately instead of waiting out the search debounce.
  const queryRef = useRef({
    page,
    keyword: debouncedKeyword,
    model: debouncedModel,
  })
  queryRef.current = { page, keyword: debouncedKeyword, model: debouncedModel }

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      const query = queryRef.current
      const res = await fetchMarketPackages({
        page: query.page,
        pageSize: marketPageSize,
        keyword: query.keyword,
        model: query.model,
      })
      if (!res.success || !res.data) {
        handleServerError(
          createServerError(res, t('Failed to load the marketplace'))
        )
        setLoadError(true)
        return
      }
      setPackages(res.data.items || [])
      setTotal(res.data.total || 0)
    } catch (error) {
      handleServerError(error, t('Failed to load the marketplace'))
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load, page, debouncedKeyword, debouncedModel])

  const openPackage = (pkg: PublicTokenPackage) => {
    setSelected(pkg)
    const first = pkg.active_version?.skus?.[0]
    setSelectedSKU(first ? first.sku_key : '')
  }

  const handleContinue = async () => {
    if (!selected || !selectedSKU || checkingVerification) return
    if (!user) {
      openAuthDialog('sign-in', '/market')
      return
    }

    setCheckingVerification(true)
    try {
      const result = await verificationQuery.refetch()
      if (result.error) {
        handleServerError(
          result.error,
          t('Unable to check your real-name verification status')
        )
        return
      }

      const status = result.data?.status ?? 'unverified'
      if (status === 'verified') {
        setConfirming(true)
        return
      }

      setVerificationDialogStatus(status)
      setVerificationDialogOpen(true)
    } finally {
      setCheckingVerification(false)
    }
  }

  const confirmPurchase = async () => {
    if (!selected || !selectedSKU || purchasingRef.current) return
    purchasingRef.current = true
    setPurchasing(true)
    try {
      const res = await purchasePackage(selected.id, selectedSKU)
      if (!res.success) {
        if (res.code === PACKAGE_BUYER_UNVERIFIED_CODE) {
          setConfirming(false)
          const refreshed = await verificationQuery.refetch()
          setVerificationDialogStatus(refreshed.data?.status ?? 'unverified')
          setVerificationDialogOpen(true)
          return
        }
        handleServerError(
          createServerError(res, t('The purchase could not be completed'))
        )
        return
      }
      toast.success(t('Package purchased'))
      setPurchased(selected)
      setSelected(null)
      setConfirming(false)
    } catch (error) {
      handleServerError(error, t('The purchase could not be completed'))
    } finally {
      purchasingRef.current = false
      setPurchasing(false)
    }
  }

  const clearFilters = () => {
    setKeyword('')
    setModel('')
    setPage(1)
  }

  const skus: PackageSKU[] = selected?.active_version?.skus || []

  let content: ReactNode
  if (loadError) {
    content = (
      <ErrorState
        title={t('Failed to load the marketplace')}
        description={t('Check your connection and try again.')}
        onRetry={() => void load()}
      />
    )
  } else if (loading) {
    content = (
      <div
        aria-busy='true'
        aria-label={t('Loading token packages...')}
        className='ledger-packages'
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className='ledger-package'>
            <Skeleton className='h-10 w-3/5' />
            <Skeleton className='h-5 w-full' />
            <Skeleton className='h-14 w-full' />
            <Skeleton className='mt-4 h-12 w-full' />
          </div>
        ))}
      </div>
    )
  } else if (packages.length === 0) {
    content = (
      <div className='ledger-empty-wrap'>
        <EmptyState
          title={
            filtered ? t('No matching packages') : t('No packages on sale')
          }
          description={
            filtered
              ? t('Try adjusting your search')
              : t('Sellers have not listed any package yet.')
          }
          action={
            filtered ? (
              <Button variant='outline' onClick={clearFilters}>
                {t('Clear filters')}
              </Button>
            ) : undefined
          }
        />
      </div>
    )
  } else if (view === 'ledger') {
    content = (
      <div className='ledger-table-wrap'>
        <table className='ledger-table'>
          <thead>
            <tr>
              <th scope='col'>{t('Package')}</th>
              <th scope='col'>{t('Seller')}</th>
              <th scope='col'>{t('Models')}</th>
              <th scope='col'>{t('From')}</th>
              <th scope='col'>{t('Credit')}</th>
              <th scope='col'>{t('Validity')}</th>
              <th scope='col' className='is-action'>
                {t('Action')}
              </th>
            </tr>
          </thead>
          <tbody>
            {packages.map((pkg) => (
              <MarketPackageRow key={pkg.id} pkg={pkg} onOpen={openPackage} />
            ))}
          </tbody>
        </table>
      </div>
    )
  } else {
    content = (
      <div className='ledger-packages'>
        {packages.map((pkg) => (
          <MarketPackageCard key={pkg.id} pkg={pkg} onOpen={openPackage} />
        ))}
      </div>
    )
  }

  let continueLabel = t('Sign in to buy')
  if (checkingVerification) {
    continueLabel = t('Checking...')
  } else if (user) {
    continueLabel = t('Continue')
  }

  return (
    <PublicLayout showMainContainer={false}>
      <div className='relative'>
        <PublicAmbientGlow />
        <PageTransition>
          <main className='ledger-page'>
            <MarketHero />

            <div className='ledger-market-layout'>
              <aside
                className='ledger-filter-rail'
                aria-label={t('Filter token packages')}
              >
                <div className='ledger-filter-head'>
                  <strong>{t('Filter')}</strong>
                </div>
                <MarketFilters
                  keyword={keyword}
                  model={model}
                  resultCount={total}
                  onKeywordChange={(value) => {
                    setPage(1)
                    setKeyword(value)
                  }}
                  onModelChange={(value) => {
                    setPage(1)
                    setModel(value)
                  }}
                  onClear={clearFilters}
                />
              </aside>

              <section
                className='ledger-results'
                aria-labelledby='results-title'
              >
                <h2 id='results-title' className='sr-only'>
                  {t('Token packages')}
                </h2>
                <div className='ledger-results-head'>
                  <span className='ledger-results-count'>
                    {filtered
                      ? t('{{count}} matching packages', { count: total })
                      : t('{{count}} packages available', { count: total })}
                  </span>
                  <div className='ledger-results-controls'>
                    <Button
                      variant='outline'
                      size='sm'
                      className='ledger-filter-button'
                      aria-haspopup='dialog'
                      onClick={() => setFiltersOpen(true)}
                    >
                      <SlidersHorizontal aria-hidden='true' />
                      {t('Filters')}
                      {activeFilterCount > 0 && (
                        <span
                          aria-hidden='true'
                          className='text-muted-foreground tabular-nums'
                        >
                          {activeFilterCount}
                        </span>
                      )}
                    </Button>
                    <ToggleGroup
                      value={[view]}
                      onValueChange={(values) => {
                        const next = values[0]
                        if (next === 'grid' || next === 'ledger') {
                          setViewChosen(true)
                          setView(next)
                        }
                      }}
                      variant='outline'
                      spacing={0}
                      aria-label={t('View')}
                      className='ledger-view-toggle'
                    >
                      <ToggleGroupItem
                        value='grid'
                        className='h-8 px-2.5 text-xs'
                      >
                        <LayoutGrid aria-hidden='true' />
                        {t('Grid')}
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value='ledger'
                        className='h-8 px-2.5 text-xs'
                      >
                        <Rows3 aria-hidden='true' />
                        {t('Ledger')}
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                </div>

                {filtered && (
                  <div className='ledger-active-filters'>
                    {keyword.trim() !== '' && (
                      <span className='ledger-chip'>
                        <span>
                          {t('Keyword')}: {keyword}
                        </span>
                        <Button
                          variant='ghost'
                          size='icon-xs'
                          aria-label={t('Remove keyword filter')}
                          onClick={() => {
                            setPage(1)
                            setKeyword('')
                          }}
                        >
                          <X aria-hidden='true' />
                        </Button>
                      </span>
                    )}
                    {model.trim() !== '' && (
                      <span className='ledger-chip'>
                        <span>
                          {t('Model')}: {model}
                        </span>
                        <Button
                          variant='ghost'
                          size='icon-xs'
                          aria-label={t('Remove model filter')}
                          onClick={() => {
                            setPage(1)
                            setModel('')
                          }}
                        >
                          <X aria-hidden='true' />
                        </Button>
                      </span>
                    )}
                  </div>
                )}

                {content}

                {!loading && !loadError && total > 0 && (
                  <MarketPagination
                    page={page}
                    total={total}
                    onPageChange={setPage}
                  />
                )}
              </section>
            </div>

            <section className='ledger-section' aria-labelledby='rules-title'>
              <div className='ledger-section-head'>
                <div>
                  <p className='ledger-kicker'>
                    <span className='ledger-section-index'>01</span>
                    {t('Trade rules')}
                  </p>
                  <h2 id='rules-title' className='ledger-h2'>
                    {t('Trade rules')}
                  </h2>
                </div>
              </div>
              <MarketRules />
            </section>

            <section
              className='ledger-section ledger-section-compact'
              aria-labelledby='how-title'
            >
              <div className='ledger-section-head'>
                <div>
                  <p className='ledger-kicker'>
                    <span className='ledger-section-index'>02</span>
                    {t('How buying works')}
                  </p>
                  <h2 id='how-title' className='ledger-h2'>
                    {t('How buying works')}
                  </h2>
                </div>
                <p>{t('The platform reviews sellers and holds settlement.')}</p>
              </div>
              <MarketSteps />
            </section>
          </main>
        </PageTransition>
        <PublicSiteFooter />

        <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
          <DialogContent className='ledger-dialog gap-0 p-0 sm:max-w-md'>
            <div className='ledger-dialog-head'>
              <p className='ledger-kicker'>{t('Filter')}</p>
              <DialogTitle className='ledger-dialog-title'>
                {t('Filter token packages')}
              </DialogTitle>
              <DialogDescription className='ledger-dialog-sub'>
                {t('Filter by keyword or model.')}
              </DialogDescription>
            </div>
            <MarketFilters
              keyword={keyword}
              model={model}
              resultCount={total}
              onKeywordChange={(value) => {
                setPage(1)
                setKeyword(value)
              }}
              onModelChange={(value) => {
                setPage(1)
                setModel(value)
              }}
              onClear={clearFilters}
            />
            <div className='ledger-filter-dialog-foot'>
              <Button className='w-full' onClick={() => setFiltersOpen(false)}>
                {t('View results')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <MarketTradeDialog
          pkg={selected}
          skus={skus}
          selectedSKU={selectedSKU}
          balance={balance}
          signedIn={user != null}
          checkingVerification={checkingVerification}
          continueLabel={continueLabel}
          onSKUChange={setSelectedSKU}
          onContinue={() => void handleContinue()}
          onOpenChange={(open) => {
            if (!open) setSelected(null)
          }}
        />

        <RiskAcknowledgementDialog
          open={confirming}
          onOpenChange={(open) => {
            if (!open && purchasingRef.current) return
            setConfirming(open)
          }}
          destructive={false}
          isLoading={purchasing}
          title={t('Confirm purchase')}
          description={t(
            'Requests bought here are sent to a third-party upstream operated by the seller.'
          )}
          checklist={[
            t(
              'I understand the paid price is charged from my wallet and the credit is spent only on this package.'
            ),
            t(
              'I understand unused credit is refunded only if the package is terminated, not when it expires.'
            ),
          ]}
          confirmText={purchasing ? t('Purchasing...') : t('Confirm purchase')}
          onConfirm={() => void confirmPurchase()}
        />

        <BuyerVerificationDialog
          open={verificationDialogOpen}
          status={verificationDialogStatus}
          onOpenChange={setVerificationDialogOpen}
        />

        <Dialog
          open={purchased !== null}
          onOpenChange={(open) => {
            if (!open) setPurchased(null)
          }}
        >
          <DialogContent className='sm:max-w-lg'>
            <DialogHeader>
              <div className='bg-success/10 text-success-strong mb-2 flex size-10 items-center justify-center rounded-full'>
                <Check className='size-5' aria-hidden='true' />
              </div>
              <DialogTitle className='text-xl'>
                {t('Package purchased')}
              </DialogTitle>
              <DialogDescription className='leading-6'>
                {t(
                  'Create an API key for {{title}} before you can send requests against this package.',
                  { title: purchased?.title || '' }
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant='outline' onClick={() => setPurchased(null)}>
                {t('Close')}
              </Button>
              <Button
                render={
                  <Link to='/account/$section' params={{ section: 'keys' }} />
                }
              >
                {t('Create an API key')}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </PublicLayout>
  )
}
