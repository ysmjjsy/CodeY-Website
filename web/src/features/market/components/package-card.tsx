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
 * Market package card — quartz port of the purchase prototype's .pkg-card.
 * Zero vermilion on the browse screen (CTA budget): the buy button is
 * structural ink; the only red of the purchase flow is the ticket's
 * slide-confirm flip.
 */
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatQuota } from '@/lib/format'

import type { PackageSKU, PublicTokenPackage } from '../../token-package/types'

interface MarketPackageCardProps {
  pkg: PublicTokenPackage
  onOpen: (pkg: PublicTokenPackage) => void
}

function lowestSKU(pkg: PublicTokenPackage): PackageSKU | undefined {
  const skus = pkg.active_version?.skus || []
  if (skus.length === 0) return undefined
  return skus.reduce((lowest, sku) =>
    sku.price_quota < lowest.price_quota ? sku : lowest
  )
}

const VISIBLE_MODEL_TAGS = 4

export function MarketPackageCard(props: MarketPackageCardProps) {
  const { t } = useTranslation()
  const models = props.pkg.active_version?.models || []
  const firstSKU = lowestSKU(props.pkg)
  const visibleModels = models.slice(0, VISIBLE_MODEL_TAGS)
  const remainingModels = models.length - visibleModels.length

  return (
    <article className='cg-pkg-card'>
      <div className='cg-pk-seller'>
        <span className='cg-pk-avatar' aria-hidden='true'>
          {props.pkg.seller_name.trim().slice(0, 1) || '—'}
        </span>
        <span className='min-w-0 truncate'>{props.pkg.seller_name}</span>
        {props.pkg.degraded && (
          <Badge
            variant='warning'
            className='ms-auto h-5 px-1.5 text-[10px] font-normal'
          >
            {t('Some models unavailable')}
          </Badge>
        )}
      </div>

      <span className='cg-pk-title'>{props.pkg.title}</span>
      {props.pkg.subtitle !== '' && (
        <span className='text-muted-foreground -mt-1 line-clamp-1 text-xs'>
          {props.pkg.subtitle}
        </span>
      )}

      <div className='cg-pk-models'>
        {visibleModels.map((spec) => (
          <span key={spec.model} className='cg-tag'>
            {spec.model}
          </span>
        ))}
        {remainingModels > 0 && (
          <span className='cg-tag'>+{remainingModels}</span>
        )}
      </div>

      <div className='cg-pk-foot'>
        <span className='cg-pk-price'>
          {firstSKU ? formatQuota(firstSKU.price_quota) : '—'}
          {firstSKU && (
            <small>
              {' / '}
              {formatQuota(firstSKU.credit_quota)}
              {' · '}
              {t('{{days}} days', { days: firstSKU.valid_days })}
            </small>
          )}
        </span>
        <span className='cg-pk-spacer' />
        <Button
          size='sm'
          className='cg-btn-ink'
          onClick={() => props.onOpen(props.pkg)}
        >
          {t('View and buy')}
        </Button>
      </div>
    </article>
  )
}
