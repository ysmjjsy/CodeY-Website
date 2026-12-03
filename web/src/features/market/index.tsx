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
 * Token package marketplace — quartz production port of the purchase
 * prototype's browse screen and purchase chain:
 *
 *   browse (zero vermilion) → View and buy → real-name gate (inserted
 *   dialog, never a page route) → trade ticket (consent + brand
 *   slide-confirm) → success dialog.
 *
 * The pending purchase intent (package + SKU) survives the two detours in
 * sessionStorage — the auth dialog round trip and the 去充值 wallet
 * navigation — and the ticket reopens with the tier still selected
 * (wireframe: 回到原票、选档保留). The Terminal-Ledger ledger/grid split
 * is gone: one card grid, per the converged wireframe.
 */
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Dialog } from '@/components/dialog'
import { ElasticSearch } from '@/components/elastic-search'
import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import {
  PublicAmbientGlow,
  PublicLayout,
  PublicSiteFooter,
} from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { SwimPagination } from '@/components/swim-pagination'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useDebounce } from '@/hooks/use-debounce'
import { getSelf } from '@/lib/api'
import { formatQuota } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'
import { createServerError } from '@/lib/server-error-message'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

import { PURCHASED_PACKAGES_QUERY_KEY } from '../my-packages/lib'
import {
  fetchMarketPackage,
  fetchMarketPackages,
  PACKAGE_BUYER_UNVERIFIED_CODE,
  purchasePackage,
} from '../token-package/api'
import { useMyVerification } from '../token-package/hooks/use-my-verification'
import type { PublicTokenPackage } from '../token-package/types'
import { MarketRules, MarketSteps } from './components/market-info-sections'
import { ModelFilter } from './components/model-filter'
import { MarketPackageCard } from './components/package-card'
import { RealnameGateDialog } from './components/realname-gate-dialog'
import { TradeTicketDialog } from './components/trade-ticket-dialog'

const marketPageSize = 12

const INTENT_KEY = 'market-purchase-intent'

type PurchaseIntent = { packageId: number; skuKey: string }

/* The card advertises the lowest price, so tickets and pending intents
   default to the lowest-priced tier — the buyer upgrades deliberately. */
function lowestSku(pkg: PublicTokenPackage) {
  const skus = pkg.active_version?.skus || []
  if (skus.length === 0) return undefined
  return skus.reduce((best, sku) =>
    sku.price_quota < best.price_quota ? sku : best
  )
}

function readIntent(): PurchaseIntent | null {
  try {
    const raw = window.sessionStorage.getItem(INTENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PurchaseIntent>
    if (
      typeof parsed.packageId !== 'number' ||
      typeof parsed.skuKey !== 'string'
    ) {
      return null
    }
    return { packageId: parsed.packageId, skuKey: parsed.skuKey }
  } catch {
    return null
  }
}

function saveIntent(intent: PurchaseIntent) {
  try {
    window.sessionStorage.setItem(INTENT_KEY, JSON.stringify(intent))
  } catch {
    /* storage full or blocked — the detour simply does not resume */
  }
}

function clearIntent() {
  try {
    window.sessionStorage.removeItem(INTENT_KEY)
  } catch {
    /* ignore */
  }
}

export function Market() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [packages, setPackages] = useState<PublicTokenPackage[]>([])
  const [keyword, setKeyword] = useState('')
  const [model, setModel] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [ticketPkg, setTicketPkg] = useState<PublicTokenPackage | null>(null)
  const [selectedSKU, setSelectedSKU] = useState('')
  const [slideResetKey, setSlideResetKey] = useState(0)
  const [checkingVerification, setCheckingVerification] = useState(false)
  const [gateOpen, setGateOpen] = useState(false)
  const [purchased, setPurchased] = useState<{
    pkg: PublicTokenPackage
    skuKey: string
  } | null>(null)
  const purchasingRef = useRef(false)
  const user = useAuthStore((state) => state.auth.user)
  const setUser = useAuthStore((state) => state.auth.setUser)
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  const verificationQuery = useMyVerification(false)
  const balance = user?.quota ?? 0

  // Search runs once typing pauses, not on every keystroke.
  const debouncedKeyword = useDebounce(keyword, 300)
  const filtered = keyword.trim() !== '' || model.trim() !== ''

  // The request reads its parameters from here, so a page change starts a
  // fetch immediately instead of waiting out the search debounce.
  const queryRef = useRef({ page, keyword: debouncedKeyword, model })
  queryRef.current = { page, keyword: debouncedKeyword, model }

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
  }, [load, page, debouncedKeyword, model])

  const openTicket = useCallback((pkg: PublicTokenPackage, skuKey?: string) => {
    const skus = pkg.active_version?.skus || []
    const lowest = lowestSku(pkg)
    const wanted = skuKey ?? lowest?.sku_key ?? ''
    const exists = skus.some((sku) => sku.sku_key === wanted)
    setSelectedSKU(exists ? wanted : (lowest?.sku_key ?? ''))
    setTicketPkg(pkg)
    setSlideResetKey((key) => key + 1)
  }, [])

  /* The gate comes BEFORE the ticket: buying starts with a verification
     check, and only a verified buyer ever sees the trade ticket. */
  const beginPurchase = useCallback(
    async (pkg: PublicTokenPackage, skuKey?: string) => {
      if (checkingVerification) return
      if (!user) {
        saveIntent({
          packageId: pkg.id,
          skuKey: skuKey ?? lowestSku(pkg)?.sku_key ?? '',
        })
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
          openTicket(pkg, skuKey)
          return
        }
        saveIntent({
          packageId: pkg.id,
          skuKey: skuKey ?? lowestSku(pkg)?.sku_key ?? '',
        })
        setGateOpen(true)
      } finally {
        setCheckingVerification(false)
      }
    },
    [
      checkingVerification,
      user,
      verificationQuery,
      openAuthDialog,
      openTicket,
      t,
    ]
  )

  /* Resume the pending intent once a signed-in buyer is on the market —
     after the auth round trip and after the wallet detour. Consumed once:
     the gate stays open or the ticket opens, either way the intent has
     done its job. The effect re-fires on every render whose dependencies
     changed, so it must be keyed — an unkeyed resume re-enters beginPurchase
     while its own gate is still open, reopening the gate the moment the
     buyer closes it, hammering the verification endpoint, and leaving the
     intent out of storage for most of the loop (a reload there loses the
     purchase mid-review). One resume per buyer per mount. */
  const resumeKeyRef = useRef<string | null>(null)
  useEffect(() => {
    if (!user) return
    const key = `${user.id}`
    if (resumeKeyRef.current === key) return
    const intent = readIntent()
    if (!intent) return
    resumeKeyRef.current = key
    clearIntent()
    const run = async () => {
      const local = packages.find((pkg) => pkg.id === intent.packageId)
      if (local) {
        await beginPurchase(local, intent.skuKey)
        return
      }
      const res = await fetchMarketPackage(intent.packageId)
      if (res.success && res.data) {
        await beginPurchase(res.data, intent.skuKey)
      }
    }
    void run()
  }, [user, packages, beginPurchase])

  const confirmPurchase = async () => {
    if (!ticketPkg || !selectedSKU || purchasingRef.current) return
    purchasingRef.current = true
    try {
      const res = await purchasePackage(ticketPkg.id, selectedSKU)
      if (!res.success) {
        if (res.code === PACKAGE_BUYER_UNVERIFIED_CODE) {
          setTicketPkg(null)
          const refreshed = await verificationQuery.refetch()
          if (refreshed.data?.status !== 'verified') {
            saveIntent({ packageId: ticketPkg.id, skuKey: selectedSKU })
            setGateOpen(true)
          }
          return
        }
        handleServerError(
          createServerError(res, t('The purchase could not be completed'))
        )
        /* The slide showed its confirmed face for a purchase that did not
           happen — reset it so the ticket is honest again. */
        setSlideResetKey((key) => key + 1)
        return
      }
      toast.success(t('Package purchased'))
      setPurchased({ pkg: ticketPkg, skuKey: selectedSKU })
      setTicketPkg(null)
      clearIntent()
      void queryClient.invalidateQueries({
        queryKey: PURCHASED_PACKAGES_QUERY_KEY,
      })
      /* The wallet quota in the auth store predates this charge. */
      try {
        const self = await getSelf()
        if (self.success && self.data) {
          setUser(self.data as typeof user)
        }
      } catch {
        /* a stale balance display heals on the next refresh */
      }
    } catch (error) {
      handleServerError(error, t('The purchase could not be completed'))
      setSlideResetKey((key) => key + 1)
    } finally {
      purchasingRef.current = false
    }
  }

  const goWallet = () => {
    if (ticketPkg) {
      saveIntent({ packageId: ticketPkg.id, skuKey: selectedSKU })
    }
    setTicketPkg(null)
    void navigate({ to: '/account/$section', params: { section: 'wallet' } })
  }

  const pageCount = Math.max(1, Math.ceil(total / marketPageSize))

  let content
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
        className='cg-pk-grid'
      >
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className='cg-pkg-card'>
            <Skeleton className='h-4 w-2/5' />
            <Skeleton className='h-5 w-3/5' />
            <Skeleton className='h-6 w-full' />
            <Skeleton className='mt-2 h-8 w-full' />
          </div>
        ))}
      </div>
    )
  } else if (packages.length === 0) {
    content = (
      <EmptyState
        title={filtered ? t('No matching packages') : t('No packages on sale')}
        description={
          filtered
            ? t('Try adjusting your search')
            : t('Sellers have not listed any package yet.')
        }
        action={
          filtered ? (
            <Button
              variant='outline'
              onClick={() => {
                setKeyword('')
                setModel('')
                setPage(1)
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
      <div className='cg-pk-grid'>
        {packages.map((pkg) => (
          <MarketPackageCard
            key={pkg.id}
            pkg={pkg}
            onOpen={(target) => void beginPurchase(target)}
          />
        ))}
      </div>
    )
  }

  return (
    <PublicLayout showMainContainer={false}>
      <div className='relative'>
        <PublicAmbientGlow />
        <PageTransition>
          <main className='cg-pub'>
            <section className='cg-pub-section'>
              <div className='mb-6 flex flex-col gap-2'>
                <span className='cg-pub-kicker cg-pub-kicker-quiet'>
                  {t('Token market')}
                </span>
                <h1 className='cg-pub-title m-0'>{t('Token market')}</h1>
                <p className='cg-pub-lead m-0'>
                  {t(
                    "Sellers' own channels, packaged as metered credit. The platform holds settlement and releases it as the credit is consumed."
                  )}
                </p>
              </div>

              <div className='cg-mk-filter mb-5'>
                <ElasticSearch
                  value={keyword}
                  onValueChange={(value) => {
                    setPage(1)
                    setKeyword(value)
                  }}
                  placeholder={t('Search packages')}
                  expandLabel={t('Search')}
                  collapseLabel={t('Collapse search')}
                />
                <ModelFilter
                  value={model}
                  onChange={(next) => {
                    setPage(1)
                    setModel(next)
                  }}
                />
                <span className='cg-mk-count'>
                  {filtered
                    ? t('{{count}} matching packages', { count: total })
                    : t('{{count}} packages available', { count: total })}
                </span>
              </div>

              {content}

              {!loading && !loadError && total > 0 && (
                <div className='cg-mk-pager mt-5'>
                  <SwimPagination
                    page={Math.min(page, pageCount)}
                    pageCount={pageCount}
                    onPageChange={setPage}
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

            <section className='cg-pub-section' aria-labelledby='rules-title'>
              <p className='cg-pub-kicker cg-pub-kicker-quiet'>
                {t('Trade rules')}
              </p>
              <h2 id='rules-title' className='cg-pub-title mt-1 mb-5'>
                {t('Trade rules')}
              </h2>
              <MarketRules />
            </section>

            <section className='cg-pub-section' aria-labelledby='how-title'>
              <div className='mb-5 flex flex-wrap items-end gap-x-6 gap-y-1'>
                <div>
                  <p className='cg-pub-kicker cg-pub-kicker-quiet'>
                    {t('How buying works')}
                  </p>
                  <h2 id='how-title' className='cg-pub-title mt-1'>
                    {t('How buying works')}
                  </h2>
                </div>
                <p className='text-muted-foreground text-sm'>
                  {t('The platform reviews sellers and holds settlement.')}
                </p>
              </div>
              <MarketSteps />
            </section>
          </main>
        </PageTransition>
        <PublicSiteFooter />

        {ticketPkg && (
          <TradeTicketDialog
            pkg={ticketPkg}
            open
            onOpenChange={(open) => {
              if (!open && !purchasingRef.current) {
                setTicketPkg(null)
                clearIntent()
              }
            }}
            selectedSKUKey={selectedSKU}
            onSKUChange={setSelectedSKU}
            balance={balance}
            slideResetKey={slideResetKey}
            onConfirm={() => void confirmPurchase()}
            onGoWallet={goWallet}
          />
        )}

        <RealnameGateDialog open={gateOpen} onOpenChange={setGateOpen} />

        <Dialog
          open={purchased !== null}
          onOpenChange={(open) => {
            if (!open) setPurchased(null)
          }}
          contentClassName='cg-morph sm:max-w-[400px]'
          title={t('Package purchased')}
          description={
            purchased
              ? t(
                  'Create an API key for {{title}} before you can send requests against this package.',
                  { title: purchased.pkg.title }
                )
              : undefined
          }
          footer={
            <div className='flex w-full flex-col gap-2'>
              <Button
                className='cg-btn-ink w-full'
                render={
                  <Link to='/account/$section' params={{ section: 'keys' }} />
                }
              >
                {t('Create an API key')}
              </Button>
              <Button
                variant='outline'
                className='w-full'
                render={<Link to='/my-packages' />}
              >
                {t('View my token packages')}
              </Button>
            </div>
          }
        >
          {purchased && (
            <>
              <span className='cg-morph-grab' aria-hidden='true' />
              <div className='cg-ticket'>
                {(() => {
                  const sku = purchased.pkg.active_version?.skus?.find(
                    (candidate) => candidate.sku_key === purchased.skuKey
                  )
                  if (!sku) return null
                  return (
                    <>
                      <div className='cg-tk-row'>
                        <span className='k'>{sku.title}</span>
                        <span className='v'>
                          {formatQuota(sku.price_quota)}
                        </span>
                      </div>
                      <div className='cg-tk-row'>
                        <span className='k'>{t('Credit')}</span>
                        <span className='v'>
                          {formatQuota(sku.credit_quota)}
                        </span>
                      </div>
                      <div className='cg-tk-row'>
                        <span className='k'>{t('Validity')}</span>
                        <span className='v'>
                          {t('{{days}} days', { days: sku.valid_days })}
                        </span>
                      </div>
                    </>
                  )
                })()}
              </div>
            </>
          )}
        </Dialog>
      </div>
    </PublicLayout>
  )
}
