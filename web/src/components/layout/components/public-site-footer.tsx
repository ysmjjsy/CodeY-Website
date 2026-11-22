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
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Footer } from './footer'

/** The shared public footer, identical on every unauthenticated page. */
export function PublicSiteFooter() {
  const { t } = useTranslation()

  return (
    <Footer
      columns={[
        {
          title: 'Product',
          links: [
            { text: 'Model market', href: '/pricing' },
            { text: 'Rankings', href: '/rankings' },
          ],
        },
        {
          title: 'Developers',
          links: [
            { text: 'API docs', href: '/docs' },
            {
              text: 'Quick start',
              href: '/docs/$section',
              params: { section: 'getting-started' },
            },
          ],
        },
        {
          title: 'About',
          links: [
            { text: 'About', href: '/about' },
            { text: 'User Agreement', href: '/user-agreement' },
            { text: 'Privacy Policy', href: '/privacy-policy' },
          ],
        },
      ]}
      ctaCard={
        <Link
          to='/products/codey'
          className='border-border bg-card hover:border-foreground/20 group flex items-center gap-3 self-start rounded-lg border px-3.5 py-2.5 shadow-[var(--surface-shadow)] transition-colors md:ml-auto'
        >
          <img
            src='/codey-mark.svg'
            alt=''
            className='h-8 w-7 shrink-0 object-contain'
          />
          <span className='flex min-w-0 flex-col'>
            <strong className='group-hover:text-primary-strong text-sm font-semibold transition-colors'>
              CodeY
            </strong>
            <small className='text-muted-foreground text-[11px]'>
              {t('CodeGuys product family')}
            </small>
          </span>
          <ArrowRight
            className='text-muted-foreground ml-2 size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5'
            aria-hidden='true'
          />
        </Link>
      }
    />
  )
}
