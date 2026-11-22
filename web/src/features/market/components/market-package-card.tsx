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
import {
  ArrowRight,
  BadgeCheck,
  Boxes,
  CalendarClock,
  Coins,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PriceFigure } from '@/components/price-figure'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatQuota } from '@/lib/format'

import type { PublicTokenPackage } from '../../token-package/types'

interface MarketPackageCardProps {
  pkg: PublicTokenPackage
  onOpen: (pkg: PublicTokenPackage) => void
}

function lowestSKU(pkg: PublicTokenPackage) {
  const skus = pkg.active_version?.skus || []
  if (skus.length === 0) return undefined
  return skus.reduce((lowest, sku) =>
    sku.price_quota < lowest.price_quota ? sku : lowest
  )
}

function sellerInitials(name: string) {
  const trimmed = name.trim()
  return trimmed === '' ? '—' : trimmed.slice(0, 2).toUpperCase()
}

/**
 * How the package prices calls against the platform price, said once.
 * A spread of multipliers reads as a range; 100% is the platform price itself.
 */
function platformShare(
  models: { multiplier: number }[],
  t: (key: string, options?: Record<string, unknown>) => string
): string {
  const shares = models
    .map((spec) => spec.multiplier)
    .filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => Math.round(value * 100))
  if (shares.length === 0) return ''
  const min = Math.min(...shares)
  const max = Math.max(...shares)
  if (min === 100 && max === 100) return t('Platform price')
  const percent = min === max ? String(min) : t('{{min}}–{{max}}', { min, max })
  return t('{{percent}}% of the platform price', { percent })
}

export function MarketPackageCard(props: MarketPackageCardProps) {
  const { t } = useTranslation()
  const models = props.pkg.active_version?.models || []
  const firstSKU = lowestSKU(props.pkg)
  const description = props.pkg.description || props.pkg.subtitle
  const visibleModels = models.slice(0, 2)
  const remainingModels = models.length - visibleModels.length

  return (
    <article className='ledger-package'>
      <div className='ledger-package-top'>
        <span className='ledger-seller-mark' aria-hidden='true'>
          {sellerInitials(props.pkg.seller_name)}
        </span>
        <div className='ledger-package-title'>
          <strong>{props.pkg.title}</strong>
          <span>{props.pkg.subtitle || props.pkg.seller_name}</span>
        </div>
        <Badge
          variant={props.pkg.degraded ? 'warning' : 'success'}
          className='ledger-package-status h-5 px-1.5 text-[10px] font-normal'
        >
          {props.pkg.degraded
            ? t('Some models unavailable')
            : t('Verified seller')}
        </Badge>
      </div>

      {description && <p className='ledger-package-desc'>{description}</p>}

      <PriceFigure
        layout='stack'
        items={[
          {
            label: t('From'),
            amount: firstSKU
              ? formatQuota(firstSKU.price_quota)
              : t('Unavailable'),
            note: platformShare(models, t),
          },
        ]}
      />

      <Button
        className='h-10 w-full rounded-full'
        onClick={() => props.onOpen(props.pkg)}
      >
        {t('View and buy')}
        <ArrowRight aria-hidden='true' />
      </Button>

      <ul className='ledger-package-features'>
        {visibleModels.map((spec) => (
          <li key={spec.model}>
            <Boxes aria-hidden='true' />
            <span className='is-model'>{spec.model}</span>
          </li>
        ))}
        {remainingModels > 0 && (
          <li>
            <Boxes aria-hidden='true' />
            <span>{t('+{{count}} models', { count: remainingModels })}</span>
          </li>
        )}
        <li>
          <Coins aria-hidden='true' />
          <span>{t('Credit')}</span>
          <span className='is-value'>
            {firstSKU ? formatQuota(firstSKU.credit_quota) : t('Unavailable')}
          </span>
        </li>
        <li>
          <CalendarClock aria-hidden='true' />
          <span>{t('Validity')}</span>
          <span className='is-value'>
            {firstSKU ? t('{{days}} days', { days: firstSKU.valid_days }) : '—'}
          </span>
        </li>
        <li>
          <BadgeCheck aria-hidden='true' />
          <span>{t('Seller')}</span>
          <span className='is-value'>{props.pkg.seller_name}</span>
        </li>
      </ul>
    </article>
  )
}

export function MarketPackageRow(props: MarketPackageCardProps) {
  const { t } = useTranslation()
  const models = props.pkg.active_version?.models || []
  const skus = props.pkg.active_version?.skus || []
  const firstSKU = lowestSKU(props.pkg)

  const credits = skus.map((sku) => sku.credit_quota)
  let creditLabel = '—'
  if (credits.length > 0) {
    const min = Math.min(...credits)
    const max = Math.max(...credits)
    creditLabel =
      min === max
        ? formatQuota(min)
        : `${formatQuota(min)} – ${formatQuota(max)}`
  }

  const days = [...new Set(skus.map((sku) => sku.valid_days))]
  let validityLabel = '—'
  if (days.length === 1) {
    validityLabel = t('{{days}} days', { days: days[0] })
  } else if (days.length > 1) {
    validityLabel = `${Math.min(...days)}–${Math.max(...days)} ${t('days')}`
  }

  const modelLabel =
    models.length === 0
      ? '—'
      : `${models
          .slice(0, 2)
          .map((spec) => spec.model)
          .join(', ')}${
          models.length > 2
            ? ` ${t('+{{count}} models', { count: models.length - 2 })}`
            : ''
        }`

  return (
    <tr>
      <td>
        <div className='pkg-cell'>
          <span className='ledger-seller-mark' aria-hidden='true'>
            {sellerInitials(props.pkg.seller_name)}
          </span>
          <span>
            <strong>{props.pkg.title}</strong>
            <span>{props.pkg.subtitle || props.pkg.seller_name}</span>
          </span>
        </div>
      </td>
      <td>
        <span className='ledger-package-seller'>
          <BadgeCheck aria-hidden='true' />
          <span>{props.pkg.seller_name}</span>
        </span>
      </td>
      <td className='model-cell'>{modelLabel}</td>
      <td className='num'>
        <PriceFigure
          align='end'
          items={[
            {
              label: t('From'),
              amount: firstSKU
                ? formatQuota(firstSKU.price_quota)
                : t('Unavailable'),
              note: platformShare(models, t),
            },
          ]}
        />
      </td>
      <td className='num'>{creditLabel}</td>
      <td>{validityLabel}</td>
      <td className='is-action'>
        <Button
          variant='outline'
          size='sm'
          onClick={() => props.onOpen(props.pkg)}
        >
          {t('View and buy')}
        </Button>
      </td>
    </tr>
  )
}
