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
import { Link } from '@tanstack/react-router'
import { Monitor } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import {
  PublicAmbientGlow,
  PublicLayout,
  PublicSiteFooter,
} from '@/components/layout'
import { LoadingState } from '@/components/loading-state'
import { PageTransition } from '@/components/page-transition'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatQuota } from '@/lib/format'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

import { publicPlans } from './api'
import { Duration, Specifications } from './components/details'
import { OrderDialog } from './components/order-dialog'
import type { CloudPlan } from './types'

const intentKey = 'cloud-purchase-intent'

export function Cloud() {
  const { t } = useTranslation()
  const userId = useAuthStore((s) => s.auth.user?.id)
  const signIn = useAuthDialogStore((s) => s.openAuthDialog)
  const [selected, setSelected] = useState<CloudPlan | null>(null)
  const plans = useQuery({
    queryKey: ['cloud', 'public', 'plans'],
    queryFn: publicPlans,
  })
  useEffect(() => {
    if (!userId || !plans.data) return
    try {
      const id = sessionStorage.getItem(intentKey)
      if (!id) return
      sessionStorage.removeItem(intentKey)
      setSelected(plans.data.find((plan) => String(plan.id) === id) ?? null)
    } catch {
      /* Sign-in works without tab storage; resuming is optional. */
    }
  }, [userId, plans.data])
  function choose(plan: CloudPlan) {
    if (userId) {
      setSelected(plan)
      return
    }
    try {
      sessionStorage.setItem(intentKey, String(plan.id))
    } catch {
      /* storage unavailable */
    }
    signIn('sign-in', '/cloud')
  }
  let content
  if (plans.isPending) content = <LoadingState />
  else if (plans.isError) {
    content = <ErrorState onRetry={() => void plans.refetch()} />
  } else if (!plans.data?.length) {
    content = (
      <EmptyState icon={Monitor} title={t('No cloud plans available')} />
    )
  } else {
    content = (
      <div className='cg-pk-grid'>
        {plans.data.map((plan) => {
          const free = plan.billing_type === 'free'
          return (
            <article className='cg-pkg-card wrap-anywhere' key={plan.id}>
              {plan.cover && (
                <img
                  src={plan.cover}
                  loading='lazy'
                  referrerPolicy='no-referrer'
                  alt=''
                  className='aspect-video w-full rounded-xl object-cover'
                />
              )}
              <div className='cg-plan-kicker'>
                <Badge variant='secondary'>
                  {free ? t('Free') : t('Paid')}
                </Badge>
                {plan.review_required && t('Review required')}
              </div>
              <h2 className='cg-pk-title'>{plan.name}</h2>
              <p className='text-sm'>{plan.description}</p>
              <Specifications spec={plan.spec} />
              <div className='cg-pk-spacer' />
              <div className='cg-pk-foot flex-wrap'>
                <span className='cg-pk-price'>
                  {formatQuota(plan.price_quota)}{' '}
                  <small>
                    / <Duration seconds={plan.duration_seconds} />
                  </small>
                </span>
                <Button
                  size='sm'
                  className='cg-btn-ink ms-auto'
                  onClick={() => choose(plan)}
                >
                  {free ? t('Apply') : t('Purchase')}
                </Button>
              </div>
            </article>
          )
        })}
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
              <div className='mb-6 flex flex-wrap items-end justify-between gap-3'>
                <div>
                  <p className='cg-pub-kicker cg-pub-kicker-quiet'>
                    {t('Cloud resources')}
                  </p>
                  <h1 className='cg-pub-title'>{t('Cloud computers')}</h1>
                  <p className='cg-pub-lead'>
                    {t(
                      'Choose a plan and open your desktop in a browser. One free computer per account.'
                    )}
                  </p>
                </div>
                {userId && (
                  <Button
                    variant='outline'
                    render={<Link to='/cloud/instances' />}
                  >
                    {t('My cloud computers')}
                  </Button>
                )}
              </div>
              {content}
            </section>
          </main>
        </PageTransition>
        <PublicSiteFooter />
        {userId && selected && (
          <OrderDialog
            key={userId}
            plan={selected}
            planId={selected.id}
            onClose={() => setSelected(null)}
          />
        )}
      </div>
    </PublicLayout>
  )
}
