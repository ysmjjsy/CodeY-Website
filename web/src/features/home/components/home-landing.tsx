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
 * Landing — the pre-redesign homepage restored on the new design system,
 * per the approved draft design/prototypes/home-revival.html. Section
 * order is the old one: hero with the exchange scene, gateway plate,
 * embedded market with full interaction, billing, provider journey,
 * developer, closing. Every interaction is real, never a demo: guests
 * clicking top-up or publish get the sign-in dialog, signed-in visitors
 * get /wallet and /my-channels. The page's one conversion red is the
 * hero's buyer entry; publishing stays structural ink.
 */
import { useNavigate } from '@tanstack/react-router'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useMemo, useState } from 'react'

import { PublicAmbientGlow } from '@/components/layout/components/public-ambient-glow'
import {
  QUOTA_TYPE_VALUES,
  DEFAULT_TOKEN_UNIT,
} from '@/features/pricing/constants'
import { usePricingData } from '@/features/pricing/hooks/use-pricing-data'
import { calculateTokenPrice, formatPrice } from '@/features/pricing/lib/price'
import type { PricingModel } from '@/features/pricing/types'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'

import { BillingSection } from './billing-section'
import { ClosingSection } from './closing-section'
import { DeveloperSection } from './developer-section'
import { GatewayPlate } from './gateway-plate'
import { HeroSection } from './hero-section'
import { MarketSection } from './market-section'
import { ModelQuoteDialog } from './model-quote-dialog'
import { ProvidersSection } from './providers-section'
import { VendorMarquee } from './vendor-marquee'

const SAMPLE_INPUT_TOKENS = 20000
const SAMPLE_OUTPUT_TOKENS = 4000

/* Ambient wash on a 0.2 scroll rate — the one atmosphere layer whose
   drift gives the flat page its depth cue. Disabled for touch (fling
   scrolling reads parallax as jitter) and reduced motion (vestibular). */
function AmbientParallax() {
  const reducedMotion = useReducedMotion() === true
  const coarse = useMediaQuery('(pointer: coarse)')
  const { scrollY } = useScroll()
  const drift = useTransform(scrollY, [0, 800], [0, 160])
  if (reducedMotion || coarse) {
    return <PublicAmbientGlow />
  }
  return (
    <motion.div style={{ y: drift }}>
      <PublicAmbientGlow />
    </motion.div>
  )
}

export function HomeLanding(props: { isAuthenticated: boolean }) {
  const navigate = useNavigate()
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  const { models, vendors, isLoading, priceRate, usdExchangeRate } =
    usePricingData()
  const [detailModel, setDetailModel] = useState<PricingModel | null>(null)

  // Quotable models cheapest-first: the market rows, the hero stat, the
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

  const handleTopup = () => {
    if (props.isAuthenticated) {
      void navigate({ to: '/wallet' })
    } else {
      openAuthDialog('sign-up', '/wallet')
    }
  }

  return (
    <main className='cg-pub relative'>
      {/* Ambient wash drifts at a fifth of scroll speed — the atmosphere
          layer is the only thing parallax is allowed to move besides the
          hero scene; content never separates from the reading frame. */}
      <AmbientParallax />
      <section className='cg-pub-section'>
        <HeroSection
          isAuthenticated={props.isAuthenticated}
          modelCount={models.length}
          cheapestInput={cheapestInput}
        />
      </section>

      <VendorMarquee vendors={vendors} models={quotable} />

      <div className='cg-pub-section'>
        <GatewayPlate />
      </div>

      <MarketSection
        models={quotable}
        vendors={vendors}
        isLoading={isLoading}
        priceRate={priceRate ?? 1}
        usdExchangeRate={usdExchangeRate}
        onOpenDetails={setDetailModel}
      />

      <BillingSection
        isAuthenticated={props.isAuthenticated}
        model={featuredModel}
        costUsd={sampleCostUsd}
        inputTokens={SAMPLE_INPUT_TOKENS}
        outputTokens={SAMPLE_OUTPUT_TOKENS}
      />

      <ProvidersSection isAuthenticated={props.isAuthenticated} />

      <DeveloperSection model={featuredModel} />

      <section className='cg-pub-section'>
        <ClosingSection isAuthenticated={props.isAuthenticated} />
      </section>

      <ModelQuoteDialog
        model={detailModel}
        open={detailModel !== null}
        onClose={() => setDetailModel(null)}
        priceRate={priceRate ?? 1}
        usdExchangeRate={usdExchangeRate}
        sampleInputTokens={SAMPLE_INPUT_TOKENS}
        sampleOutputTokens={SAMPLE_OUTPUT_TOKENS}
        onTopup={handleTopup}
      />
    </main>
  )
}
