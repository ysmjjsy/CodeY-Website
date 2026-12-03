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

import { Button } from '@/components/ui/button'
import { formatBillingCurrencyFromUSD } from '@/lib/currency'
import { formatQuota } from '@/lib/format'
import { cn } from '@/lib/utils'

import { durationInDays, formatDuration, formatResetPeriod } from '../lib'
import type { PublicSubscriptionPlan } from '../types'

type PublicPlanCardProps = {
  plan: PublicSubscriptionPlan
  index: number
  recommended: boolean
  onSelect: () => void
}

export function PublicPlanCard(props: PublicPlanCardProps) {
  const { t } = useTranslation()
  const price =
    props.plan.price_amount === 0
      ? t('Free')
      : formatBillingCurrencyFromUSD(props.plan.price_amount)
  const total =
    props.plan.total_amount === 0
      ? t('Unlimited')
      : formatQuota(props.plan.total_amount)
  const purchaseLimit =
    props.plan.max_purchase_per_user === 0
      ? t('Unlimited')
      : t('{{count}} per user', {
          count: props.plan.max_purchase_per_user,
        })

  const days = durationInDays(props.plan)
  const perDay =
    days && days > 0 && props.plan.price_amount > 0
      ? formatBillingCurrencyFromUSD(props.plan.price_amount / days)
      : null

  const features = [
    { label: t('Included quota'), value: total },
    { label: t('Quota reset'), value: formatResetPeriod(props.plan, t) },
    { label: t('Billing cycle'), value: formatDuration(props.plan, t) },
    { label: t('Purchase limit'), value: purchaseLimit },
    { label: t('Payment'), value: t('Balance / online') },
  ]

  return (
    <article
      className='cg-plan-card'
      data-featured={props.recommended ? 'true' : undefined}
    >
      <div className='cg-plan-kicker'>
        <span>
          {t('Plan {{index}}', {
            index: String(props.index + 1).padStart(2, '0'),
          })}
        </span>
        {props.recommended && (
          <span className='cg-plan-tag'>{t('Recommended')}</span>
        )}
      </div>

      <div>
        <h3 className='cg-plan-name'>{props.plan.title}</h3>
        <p className='cg-plan-sub'>
          {props.plan.subtitle || t('Subscription plan')}
        </p>
      </div>

      <div className='cg-plan-price'>
        <strong>{price}</strong>
        <span className='cg-plan-price-meta'>
          <span>/ {formatDuration(props.plan, t)}</span>
          {perDay && <span>{t('≈ {{price}} / day', { price: perDay })}</span>}
        </span>
      </div>

      {/* Exactly one conversion red per screen: the recommended plan's
          button. Every other plan uses the structural ink primary. */}
      <Button
        className={cn('w-full', !props.recommended && 'cg-btn-ink')}
        onClick={props.onSelect}
      >
        {t('Choose plan')}
      </Button>

      <ul className='cg-plan-features'>
        {features.map((feature) => (
          <li key={feature.label}>
            <span>{feature.label}</span>
            <span className='is-value'>{feature.value}</span>
          </li>
        ))}
      </ul>
    </article>
  )
}
