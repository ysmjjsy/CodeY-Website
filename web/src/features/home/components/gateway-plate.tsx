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
 * 网关板块 — the pre-redesign gateway plate's copy verbatim, upgraded to
 * the homepage's one pinned narrative block. On desktop the section pins
 * for a 2.8-viewport scroll run while the routing figure draws itself in
 * scroll order: the three provider inputs converge one after another,
 * then the output path settles into the ledger — the site's core story
 * (one endpoint, many providers, every call tracked) told by the scroll
 * gesture itself. Pinning is native position:sticky, never JS scroll
 * hijacking; mobile and reduced-motion readers get the static plate,
 * fully drawn, with no pin and no narrative tax.
 */
import { Check } from 'lucide-react'
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

/* The figure reads like an instrument rather than an org chart: three
   quiet streams bend into the single ink endpoint (the hero), and one
   heavier stream carries on into a bare ledger — an unframed stack of
   entry lines whose newest entry is the page's only vermilion accent
   here, accounting's red ink. Straight segments and ALL-CAPS chip
   labels were the first draft's failure: no hierarchy, no brand.
   In the pinned narrative the streams run in from off-canvas (negative
   x start, the pin clips them at the viewport edge) — the convergence
   is a force acting on the scene, not a diagram floating in a card. */
const PATH_IN_BLEED = [
  'M0 30 C 140 30, 150 64, 184 70',
  'M0 76 C 140 76, 150 76, 184 76',
  'M0 122 C 140 122, 150 88, 184 82',
]
/* Static plate (mobile / reduced-motion): streams start after the
   labels instead of bleeding in from off-canvas. */
const PATH_IN_CARD = [
  'M96 30 C 140 30, 150 64, 184 70',
  'M96 76 C 140 76, 150 76, 184 76',
  'M96 122 C 140 122, 150 88, 184 82',
]
const PATH_OUT = 'M272 76 C 300 76, 314 76, 338 76'

/* Ledger entry lines: x, width, y — newest first (vermilion), the rest
   receding. Lengths vary because real entries do. */
const LEDGER_ROWS = [
  { y: 58, width: 58 },
  { y: 68, width: 44 },
  { y: 78, width: 52 },
  { y: 88, width: 32 },
]

/* The scroll-driven narrative is mounted only in the desktop narrative
   state — useScroll holds a live measurement loop on its target, and
   letting it initialize for reduced-motion/static readers buys nothing
   but a ref-hydration race on unmount. Draw transforms live here so the
   hooks exist exactly when the pin does. */
interface NarrativeDraws {
  inputs: MotionValue<number>[]
  output: MotionValue<number>
  ledger: MotionValue<number>
}

function NarrativePin(props: {
  children: (draws: NarrativeDraws) => React.ReactNode
}) {
  const pinRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({
    target: pinRef,
    offset: ['start start', 'end end'],
  })
  /* The three inputs converge in reading order, staggered so each route
     completes before the next begins; the ledger output waits for the
     last input — order is the story. */
  const drawIn0 = useTransform(scrollYProgress, [0.04, 0.32], [0, 1])
  const drawIn1 = useTransform(scrollYProgress, [0.14, 0.42], [0, 1])
  const drawIn2 = useTransform(scrollYProgress, [0.24, 0.52], [0, 1])
  const drawOut = useTransform(scrollYProgress, [0.56, 0.86], [0, 1])
  const drawLedger = useTransform(scrollYProgress, [0.78, 0.94], [0, 1])
  /* The watermark drifts slower than the scroll — a whisper of parallax
     that keeps the pinned stage alive without a third animated group. */
  const watermarkDrift = useTransform(scrollYProgress, [0, 1], [24, -24])
  const draws: NarrativeDraws = {
    inputs: [drawIn0, drawIn1, drawIn2],
    output: drawOut,
    ledger: drawLedger,
  }
  return (
    <div ref={pinRef} className='hl-narrative'>
      <div className='hl-narrative-pin'>
        <motion.div
          aria-hidden='true'
          className='hl-narrative-watermark'
          style={{ y: watermarkDrift }}
        />
        {props.children(draws)}
      </div>
    </div>
  )
}

export function GatewayPlate() {
  const { t } = useTranslation()
  const reducedMotion = useReducedMotion() === true
  const desktop = useMediaQuery('(min-width: 1024px)')
  const narrative = desktop && !reducedMotion

  const copy = (
    <div className='flex flex-col items-start gap-3'>
      <p className='cg-pub-kicker cg-pub-kicker-quiet'>
        {t('CodeGuys · Unified API gateway')}
      </p>
      <h2 id='hl-plate-title' className='cg-pub-title'>
        {t('One protocol, many providers')}
      </h2>
      <p className='text-muted-foreground max-w-md text-sm leading-relaxed'>
        {t(
          'CodeGuys is a market for model tokens. Browse providers side by side, compare prices, top up once, and call them all through one API.'
        )}
      </p>
      <div className='flex flex-wrap gap-x-5 gap-y-2 pt-1'>
        <span className='inline-flex items-center gap-1.5 text-sm font-medium'>
          <Check aria-hidden='true' size={14} />
          {t('Every call recorded')}
        </span>
        <span className='inline-flex items-center gap-1.5 text-sm font-medium'>
          <Check aria-hidden='true' size={14} />
          {t('Full ledger')}
        </span>
      </div>
    </div>
  )

  const figure = (draws: NarrativeDraws | null) => {
    const pathIn = draws ? PATH_IN_BLEED : PATH_IN_CARD
    /* The narrative svg carries no width utility: w-full lives in the
       utilities layer and would silently override the component layer's
       width regardless of specificity (the layered-cascade trap, again).
       The static card figure keeps w-full — it wants the column width. */
    const ledgerRows = LEDGER_ROWS.map((row, i) => (
      <rect
        key={row.y}
        className={i === 0 ? 'hl-pf-ledger-new' : 'hl-pf-ledger-row'}
        x={346}
        y={row.y}
        width={row.width}
        height={3}
        rx={1.5}
      />
    ))
    /* The caption rides the ledger group's fade — labeling entries that
       haven't materialized yet would break the draw order's story. */
    const ledger = (
      <>
        {ledgerRows}
        <text className='hl-pf-caption' x='390' y='114' textAnchor='middle'>
          {t('Usage ledger')}
        </text>
      </>
    )
    return (
      <div
        aria-hidden='true'
        className={cn('min-w-0', draws && 'hl-nstage-figure')}
      >
        <svg
          viewBox='0 0 460 150'
          className={draws ? 'h-auto' : 'h-auto w-full'}
        >
          {pathIn.map((d, i) =>
            draws ? (
              <motion.path
                key={d}
                className='hl-pf-line'
                d={d}
                style={{ pathLength: draws.inputs[i] }}
              />
            ) : (
              <path key={d} className='hl-pf-line' d={d} />
            )
          )}
          {draws ? (
            <motion.path
              className='hl-pf-line hl-pf-line-out'
              d={PATH_OUT}
              style={{ pathLength: draws.output }}
            />
          ) : (
            <path className='hl-pf-line hl-pf-line-out' d={PATH_OUT} />
          )}
          <text
            className='hl-pf-label'
            x='88'
            y='30'
            textAnchor='end'
            dominantBaseline='central'
          >
            Claude
          </text>
          <text
            className='hl-pf-label'
            x='88'
            y='76'
            textAnchor='end'
            dominantBaseline='central'
          >
            OpenAI
          </text>
          <text
            className='hl-pf-label'
            x='88'
            y='122'
            textAnchor='end'
            dominantBaseline='central'
          >
            DeepSeek
          </text>
          <rect
            className='hl-pf-node'
            x='184'
            y='52'
            width='88'
            height='48'
            rx='12'
          />
          <circle className='hl-pf-brand' cx='207' cy='76' r='2.5' />
          <text
            className='hl-pf-node-text'
            x='235'
            y='76'
            textAnchor='middle'
            dominantBaseline='central'
          >
            /v1
          </text>
          {draws ? (
            <motion.g
              className='hl-pf-ledger'
              style={{ opacity: draws.ledger }}
            >
              {ledger}
            </motion.g>
          ) : (
            <g className='hl-pf-ledger'>{ledger}</g>
          )}
        </svg>
      </div>
    )
  }

  if (!narrative) {
    return (
      <section className='hl-plate' aria-labelledby='hl-plate-title'>
        {copy}
        {figure(null)}
      </section>
    )
  }

  return (
    <NarrativePin>
      {(draws) => (
        <section className='hl-nstage' aria-labelledby='hl-plate-title'>
          <div className='hl-nstage-copy'>{copy}</div>
          {figure(draws)}
        </section>
      )}
    </NarrativePin>
  )
}
