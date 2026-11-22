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
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import {
  PublicAmbientGlow,
  PublicLayout,
  PublicSiteFooter,
} from '@/components/layout'
import { PageTransition } from '@/components/page-transition'
import { Skeleton } from '@/components/ui/skeleton'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

import '@/styles/ledger-catalog.css'

import { getPublicSubscriptionPlans } from './api'
import { PlanComparison } from './components/plan-comparison'
import { PlanFaq, PlanSteps } from './components/plan-sections'
import { PublicPlanCard } from './components/public-plan-card'

const publicSubscriptionPlansQueryKey = [
  'subscription',
  'public-plans',
] as const

export function PublicSubscriptionPlans() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.auth.user)
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)

  const plansQuery = useQuery({
    queryKey: publicSubscriptionPlansQueryKey,
    queryFn: async () => {
      const res = requireServerSuccess(await getPublicSubscriptionPlans())
      return res.data ?? []
    },
  })

  const handleSelectPlan = () => {
    if (!user) {
      openAuthDialog('sign-in', '/subscription')
      return
    }
    navigate({
      to: '/account/$section',
      params: { section: 'wallet' },
    })
  }

  const plans = plansQuery.data ?? []
  const showCompare = plans.length > 1
  const faqIndex = showCompare ? '03' : '02'
  const stepIndex = showCompare ? '04' : '03'

  let content: ReactNode
  if (plansQuery.isLoading) {
    content = (
      <div
        className='ledger-plan-grid'
        role='status'
        aria-busy='true'
        aria-live='polite'
        aria-label={t('Loading subscription plans...')}
      >
        {Array.from({ length: 3 }, (_, index) => (
          <article
            key={`subscription-plan-skeleton-${index + 1}`}
            className='ledger-plan'
            aria-hidden='true'
          >
            <div className='ledger-plan-kicker'>
              <Skeleton className='h-3 w-16' />
            </div>
            <div className='ledger-plan-main space-y-2'>
              <Skeleton className='h-6 w-3/5' />
              <Skeleton className='h-4 w-4/5' />
            </div>
            <div className='ledger-plan-price space-y-2'>
              <Skeleton className='h-9 w-28' />
              <Skeleton className='h-3 w-24' />
            </div>
            <Skeleton className='h-11 w-full rounded-md' />
            <div className='space-y-3'>
              {Array.from({ length: 5 }, (_, featureIndex) => (
                <div
                  key={`subscription-feature-skeleton-${featureIndex + 1}`}
                  className='flex items-center justify-between gap-3'
                >
                  <Skeleton className='h-3 w-24' />
                  <Skeleton className='h-3 w-16' />
                </div>
              ))}
            </div>
          </article>
        ))}
      </div>
    )
  } else if (plansQuery.isError) {
    content = (
      <ErrorState
        title={t('Failed to load subscription plans')}
        description={
          plansQuery.error instanceof Error
            ? plansQuery.error.message
            : undefined
        }
        onRetry={() => void plansQuery.refetch()}
      />
    )
  } else if (plans.length === 0) {
    content = (
      <EmptyState
        title={t('No subscription plans available')}
        description={t(
          'The administrator has not published any subscription plans yet.'
        )}
      />
    )
  } else {
    content = (
      <div className='ledger-plan-grid'>
        {plans.map((plan, index) => (
          <PublicPlanCard
            key={plan.id}
            plan={plan}
            index={index}
            recommended={index === 0 && plans.length > 1}
            onSelect={handleSelectPlan}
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
          <main className='ledger-page'>
            <section className='ledger-hero'>
              <div>
                <p className='ledger-kicker'>{t('Subscription')}</p>
                <h1 className='ledger-display'>{t('Subscription plans')}</h1>
                <p className='ledger-lead'>
                  {t(
                    'Fixed cycles and fixed quota. Quota is deducted at model prices after it is credited. No auto-renewal.'
                  )}
                </p>
                <div className='ledger-meta'>
                  <span>
                    <span className='ledger-live-dot' aria-hidden='true' />
                    {t('Live catalog')}
                  </span>
                  <span>·</span>
                  <span>{t('Quota credited instantly')}</span>
                  <span>·</span>
                  <span>{t('Balance or online payment')}</span>
                </div>
              </div>
            </section>

            <section className='ledger-section' aria-labelledby='plans-title'>
              <div className='ledger-section-head'>
                <div>
                  <p className='ledger-kicker'>
                    <span className='ledger-section-index'>01</span>
                    {t('Plans')}
                  </p>
                  <h2 id='plans-title' className='ledger-h2'>
                    {t('Choose a plan')}
                  </h2>
                </div>
              </div>
              {content}
            </section>

            {showCompare && (
              <section
                className='ledger-section'
                aria-labelledby='compare-title'
              >
                <div className='ledger-section-head'>
                  <div>
                    <p className='ledger-kicker'>
                      <span className='ledger-section-index'>02</span>
                      {t('Compare')}
                    </p>
                    <h2 id='compare-title' className='ledger-h2'>
                      {t('Compare plans')}
                    </h2>
                  </div>
                </div>
                <PlanComparison plans={plans} onSelect={handleSelectPlan} />
              </section>
            )}

            <section className='ledger-section' aria-labelledby='faq-title'>
              <div className='ledger-section-head'>
                <div>
                  <p className='ledger-kicker'>
                    <span className='ledger-section-index'>{faqIndex}</span>
                    {t('FAQ')}
                  </p>
                  <h2 id='faq-title' className='ledger-h2'>
                    {t('Frequently asked questions')}
                  </h2>
                </div>
              </div>
              <PlanFaq />
            </section>

            <section
              className='ledger-section ledger-section-compact'
              aria-labelledby='how-title'
            >
              <div className='ledger-section-head'>
                <div>
                  <p className='ledger-kicker'>
                    <span className='ledger-section-index'>{stepIndex}</span>
                    {t('How it works')}
                  </p>
                  <h2 id='how-title' className='ledger-h2'>
                    {t('How subscriptions work')}
                  </h2>
                </div>
                <p>
                  {t(
                    'Subscription quota is tracked separately from token packages.'
                  )}
                </p>
              </div>
              <PlanSteps />
            </section>
          </main>
        </PageTransition>
        <PublicSiteFooter />
      </div>
    </PublicLayout>
  )
}
