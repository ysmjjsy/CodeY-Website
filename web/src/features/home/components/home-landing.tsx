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
 * Landing — the onboarding prototype's quiet 落地页 at public density:
 * one display hero with live stats and a real curl card, then market,
 * billing, and provider sections that prove rather than pitch. The
 * tm-* demo apparatus (exchange scene, gateway plate, demo top-up,
 * publish/model modals) is retired; everything here is live or honest
 * sample, and the page spends exactly one conversion red.
 */
import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { NumberReel } from '@/components/number-reel'
import { Button } from '@/components/ui/button'
import {
  QUOTA_TYPE_VALUES,
  DEFAULT_TOKEN_UNIT,
} from '@/features/pricing/constants'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { calculateTokenPrice, formatPrice } from '@/features/pricing/lib/price'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'

import { BillingReceipt } from './billing-receipt'
import { MarketPreview } from './market-preview'
import { ProvidersSection } from './providers-section'
import { TerminalCard } from './terminal-card'

const SAMPLE_INPUT_TOKENS = 20000
const SAMPLE_OUTPUT_TOKENS = 4000

export function HomeLanding(props: { isAuthenticated: boolean }) {
  const { t } = useTranslation()
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  const { models, isLoading, priceRate, usdExchangeRate } = usePricingData()

  // Quotable models cheapest-first: the preview, the hero stat, the
  // receipt sample, and the terminal model all read from this one list.
  const quotable = useMemo(
    () =>
      models
        .filter(
          (m) =>
            m.quota_type !== QUOTA_TYPE_VALUES.REQUEST &&
            Number.isFinite(m.model_ratio) &&
            m.model_ratio > 0
        )
        .sort((a, b) => a.model_ratio - b.model_ratio),
    [models]
  )
  const cheapest = quotable[0]
  const featuredModel = cheapest?.model_name ?? 'gpt-5.2'

  const cheapestInput = cheapest
    ? formatPrice(
        cheapest,
        'input',
        DEFAULT_TOKEN_UNIT,
        false,
        priceRate ?? 1,
        usdExchangeRate
      )
    : null

  // Sample receipt: 20K in / 4K out at the cheapest model's list price.
  const sampleCostUsd = useMemo(() => {
    if (!cheapest) return 0.04
    const inputPerM = calculateTokenPrice(cheapest, 'input', 1)
    const outputPerM = calculateTokenPrice(cheapest, 'output', 1)
    if (!Number.isFinite(inputPerM) || !Number.isFinite(outputPerM)) {
      return 0.04
    }
    return (
      (inputPerM * SAMPLE_INPUT_TOKENS) / 1_000_000 +
      (outputPerM * SAMPLE_OUTPUT_TOKENS) / 1_000_000
    )
  }, [cheapest])

  const handleStart = () => {
    if (!props.isAuthenticated) {
      openAuthDialog('sign-up', '/')
    }
  }

  return (
    <main className='cg-pub'>
      <section className='cg-pub-section'>
        <p className='cg-pub-kicker cg-pub-kicker-quiet'>{t('CodeGuys')}</p>
        <h1 className='cg-pub-display mt-2'>
          {t('Model access')}
          <br />
          {t('and trading platform.')}
        </h1>
        <p className='cg-pub-lead mt-4 max-w-xl'>
          {t(
            'Providers connect their services and set prices; buyers purchase on demand and call directly; CodeGuys handles billing, records, and settlement.'
          )}
        </p>
        <div className='mt-6 flex flex-wrap items-center gap-3'>
          {/* The page's one conversion red. Both entries (the capsule
              nav's and this button) are the same action, per the
              wireframe ruling. */}
          {props.isAuthenticated ? (
            <Button
              size='lg'
              render={
                <Link
                  to='/dashboard/$section'
                  params={{ section: 'overview' }}
                />
              }
            >
              {t('Console')}
            </Button>
          ) : (
            <Button size='lg' onClick={handleStart}>
              {t('Get started')}
            </Button>
          )}
          <Button size='lg' variant='outline' render={<Link to='/pricing' />}>
            {t('Enter the model market')}
          </Button>
        </div>
        <div className='cg-pub-stats mt-7'>
          {models.length > 0 && (
            <span className='hs'>
              <NumberReel
                value={models.length}
                digits={String(models.length).length}
                ariaText={t('{{count}} models live', { count: models.length })}
                className='hs-v'
              />
              {t('models live')}
            </span>
          )}
          {cheapestInput && (
            <span className='hs'>
              <span className='hs-v'>{cheapestInput}</span>
              {t('input, from')}
            </span>
          )}
          <span className='hs'>
            {t('Pay as you go · no subscription lock-in')}
          </span>
          <span className='hs'>{t('Every call recorded')}</span>
        </div>
        <div className='mt-8'>
          <TerminalCard model={featuredModel} />
        </div>
      </section>

      <section className='cg-pub-section' aria-labelledby='landing-market'>
        <div className='mb-5'>
          <p className='cg-pub-kicker cg-pub-kicker-quiet'>
            01 · {t('Model market')}
          </p>
          <h2 id='landing-market' className='cg-pub-title mt-1'>
            {t('Model market')}
          </h2>
        </div>
        <MarketPreview
          models={quotable}
          isLoading={isLoading}
          priceRate={priceRate ?? 1}
          usdExchangeRate={usdExchangeRate}
        />
      </section>

      <section className='cg-pub-section' aria-labelledby='landing-billing'>
        <div className='mb-5'>
          <p className='cg-pub-kicker cg-pub-kicker-quiet'>
            02 · {t('Credit & billing')}
          </p>
          <h2 id='landing-billing' className='cg-pub-title mt-1'>
            {t('Credit & billing')}
          </h2>
        </div>
        <BillingReceipt
          model={featuredModel}
          costUsd={sampleCostUsd}
          inputTokens={SAMPLE_INPUT_TOKENS}
          outputTokens={SAMPLE_OUTPUT_TOKENS}
        />
      </section>

      <section className='cg-pub-section' aria-labelledby='landing-providers'>
        <div className='mb-5'>
          <p className='cg-pub-kicker cg-pub-kicker-quiet'>
            03 · {t('Model providers')}
          </p>
          <h2 id='landing-providers' className='cg-pub-title mt-1'>
            {t('Bring your model')} {t('into the market.')}
          </h2>
        </div>
        <ProvidersSection isAuthenticated={props.isAuthenticated} />
      </section>
    </main>
  )
}
