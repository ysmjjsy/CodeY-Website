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

/** A shared, left-aligned directory frame for public discovery pages. */
export function PublicCatalogLayout(props: PublicCatalogLayoutProps) {
  return (
    <PublicLayout showMainContainer={false}>
      <div className='relative'>
        <PublicAmbientGlow />
        <PageTransition>
          <main className='relative mx-auto w-full max-w-[1440px] px-4 pt-24 pb-16 sm:px-6 sm:pt-28 lg:px-10'>
            <header className='border-border/80 grid gap-6 border-b pb-8 lg:grid-cols-[minmax(0,1fr)_minmax(320px,520px)] lg:items-end lg:gap-12 lg:pb-10'>
              <div className='max-w-2xl'>
                {props.eyebrow && (
                  <p className='text-primary-strong mb-2.5 inline-flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.12em] uppercase'>
                    <span
                      aria-hidden='true'
                      className='bg-primary size-1.5 rounded-full'
                    />
                    {props.eyebrow}
                  </p>
                )}
                <h1 className='text-[clamp(2rem,3.6vw,3.125rem)] leading-[1.1] font-semibold tracking-[-0.035em] text-balance'>
                  {props.title}
                </h1>
                <p className='text-muted-foreground mt-3.5 max-w-xl text-sm leading-7 text-pretty sm:text-[15px]'>
                  {props.description}
                </p>
              </div>
              {props.search}
            </header>
            {props.children}
          </main>
        </PageTransition>
        <PublicSiteFooter />
      </div>
    </PublicLayout>
  )
}
