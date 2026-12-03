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
import { Link, useRouterState } from '@tanstack/react-router'
import {
  Activity,
  KeyRound,
  Package,
  Store,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useStatus } from '@/hooks/use-status'
import { cn } from '@/lib/utils'

type BottombarSeat = {
  url: string
  labelKey: string
  icon: LucideIcon
}

/**
 * Console mobile quick navigation — the glass bottombar.
 *
 * One shell, three endpoints: the desktop sidebar and the tablet rail cover
 * the full console information architecture, while phones (<768px) get the
 * five consumer destinations as thumb-reach seats. Everything else (admin
 * sections, nested views) stays reachable through the topbar trigger, which
 * opens the full navigation sheet.
 *
 * Seat order mirrors the purchase-flow prototype: overview · market · keys ·
 * packages · wallet. Market-gated seats drop out entirely when the token
 * package market is disabled, so the bar never shows dead ends.
 */
export function ConsoleBottombar() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const marketEnabled = Boolean(status?.token_package_enabled)

  const seats: BottombarSeat[] = [
    { url: '/dashboard/overview', labelKey: 'Overview', icon: Activity },
    ...(marketEnabled
      ? [{ url: '/market', labelKey: 'Market', icon: Store }]
      : []),
    { url: '/keys', labelKey: 'API Keys', icon: KeyRound },
    ...(marketEnabled
      ? [{ url: '/my-packages', labelKey: 'Packages', icon: Package }]
      : []),
    { url: '/wallet', labelKey: 'Wallet', icon: Wallet },
  ]

  return (
    <nav
      data-slot='console-bottombar'
      aria-label={t('Quick navigation')}
      className={cn('cg-bb md:hidden')}
    >
      {seats.map((seat) => {
        const current =
          pathname === seat.url || pathname.startsWith(`${seat.url}/`)
        return (
          <Link
            key={seat.url}
            to={seat.url as string}
            className='cg-bb-item'
            aria-current={current ? 'page' : undefined}
          >
            <seat.icon className='icon' aria-hidden='true' />
            <span className='label'>{t(seat.labelKey)}</span>
          </Link>
        )
      })}
    </nav>
  )
}
