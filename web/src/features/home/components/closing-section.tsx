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
 * 收尾 — the pre-redesign closing restored: the two-line title and the
 * two buttons. Per the draft's CTA ruling, publishing is structural ink
 * (same precedent as cg-btn-ink in production) — the page's one buyer
 * conversion red goes to the market entry, and even here the market
 * button is outline because the hero already spent the red.
 */
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'

export function ClosingSection(props: { isAuthenticated: boolean }) {
  const { t } = useTranslation()
  const openAuthDialog = useAuthDialogStore((state) => state.openAuthDialog)

  return (
    <section className='hl-closing' aria-labelledby='landing-closing'>
      <p className='cg-pub-kicker cg-pub-kicker-quiet'>
        {t('CodeGuys model access and trading platform')}
      </p>
      <h2 id='landing-closing'>
        {t('Need a model? Call it directly.')}
        <br />
        {t('Have a model? Open it for calls.')}
      </h2>
      <div className='hl-closing-ctas'>
        <Button
          className='cg-btn-brand'
          size='lg'
          render={<Link to='/pricing' />}
        >
          {t('Enter the model market')}
          <ArrowRight aria-hidden='true' />
        </Button>
        {props.isAuthenticated ? (
          <Button
            className='cg-btn-ink'
            size='lg'
            render={<Link to='/my-channels' />}
          >
            {t('Publish model')}
          </Button>
        ) : (
          <Button
            className='cg-btn-ink'
            size='lg'
            onClick={() => openAuthDialog('sign-up', '/my-channels')}
          >
            {t('Publish model')}
          </Button>
        )}
      </div>
    </section>
  )
}
