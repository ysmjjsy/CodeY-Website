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
 * Hero — the pre-redesign hero restored on the quartz chassis: two-line
 * display copy, market + top-up actions, provider invitation line, live
 * stats strip, and the exchange scene. Per the approved draft's honesty
 * rulings there is no demo state anywhere: the stats read the live
 * pricing catalog, and the top-up button is the real flow — signed-in
 * visitors go to /wallet, guests get the sign-up dialog. The brand red
 * here is the page's buyer conversion; publishing stays ink.
 */
import { Link } from '@tanstack/react-router'
import { ArrowRight, Wallet } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { NumberReel } from '@/components/number-reel'
import { Button } from '@/components/ui/button'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'

import { ExchangeScene } from './exchange-scene'

interface HeroSectionProps {
  isAuthenticated: boolean
  modelCount: number
  /** Cheapest input price string, already formatted for display. */
  cheapestInput: string | null
}

export function HeroSection(props: HeroSectionProps) {
  const { t } = useTranslation()
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)

  return (
    <section className='hl-hero' aria-label={t('CodeGuys')}>
      <div className='hl-hero-copy'>
        <p className='cg-pub-kicker cg-pub-kicker-quiet inline-flex items-center gap-1.5'>
          <span className='hl-live-dot' aria-hidden='true' />
          {t('CodeGuys')}
        </p>
        <h1 className='cg-pub-display'>
          {t('Model access')}
          <br />
          <span className='accent'>{t('and trading platform.')}</span>
        </h1>
        <p className='cg-pub-lead max-w-xl'>
          {t(
            'Providers connect their services and set prices; buyers purchase on demand and call directly; CodeGuys handles billing, records, and settlement.'
          )}
        </p>
        <div className='flex flex-wrap items-center gap-3'>
          {/* The page's one conversion red, reserved for the buyer path. */}
          <Button
            className='cg-btn-brand'
            size='lg'
            render={<Link to='/pricing' />}
          >
            {t('Enter the model market')}
            <ArrowRight aria-hidden='true' />
          </Button>
          {props.isAuthenticated ? (
            <Button variant='outline' size='lg' render={<Link to='/wallet' />}>
              <Wallet aria-hidden='true' />
              {t('Top up credit')}
            </Button>
          ) : (
            <Button
              variant='outline'
              size='lg'
              onClick={() => openAuthDialog('sign-up', '/wallet')}
            >
              <Wallet aria-hidden='true' />
              {t('Top up credit')}
            </Button>
          )}
        </div>
        <p className='text-muted-foreground text-sm'>
          {t('Have a model to offer?')}{' '}
          <a href='#providers' className='hl-inline-link'>
            {t('Publish to CodeGuys')}
            <ArrowRight aria-hidden='true' size={13} />
          </a>
        </p>
      </div>

      <ExchangeScene
        stageTopline={`${t('TOKEN EXCHANGE')} / 001`}
        liveBadge={t('Animated demo')}
        receiptLabel={t('Call receipt')}
        receiptBody={t('Request complete, cost entered into usage record')}
        receiptStatus={t('Example record')}
      />

      <div className='hl-hero-stats'>
        {props.modelCount > 0 && (
          <span className='hs'>
            <NumberReel
              value={props.modelCount}
              digits={String(props.modelCount).length}
              ariaText={t('{{count}} models live', {
                count: props.modelCount,
              })}
              className='hs-v'
            />
            {t('models live')}
          </span>
        )}
        {props.cheapestInput && (
          <span className='hs'>
            <span className='hs-v'>{props.cheapestInput}</span>
            {t('input, from')}
          </span>
        )}
        <span className='hs'>
          {t('Pay as you go · no subscription lock-in')}
        </span>
        <span className='hs'>{t('Every call recorded')}</span>
      </div>
    </section>
  )
}
