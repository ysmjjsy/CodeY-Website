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
 * 提供方 section — the four publish steps as numbered quiet row-cards.
 * The old tm-providers interactive stepper and its publish modal are
 * gone: the steps are information, and the conversion path is the same
 * sign-up as the hero, so the section ends in an ink button instead of
 * spending a second conversion red on the page.
 */
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'

interface ProvidersSectionProps {
  isAuthenticated: boolean
}

export function ProvidersSection(props: ProvidersSectionProps) {
  const { t } = useTranslation()
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)

  const steps = [
    {
      index: '01',
      title: t('Link an existing model service'),
      body: t(
        'Connect your model service and fill in the interface and capability info. We check availability before publishing so users can reliably find and call it.'
      ),
    },
    {
      index: '02',
      title: t('Describe capability'),
      body: t('Say clearly what the model is for.'),
    },
    {
      index: '03',
      title: t('Set pricing'),
      body: t('Make every call’s cost clear.'),
    },
    {
      index: '04',
      title: t('Open for calls'),
      body: t('Publish to the users who need it.'),
    },
  ]

  return (
    <div>
      <div className='cg-tray'>
        {steps.map((step) => (
          <div key={step.index} className='cg-row-card items-start'>
            <span className='text-muted-foreground flex-none pt-0.5 text-xs font-semibold tabular-nums'>
              {step.index}
            </span>
            <div className='min-w-0'>
              <strong className='text-sm font-medium'>{step.title}</strong>
              <p className='text-muted-foreground mt-0.5 text-xs'>
                {step.body}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className='mt-5 flex flex-wrap items-center gap-3'>
        {/* Structural ink, not brand: the page's one conversion red is
            the hero's Get started. Signed-in visitors don't need this
            button at all — they already have the console. */}
        {!props.isAuthenticated && (
          <Button
            className='cg-btn-ink'
            onClick={() => openAuthDialog('sign-up')}
          >
            {t('Get started')}
          </Button>
        )}
        <span className='text-muted-foreground text-xs'>
          {t('Have a model? Open it for calls.')}
        </span>
      </div>
    </div>
  )
}
