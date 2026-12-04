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
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { NumberReel } from '@/components/number-reel'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'

import { ExchangeScene } from './exchange-scene'

/* Token twins: tokens.css --ease-enter, --dur-base..notice. The entrance
   chain is a staircase of explicit delays — staggerChildren cannot reach
   across the copy/scene grid columns, so each rung names its own time. */
const ENTER_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]
const DUR = 0.26

/** Hero entrance staircase: kicker 0 → title 70/150 → lead 230 →
    actions 310 → invite 380 → stats 460 → scene 300ms. */
function entrance(delayMs: number) {
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: DUR, ease: ENTER_EASE, delay: delayMs / 1000 },
  } as const
}

/** Title lines rise out of an overflow-hidden mask — the editorial
    "unveiling" instrument, one row at a time. */
function lineMask(delayMs: number) {
  return {
    initial: { y: '112%' },
    animate: { y: '0%' },
    transition: { duration: 0.34, ease: ENTER_EASE, delay: delayMs / 1000 },
  } as const
}

interface HeroSectionProps {
  isAuthenticated: boolean
  modelCount: number
  /** Cheapest input price string, already formatted for display. */
  cheapestInput: string | null
}

export function HeroSection(props: HeroSectionProps) {
  const { t } = useTranslation()
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  const reducedMotion = useReducedMotion() === true
  /* Micro-parallax: the scene column lags the copy by 30px over the first
     500px of scroll — a depth cue, not a theatre layer. Touch fling-scroll
     reads lag as jitter, so coarse pointers keep the columns locked. */
  const coarse = useMediaQuery('(pointer: coarse)')
  const parallaxOn = !reducedMotion && !coarse
  const { scrollY } = useScroll()
  const sceneLag = useTransform(scrollY, [0, 500], [0, 30])

  const kicker = (
    <p className='cg-pub-kicker cg-pub-kicker-quiet inline-flex items-center gap-1.5'>
      <span className='hl-live-dot' aria-hidden='true' />
      {t('CodeGuys')}
    </p>
  )
  const title = (
    <h1 className='cg-pub-display'>
      <span className='hl-line-mask'>
        <motion.span {...(reducedMotion ? {} : lineMask(70))}>
          {t('Model access')}
        </motion.span>
      </span>
      <span className='hl-line-mask'>
        <motion.span {...(reducedMotion ? {} : lineMask(150))}>
          <span className='accent'>{t('and trading platform.')}</span>
        </motion.span>
      </span>
    </h1>
  )
  const lead = (
    <p className='cg-pub-lead max-w-xl'>
      {t(
        'Providers connect their services and set prices; buyers purchase on demand and call directly; CodeGuys handles billing, records, and settlement.'
      )}
    </p>
  )
  const actions = (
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
  )
  const invite = (
    <p className='text-muted-foreground text-sm'>
      {t('Have a model to offer?')}{' '}
      <a href='#providers' className='hl-inline-link'>
        {t('Publish to CodeGuys')}
        <ArrowRight aria-hidden='true' size={13} />
      </a>
    </p>
  )
  const stats = (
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
      <span className='hs'>{t('Pay as you go · no subscription lock-in')}</span>
      <span className='hs'>{t('Every call recorded')}</span>
    </div>
  )
  const scene = (
    <ExchangeScene
      stageTopline={`${t('TOKEN EXCHANGE')} / 001`}
      liveBadge={t('Animated demo')}
      receiptLabel={t('Call receipt')}
      receiptBody={t('Request complete, cost entered into usage record')}
      receiptStatus={t('Example record')}
      packetDelayMs={reducedMotion ? 0 : 700}
    />
  )

  /* Reduced motion skips the staircase entirely: every rung renders in
     place, first paint is the final layout. */
  if (reducedMotion) {
    return (
      <section className='hl-hero' aria-label={t('CodeGuys')}>
        <div className='hl-hero-copy'>
          {kicker}
          {title}
          {lead}
          {actions}
          {invite}
        </div>
        {scene}
        {stats}
      </section>
    )
  }

  return (
    <section className='hl-hero' aria-label={t('CodeGuys')}>
      <div className='hl-hero-copy'>
        <motion.div {...entrance(0)}>{kicker}</motion.div>
        {title}
        <motion.div {...entrance(230)}>{lead}</motion.div>
        <motion.div {...entrance(310)}>{actions}</motion.div>
        <motion.div {...entrance(380)}>{invite}</motion.div>
      </div>
      <motion.div className='hl-scene-enter' {...entrance(300)}>
        {/* Parallax lives one layer inside the entrance wrapper — two
            transforms never write the same element. */}
        <motion.div
          className='hl-scene-parallax'
          style={parallaxOn ? { y: sceneLag } : undefined}
        >
          {scene}
        </motion.div>
      </motion.div>
      <motion.div className='hl-stats-enter' {...entrance(460)}>
        {stats}
      </motion.div>
    </section>
  )
}
