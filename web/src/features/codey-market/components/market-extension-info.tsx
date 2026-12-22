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
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { toIntlLocale } from '@/i18n/languages'

import {
  MARKET_CATEGORY_LABEL_KEYS,
  MARKET_KIND_LABEL_KEYS,
} from '../constants'
import { marketIcon } from '../lib/market-icons'
import { resolveMarketText } from '../lib/market-localized-text'
import type { MarketExtensionDetail, MarketRelease } from '../types'
import { MarketDownloadAction } from './market-download-action'
import { MarketInstallGuide } from './market-install-guide'
import { MarketPayloadFacts } from './market-payload-facts'
import { MarketVersionsList } from './market-versions-list'

export function MarketExtensionInfo(props: {
  extension: MarketExtensionDetail
  releases: MarketRelease[]
}) {
  const extension = props.extension
  const releases = props.releases
  const latest = releases[0]
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage || i18n.language
  const locale = toIntlLocale(language)
  const name = resolveMarketText(
    extension.displayName,
    language,
    extension.extensionId
  )
  const summary = resolveMarketText(extension.summary, language)
  const description = resolveMarketText(extension.description, language)
  const publisher = resolveMarketText(extension.publisher, language)
  const categoryKey =
    extension.category &&
    Object.hasOwn(MARKET_CATEGORY_LABEL_KEYS, extension.category)
      ? MARKET_CATEGORY_LABEL_KEYS[extension.category]
      : undefined
  const updatedAt = extension.updatedAt ? new Date(extension.updatedAt) : null

  return (
    <div className='cg-market-detail-layout'>
      <div>
        <header className='cg-market-detail-head'>
          <span aria-hidden='true' className='cg-market-detail-icon'>
            <HugeiconsIcon
              icon={marketIcon(extension.icon)}
              className='size-8'
            />
          </span>
          <div className='min-w-0'>
            <h1 className='cg-market-detail-title'>{name}</h1>
            {summary && <p className='cg-market-detail-summary'>{summary}</p>}
            <div className='cg-market-badge-row'>
              <Badge variant='outline'>
                {t(MARKET_KIND_LABEL_KEYS[extension.kind])}
              </Badge>
              {extension.featured && (
                <Badge variant='secondary' className='text-(--product)'>
                  {t('Featured')}
                </Badge>
              )}
              {publisher && <Badge variant='secondary'>{publisher}</Badge>}
              {extension.category && (
                <Badge variant='outline'>
                  {categoryKey ? t(categoryKey) : extension.category}
                </Badge>
              )}
            </div>
          </div>
        </header>

        {description && (
          <section className='cg-market-section' aria-label={t('What it does')}>
            <h2>{t('What it does')}</h2>
            <p>{description}</p>
          </section>
        )}

        {extension.screenshots?.map(
          (assetId, index) =>
            /^med_[a-z0-9]+$/.test(assetId) && (
              <img
                key={assetId}
                loading='lazy'
                className='cg-market-screenshot'
                alt={t('Screenshot {{number}}', { number: index + 1 })}
                src={`/api/codey/market/v1/media/${assetId}`}
              />
            )
        )}

        {latest && (
          <section className='cg-market-section'>
            <h2>{t('Version and compatibility')}</h2>
            <div className='cg-market-fact-grid'>
              <div className='cg-market-fact'>
                <dt>{t('Version')}</dt>
                <dd className='font-mono'>v{latest.version}</dd>
              </div>
              {latest.minCodeYVersion && (
                <div className='cg-market-fact'>
                  <dt>{t('Requires')}</dt>
                  <dd>
                    {t('CodeY {{version}} or later', {
                      version: latest.minCodeYVersion,
                    })}
                  </dd>
                </div>
              )}
            </div>
            {latest.payload && (
              <div className='mt-4'>
                <MarketPayloadFacts payload={latest.payload} />
              </div>
            )}
            {latest.targets && latest.targets.length > 0 && (
              <p>
                {t('Platforms')}: {latest.targets.join(', ')}
              </p>
            )}
            {updatedAt && !Number.isNaN(updatedAt.getTime()) && (
              <p>
                {t('Listing updated')}:{' '}
                {new Intl.DateTimeFormat(locale, {
                  dateStyle: 'medium',
                }).format(updatedAt)}
              </p>
            )}
          </section>
        )}

        <section className='cg-market-section'>
          <h2>{t('Versions')}</h2>
          <div className='mt-4'>
            <MarketVersionsList releases={releases} />
          </div>
        </section>
      </div>

      <aside className='cg-market-install-panel' aria-label={t('Install')}>
        <h2>{t('Install in three steps')}</h2>
        <div className='cg-market-install-steps'>
          <div className='cg-market-install-step'>
            <span className='cg-market-install-step-number' aria-hidden='true'>
              1
            </span>
            <p>
              <span className='sr-only'>{t('Step 1')}: </span>
              {t('Find it in the CodeY catalog')}
            </p>
          </div>
          <div className='cg-market-install-step'>
            <span className='cg-market-install-step-number' aria-hidden='true'>
              2
            </span>
            <p>
              <span className='sr-only'>{t('Step 2')}: </span>
              {t(
                'Open the package in CodeY and confirm the permissions before enabling it.'
              )}
            </p>
          </div>
          <div className='cg-market-install-step'>
            <span className='cg-market-install-step-number' aria-hidden='true'>
              3
            </span>
            <p>
              <span className='sr-only'>{t('Step 3')}: </span>
              {t('Open this extension')}
            </p>
          </div>
        </div>
        <div className='cg-market-install-action'>
          <MarketInstallGuide
            kind={extension.kind}
            extensionId={extension.extensionId}
            releaseId={latest?.releaseId}
          />
        </div>
        <div className='cg-market-install-action'>
          <MarketDownloadAction
            key={latest?.releaseId}
            release={latest}
            distribution={extension.distribution}
            kind={extension.kind}
          />
        </div>
      </aside>
    </div>
  )
}
