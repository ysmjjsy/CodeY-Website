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

import { formatDuration, formatResetPeriod } from '../lib'
import type { PublicSubscriptionPlan } from '../types'

type PlanComparisonProps = {
  plans: PublicSubscriptionPlan[]
  onSelect: () => void
}

export function PlanComparison(props: PlanComparisonProps) {
  const { t } = useTranslation()

  return (
    <div>
      <div className='cg-table-soft overflow-x-auto'>
        <table>
          <thead>
            <tr>
              <th scope='col'>{t('Plan')}</th>
              <th scope='col' className='num'>
                {t('Price')}
              </th>
              <th scope='col'>{t('Cycle')}</th>
              <th scope='col' className='num'>
                {t('Included quota')}
              </th>
              <th scope='col'>{t('Quota reset')}</th>
              <th scope='col'>{t('Purchase limit')}</th>
              <th scope='col'>{t('Action')}</th>
            </tr>
          </thead>
          <tbody>
            {props.plans.map((plan) => {
              const limit =
                plan.max_purchase_per_user === 0
                  ? t('Unlimited')
                  : t('{{count}} per user', {
                      count: plan.max_purchase_per_user,
                    })
              return (
                <tr key={plan.id}>
                  <td>
                    <div className='flex min-w-40 flex-col'>
                      <strong className='font-medium'>{plan.title}</strong>
                      <span className='text-muted-foreground text-xs'>
                        {plan.subtitle || t('Subscription plan')}
                      </span>
                    </div>
                  </td>
                  <td className='num'>
                    {plan.price_amount === 0
                      ? t('Free')
                      : formatBillingCurrencyFromUSD(plan.price_amount)}
                  </td>
                  <td>{formatDuration(plan, t)}</td>
                  <td className='num'>
                    {plan.total_amount === 0
                      ? t('Unlimited')
                      : formatQuota(plan.total_amount)}
                  </td>
                  <td>{formatResetPeriod(plan, t)}</td>
                  <td>{limit}</td>
                  <td>
                    <Button
                      variant='outline'
                      size='sm'
                      onClick={props.onSelect}
                    >
                      {t('Choose')}
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className='text-muted-foreground mt-2 text-xs md:hidden'>
        {t('Scroll horizontally to compare →')}
      </p>
      <div className='text-muted-foreground mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs'>
        <span>{t('Credit does not roll over (except reset plans)')}</span>
        <span>{t('No auto-renewal')}</span>
      </div>
    </div>
  )
}
