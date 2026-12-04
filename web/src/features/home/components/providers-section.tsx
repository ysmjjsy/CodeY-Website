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
 * 供应方 — the pre-redesign interactive four-step journey restored
 * (connect → describe → price → open for calls) with its linked model-
 * page preview, copy unchanged. Publishing is the real flow, not a modal:
 * guests get the sign-up dialog, signed-in providers go to /my-channels.
 * The publish CTA is structural ink, never conversion red — vermilion is
 * reserved for the page's buyer actions.
 */
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Reveal } from '@/components/reveal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'

const STEPS = [
  {
    key: 'connect',
    nameKey: 'Connect model',
    captionKey: 'Link an existing model service',
    labelKey: 'Start from existing capability',
    titleKey: 'Bring your model to one call entry.',
    descKey:
      'Connect your model service and fill in the interface and capability info. We check availability before publishing so users can reliably find and call it.',
    stateKey: 'Onboarding config',
    tagsKey: 'To be filled',
    priceKey: 'To be configured',
    statusKey: 'Not yet published',
  },
  {
    key: 'describe',
    nameKey: 'Describe capability',
    captionKey: 'Tell users when to choose it',
    labelKey: 'Make choosing easy',
    titleKey: 'Say clearly what the model is for.',
    descKey:
      'Use concrete scenarios and capability tags to help users decide. Tell them what problem the model solves rather than stacking technical terms.',
    stateKey: 'Capability intro',
    tagsKey: 'Docs · Reasoning',
    priceKey: 'To be configured',
    statusKey: 'Not yet published',
  },
  {
    key: 'price',
    nameKey: 'Set pricing',
    captionKey: 'Define price and unit',
    labelKey: 'Price before call',
    titleKey: 'Make every call’s cost clear.',
    descKey:
      'Set the price and metering unit, shown clearly on the model page. Actual billing rules follow the platform’s capabilities.',
    stateKey: 'Billing config',
    tagsKey: 'Docs · Reasoning',
    priceKey: 'Set by rule',
    statusKey: 'Awaiting review',
  },
  {
    key: 'publish',
    nameKey: 'Open for calls',
    captionKey: 'Publish to market users',
    labelKey: 'From capability to service',
    titleKey: 'Publish to the users who need it.',
    descKey:
      'Confirm the interface, intro, and price, then open the model to market users. Track calls and usage records and keep improving it.',
    stateKey: 'Open for calls',
    tagsKey: 'Docs · Reasoning',
    priceKey: 'Price published',
    statusKey: 'Open for calls',
  },
]

interface ProvidersSectionProps {
  isAuthenticated: boolean
}

export function ProvidersSection(props: ProvidersSectionProps) {
  const { t } = useTranslation()
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)
  const [active, setActive] = useState(0)
  const step = STEPS[active]
  const isOpen = step.statusKey === 'Open for calls'

  return (
    <section
      id='providers'
      className='cg-pub-section'
      aria-labelledby='landing-providers'
    >
      <Reveal>
        <div className='mb-5 flex flex-wrap items-end justify-between gap-x-8 gap-y-2'>
          <div>
            <p className='cg-pub-kicker cg-pub-kicker-quiet'>
              03 · {t('Model providers')}
            </p>
            <h2 id='landing-providers' className='cg-pub-title mt-1'>
              {t('Bring your model')}
              <br />
              {t('into the market.')}
            </h2>
          </div>
          <p className='cg-pub-lead max-w-sm'>
            {t(
              'Connect a model, complete its intro and call pricing, and publish it to CodeGuys users. Turn a model into a service that can be bought and called.'
            )}
          </p>
        </div>
      </Reveal>

      <div className='hl-journey' role='group' aria-label={t('Publish flow')}>
        {STEPS.map((s, i) => (
          <Reveal key={s.key} delay={80 + i * 50}>
            <button
              type='button'
              aria-pressed={i === active}
              onClick={() => setActive(i)}
              className='hl-step'
            >
              <span className='st-n' aria-hidden='true'>
                {i + 1}
              </span>
              <span className='st-name'>{t(s.nameKey)}</span>
              <span className='st-cap'>{t(s.captionKey)}</span>
            </button>
          </Reveal>
        ))}
      </div>

      <Reveal delay={280}>
        <div className='hl-provider-detail mt-4'>
          <div className='hl-story'>
            <p className='cg-pub-kicker cg-pub-kicker-quiet'>
              {t(step.labelKey)}
            </p>
            <h3>{t(step.titleKey)}</h3>
            <p>{t(step.descKey)}</p>
            {props.isAuthenticated ? (
              <Button
                className='cg-btn-ink hl-story-action'
                render={<Link to='/my-channels' />}
              >
                {t('Publish model')}
                <ArrowRight aria-hidden='true' />
              </Button>
            ) : (
              <Button
                className='cg-btn-ink hl-story-action'
                onClick={() => openAuthDialog('sign-up', '/my-channels')}
              >
                {t('Publish model')}
                <ArrowRight aria-hidden='true' />
              </Button>
            )}
          </div>
          <div className='hl-listing'>
            <div className='flex items-center gap-2'>
              <Badge variant='secondary'>{t('Model page preview')}</Badge>
              <span className={cn('hl-listing-state', isOpen && 'open')}>
                {t(step.stateKey)}
              </span>
            </div>
            <div className='hl-listing-model'>
              <span className='hl-node-glyph hl-mono-x' aria-hidden='true'>
                Y
              </span>
              <div>
                <h4>{t('Your model')}</h4>
                <p>{t('Your team · model provider')}</p>
              </div>
            </div>
            <p className='hl-listing-desc'>
              {active === 0
                ? t(
                    'Use one clear sentence to say what your model solves best.'
                  )
                : t(
                    'A model service for long-document understanding and professional Q&A.'
                  )}
            </p>
            <div className='hl-listing-data'>
              <div>
                <span>{t('Capability tags')}</span>
                <strong>{t(step.tagsKey)}</strong>
              </div>
              <div>
                <span>{t('Call price')}</span>
                <strong>{t(step.priceKey)}</strong>
              </div>
              <div>
                <span>{t('Open status')}</span>
                <strong>{t(step.statusKey)}</strong>
              </div>
            </div>
          </div>
        </div>
      </Reveal>
      <p className='text-muted-foreground mt-4 text-xs'>
        {t(
          'Publishing permission, pricing rules, revenue share, and settlement follow the official provider agreement.'
        )}
      </p>
    </section>
  )
}
