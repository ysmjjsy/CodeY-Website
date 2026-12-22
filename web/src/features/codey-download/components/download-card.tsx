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
import { ArrowRight01Icon, Download01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { toIntlLocale } from '@/i18n/languages'

import type { CodeyRelease, CodeyReleaseAsset } from '../api'
import {
  formatSize,
  recommendAsset,
  type DetectedPlatform,
} from '../lib/platform'

interface DownloadCardProps {
  release: CodeyRelease | null
  detected: DetectedPlatform
  archOverride: 'arm64' | 'x64' | null
}

function DownloadAction(props: { asset: CodeyReleaseAsset }) {
  const { t } = useTranslation()
  return (
    <Button size='lg' render={<a href={props.asset.downloadUrl} />}>
      <HugeiconsIcon icon={Download01Icon} aria-hidden='true' />
      {t('Download package')}
    </Button>
  )
}

export function DownloadCard(props: DownloadCardProps) {
  const { t, i18n } = useTranslation()
  const { release, detected, archOverride } = props

  if (!release) {
    return (
      <section aria-busy='true' aria-label={t('Loading download...')}>
        <Skeleton className='h-4 w-48' />
        <Skeleton className='mt-4 h-10 w-full' />
        <Skeleton className='mt-3 h-8 w-40' />
      </section>
    )
  }

  const recommendation = recommendAsset(release, detected)
  const asset = recommendation.asset
  const otherArchitecture = detected.architecture === 'arm64' ? 'x64' : 'arm64'
  const locale = toIntlLocale(i18n.resolvedLanguage ?? i18n.language)
  let detectedLabel = 'Linux · x64'
  if (recommendation.platform === 'macos') {
    detectedLabel =
      detected.architecture === 'arm64'
        ? 'macOS · Apple Silicon'
        : 'macOS · Intel'
  } else if (recommendation.platform === 'windows') {
    detectedLabel = 'Windows · x64'
  }

  return (
    <section className='cg-download-primary' aria-labelledby='cg-download-heading'>
      <p className='cg-download-detected'>
        <HugeiconsIcon
          icon={Download01Icon}
          aria-hidden='true'
          className='size-4'
        />
        {detected.confident
          ? t('Detected: {{platform}}', { platform: detectedLabel })
          : t('Showing a common build · choose another platform below')}
      </p>
      <h2 id='cg-download-heading' className='cg-download-filename'>
        {asset?.name ?? t('View all builds')}
      </h2>
      <p className='cg-download-filemeta'>
        {asset ? formatSize(asset.size, locale) : ''}
      </p>
      <div className='cg-download-actions'>
        {asset ? (
          <DownloadAction asset={asset} />
        ) : (
          <Button size='lg' render={<a href='https://github.com/ysmjjsy/CodeY-Releases/releases/latest' />}>
            {t('View all builds')}
          </Button>
        )}
        {recommendation.platform === 'macos' && (
          <Link
            to='/products/codey/download'
            search={{ arch: otherArchitecture }}
            className='cg-download-link'
          >
            {t(otherArchitecture === 'arm64' ? 'Apple Silicon build' : 'Intel build')}
            <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden='true' />
          </Link>
        )}
        {archOverride && (
          <Link to='/products/codey/download' className='cg-download-link'>
            {t('Clear selection')}
          </Link>
        )}
        {asset?.signatureUrl && (
          <a
            href={asset.signatureUrl}
            className='cg-download-link'
            rel='noreferrer'
          >
            {t('Signature file')}
          </a>
        )}
      </div>
    </section>
  )
}
