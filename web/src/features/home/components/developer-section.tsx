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
 * 开发者 — the pre-redesign developer section restored: the copy, the
 * curl example, and the replace-with-real-config footnote. The code card
 * reuses the shared inverse terminal card verbatim — unlike the old
 * static example, its snippet carries this deployment's own origin and a
 * model that is actually on sale, so nothing on the card is fake.
 */
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Reveal } from '@/components/reveal'

import { TerminalCard } from './terminal-card'

export function DeveloperSection(props: { model: string }) {
  const { t } = useTranslation()

  return (
    <section
      id='developers'
      className='cg-pub-section'
      aria-labelledby='landing-developers'
    >
      <Reveal>
        <div className='hl-dev-grid'>
          <div className='hl-dev-copy'>
            <p className='cg-pub-kicker cg-pub-kicker-quiet'>
              04 · {t('Developers')}
            </p>
            <h2 id='landing-developers'>
              {t('Pick a model,')}
              <br />
              {t('start with one call.')}
            </h2>
            <p>
              {t(
                'Use your account API key to call market models through a compatible endpoint. Swap the Base URL, pick a model, send a request — usage and cost land in your account record.'
              )}
            </p>
            <Link to='/docs' className='hl-inline-link'>
              {t('View the call example')}
              <ArrowRight aria-hidden='true' size={13} />
            </Link>
          </div>
          <div className='min-w-0'>
            <TerminalCard model={props.model} />
            <p className='mt-3 flex items-center gap-1.5'>
              <span className='hl-live-dot' aria-hidden='true' />
              <span className='text-muted-foreground text-xs'>
                {t(
                  'The snippet uses this deployment and a live on-sale model — just add your API key'
                )}
              </span>
            </p>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
