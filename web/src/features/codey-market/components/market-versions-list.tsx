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
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { formatBytes } from '@/lib/format'

import { resolveMarketText } from '../lib/market-localized-text'
import type { MarketRelease } from '../types'

interface MarketVersionsListProps {
  releases: MarketRelease[]
}

function releaseDate(
  value: string | undefined,
  locale: string | undefined
): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date)
}

/**
 * Version history of one extension. Changelog copy goes through the same
 * contract localization chain as names and summaries; versions render newest
 * first exactly as the API ordered them (the contract sorts by semver).
 */
export function MarketVersionsList(props: MarketVersionsListProps) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage || i18n.language
  const locale = toIntlLocale(language)

  if (props.releases.length === 0) {
    return (
      <p className='text-muted-foreground text-sm'>
        {t('No versions listed.')}
      </p>
    )
  }

  return (
    <ol className='divide-border/60 divide-y'>
      {props.releases.map((release, index) => {
        const changelog = resolveMarketText(release.changelog, language)
        const date = releaseDate(release.publishedAt, locale)
        const size =
          typeof release.payload?.sizeBytes === 'number'
            ? formatBytes(release.payload.sizeBytes, locale)
            : ''
        return (
          <li key={release.releaseId} className='py-3.5 first:pt-0 last:pb-0'>
            <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
              <span className='font-mono text-sm font-semibold'>
                v{release.version}
              </span>
              {index === 0 && (
                <span className='text-xs font-medium text-(--product)'>
                  {t('Recommended')}
                </span>
              )}
              {date && (
                <time
                  dateTime={release.publishedAt}
                  className='text-muted-foreground text-xs'
                >
                  {date}
                </time>
              )}
              {size && (
                <span className='text-muted-foreground text-xs'>{size}</span>
              )}
              {release.minCodeYVersion && (
                <span className='text-muted-foreground text-xs'>
                  {t('Requires CodeY {{version}} or later', {
                    version: release.minCodeYVersion,
                  })}
                </span>
              )}
            </div>
            {changelog && (
              <p className='text-muted-foreground mt-1.5 text-sm leading-relaxed whitespace-pre-wrap'>
                {changelog}
              </p>
            )}
          </li>
        )
      })}
    </ol>
  )
}
