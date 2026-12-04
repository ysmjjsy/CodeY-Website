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
 * 充值与账单 — the pre-redesign wallet + sample-receipt composition
 * restored, honest per the draft's ruling: no demo balance for anyone.
 * The wallet card IS the real wallet — guests get the sign-in guidance,
 * signed-in visitors see their live quota and the real /wallet top-up
 * flow. The receipt stays an explicitly labeled example record, scaled
 * against the cheapest live model so the figures stay plausible.
 */
import { Link } from '@tanstack/react-router'
import { Check, LogIn, Plus, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Reveal } from '@/components/reveal'
import { Button } from '@/components/ui/button'
import { toIntlLocale } from '@/i18n/languages'
import {
  formatBillingCurrencyFromUSD,
  formatQuotaWithCurrency,
} from '@/lib/currency'
import { formatNumber } from '@/lib/format'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

interface BillingSectionProps {
  isAuthenticated: boolean
  model: string
  costUsd: number
  inputTokens: number
  outputTokens: number
}

export function BillingSection(props: BillingSectionProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  const user = useAuthStore((state) => state.auth.user)

  const rows: { key: string; value: string }[] = [
    { key: t('Model called'), value: props.model },
    {
      key: t('Input usage'),
      value: t('{{count}} tokens', {
        count: formatNumber(props.inputTokens, locale),
      }),
    },
    {
      key: t('Output usage'),
      value: t('{{count}} tokens', {
        count: formatNumber(props.outputTokens, locale),
      }),
    },
  ]

  return (
    <section
      id='billing'
      className='cg-pub-section'
      aria-labelledby='landing-billing'
    >
      <Reveal>
        <div className='mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-2'>
          <div>
            <p className='cg-pub-kicker cg-pub-kicker-quiet'>
              02 · {t('Credit & billing')}
            </p>
            <h2 id='landing-billing' className='cg-pub-title mt-1'>
              {t('Top up once,')}
              <br />
              {t('use by the amount.')}
            </h2>
          </div>
          <p className='cg-pub-lead max-w-sm'>
            {t(
              'Different models bill by token, request count, or other units. Exact price and metering follow each model’s detail page.'
            )}
          </p>
        </div>
      </Reveal>

      <Reveal delay={80}>
        <div className='hl-billing-grid'>
          <div className='hl-wallet'>
            <div className='hl-wallet-head'>
              <Wallet aria-hidden='true' size={16} className='icon' />
              <span>{t('Account credit')}</span>
            </div>
            {props.isAuthenticated && user ? (
              <>
                <div className='hl-wallet-balance'>
                  <span className='amount'>
                    {formatQuotaWithCurrency(user.quota ?? 0)}
                  </span>
                </div>
                <p className='hl-wallet-note'>
                  {t(
                    'Topping up doesn’t buy a fixed number of tokens — usable amount varies with the model and billing rule you choose.'
                  )}
                </p>
                <Button
                  className='hl-wallet-action cg-btn-brand'
                  size='lg'
                  render={<Link to='/wallet' />}
                >
                  {t('Top up credit')}
                  <Plus aria-hidden='true' />
                </Button>
              </>
            ) : (
              <div className='hl-wallet-guest'>
                <p>
                  {t(
                    'Topping up doesn’t buy a fixed number of tokens — usable amount varies with the model and billing rule you choose.'
                  )}
                </p>
                <p>{t('Sign in to see your balance and top up for real.')}</p>
                <Button
                  className='hl-wallet-action cg-btn-brand'
                  size='lg'
                  onClick={() => openAuthDialog('sign-up', '/wallet')}
                >
                  <LogIn aria-hidden='true' />
                  {t('Sign in and top up')}
                </Button>
              </div>
            )}
          </div>

          <div className='hl-ledger'>
            <div className='hl-ledger-head'>
              <h3>{t('Call receipt')}</h3>
              <span>{t('Example record')}</span>
            </div>
            <dl>
              {rows.map((row) => (
                <div key={row.key}>
                  <dt>{row.key}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
              <div className='lg-total'>
                <dt>{t('This call cost')}</dt>
                <dd>{formatBillingCurrencyFromUSD(props.costUsd)}</dd>
              </div>
            </dl>
            <div className='hl-ledger-foot'>
              <span className='rc-check'>
                <Check aria-hidden='true' size={11} />
              </span>
              {t('Billing follows the model detail and actual returned usage')}
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
