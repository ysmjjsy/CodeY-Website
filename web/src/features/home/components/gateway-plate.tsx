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
 * 网关板块 — the pre-redesign gateway plate's copy verbatim. The old
 * design's large decorative background illustration cannot come back
 * (the new rules forbid decorative hero imagery); in its place the
 * static routing figure carries the same semantics: three providers
 * converge on one endpoint and settle into the usage ledger.
 */
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function GatewayPlate() {
  const { t } = useTranslation()

  return (
    <section className='hl-plate' aria-labelledby='hl-plate-title'>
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
      <div aria-hidden='true' className='min-w-0'>
        <svg viewBox='0 0 460 150' className='h-auto w-full'>
          <path className='hl-pf-line' d='M92 32 170 62 196 68' />
          <path className='hl-pf-line' d='M92 75 168 74 196 74' />
          <path className='hl-pf-line' d='M92 118 172 88 196 80' />
          <path className='hl-pf-line' d='M264 74 330 74 356 74' />
          <rect
            className='hl-pf-chip'
            x='16'
            y='18'
            width='76'
            height='28'
            rx='14'
          />
          <rect
            className='hl-pf-chip'
            x='16'
            y='61'
            width='76'
            height='28'
            rx='14'
          />
          <rect
            className='hl-pf-chip'
            x='16'
            y='104'
            width='76'
            height='28'
            rx='14'
          />
          <text className='hl-pf-text' x='54' y='32' textAnchor='middle'>
            CLAUDE
          </text>
          <text className='hl-pf-text' x='54' y='75' textAnchor='middle'>
            OPENAI
          </text>
          <text className='hl-pf-text' x='54' y='118' textAnchor='middle'>
            DEEPSEEK
          </text>
          <rect
            className='hl-pf-chip'
            x='196'
            y='56'
            width='68'
            height='38'
            rx='12'
          />
          <circle className='hl-pf-brand' cx='209' cy='75' r='3' />
          <text className='hl-pf-text' x='222' y='72' textAnchor='start'>
            /v1
          </text>
          <text className='hl-pf-sub' x='222' y='83' textAnchor='start'>
            ONE ENDPOINT
          </text>
          <rect
            className='hl-pf-chip'
            x='356'
            y='56'
            width='88'
            height='38'
            rx='12'
          />
          <text className='hl-pf-text' x='400' y='72' textAnchor='middle'>
            USAGE LEDGER
          </text>
          <text className='hl-pf-sub' x='400' y='83' textAnchor='middle'>
            EVERY CALL TRACKED
          </text>
        </svg>
      </div>
    </section>
  )
}
