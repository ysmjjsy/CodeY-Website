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
import type { ReactNode } from 'react'

import { PageTransition } from '@/components/page-transition'

import { PublicAmbientGlow } from './public-ambient-glow'
import { PublicLayout } from './public-layout'
import { PublicSiteFooter } from './public-site-footer'

interface PublicCatalogLayoutProps {
  eyebrow?: string
  title: string
  description: string
  children: ReactNode
  search?: ReactNode
}

/** A shared, left-aligned directory frame for public discovery pages,
 *  at public-site density: quiet kicker, clamped display title, cg-pub
 *  measure. The kicker stays quiet — these pages carry no conversion
 *  action, so the brand hue is not spent on the eyebrow. */
export function PublicCatalogLayout(props: PublicCatalogLayoutProps) {
  return (
    <PublicLayout showMainContainer={false}>
      <div className='relative'>
        <PublicAmbientGlow />
        <PageTransition>
          <main className='cg-pub'>
            <div className='cg-pub-section'>
              <header className='border-border/80 grid gap-6 border-b pb-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,520px)] lg:items-end lg:gap-12 lg:pb-10'>
                <div className='max-w-2xl'>
                  {props.eyebrow && (
                    <p className='cg-pub-kicker cg-pub-kicker-quiet mb-2.5'>
                      {props.eyebrow}
                    </p>
                  )}
                  <h1 className='cg-pub-display'>{props.title}</h1>
                  <p className='cg-pub-lead mt-3.5'>{props.description}</p>
                </div>
                {props.search}
              </header>
            </div>
            {props.children}
          </main>
        </PageTransition>
        <PublicSiteFooter />
      </div>
    </PublicLayout>
  )
}
