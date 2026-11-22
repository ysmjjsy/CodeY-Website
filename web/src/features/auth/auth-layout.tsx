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
import { useTranslation } from 'react-i18next'

import { BrandMark } from '@/components/brand-mark'
import { ThemeSwitch } from '@/components/theme-switch'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemConfig } from '@/hooks/use-system-config'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation()
  const { systemName, logo, loading } = useSystemConfig()

  const brandMark = loading ? (
    <Skeleton className='size-8 rounded-md' />
  ) : (
    <BrandMark src={logo} alt={t('Logo')} className='size-8' />
  )
  const brandName = loading ? (
    <Skeleton className='h-4 w-20' />
  ) : (
    <span className='text-sm font-semibold tracking-tight'>{systemName}</span>
  )

  return (
    <div className='codey-auth bg-background text-foreground grid min-h-svh lg:grid-cols-2'>
      {/* Brand rail — shares the Monolith Precision surface and hairline
          system across both light and dark themes so the form stays crisp. */}
      <aside className='border-border bg-sidebar text-sidebar-foreground relative hidden overflow-hidden border-r lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col lg:justify-between lg:p-12'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,currentColor_1px,transparent_1px),linear-gradient(to_bottom,currentColor_1px,transparent_1px)] [background-size:48px_48px] opacity-[0.045] dark:opacity-[0.08]'
        />
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-0'
          style={{
            background: [
              'radial-gradient(ellipse 60% 45% at 22% 18%, color-mix(in oklch, var(--primary) 11%, transparent) 0%, transparent 68%)',
              'radial-gradient(ellipse 50% 42% at 82% 84%, color-mix(in oklch, var(--brand-accent) 8%, transparent) 0%, transparent 66%)',
            ].join(', '),
          }}
        />

        <Link
          to='/'
          className='relative z-10 flex w-fit items-center gap-2.5 transition-opacity hover:opacity-80'
        >
          {brandMark}
          {brandName}
        </Link>

        <div className='relative z-10 max-w-md'>
          <p className='text-primary-strong inline-flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.12em] uppercase'>
            <span
              aria-hidden='true'
              className='bg-primary size-1.5 rounded-full'
            />
            {t('Model Access')}
          </p>
          <h2 className='mt-4 text-3xl leading-[1.15] font-semibold tracking-[-0.03em] text-balance'>
            {t('Every call recorded')}
          </h2>
          <p className='text-muted-foreground mt-4 text-sm leading-7'>
            {t('Powerful API Management Platform')}
          </p>
        </div>

        <div className='border-border text-muted-foreground relative z-10 flex items-center gap-3 border-t pt-5 text-[11px]'>
          <span className='font-mono tracking-[0.12em] uppercase'>
            {t('Full ledger')}
          </span>
          <span aria-hidden='true' className='bg-border h-px flex-1' />
          <span className='font-mono tabular-nums'>
            {new Date().getFullYear()}
          </span>
        </div>
      </aside>

      {/* Form panel */}
      <main className='flex min-h-svh flex-col'>
        <div className='flex items-center justify-between p-4 sm:p-6 lg:justify-end'>
          <Link
            to='/'
            className='flex items-center gap-2.5 transition-opacity hover:opacity-80 lg:hidden'
          >
            {brandMark}
            {brandName}
          </Link>
          <ThemeSwitch />
        </div>
        <div className='flex flex-1 items-center justify-center px-4 pb-12 sm:px-6'>
          <div className='w-full max-w-[420px]'>{children}</div>
        </div>
      </main>
    </div>
  )
}
