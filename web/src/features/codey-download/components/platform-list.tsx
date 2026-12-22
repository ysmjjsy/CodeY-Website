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
import { ArrowUpRightIcon, Download01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'

import type { CodeyPlatform, CodeyRelease } from '../api'
import { formatSize, platformAssetGroups } from '../lib/platform'

const PLATFORM_LABELS: Record<CodeyPlatform, string> = {
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
}

const PLATFORM_ARCHITECTURES: Record<CodeyPlatform, string> = {
  macos: 'Apple Silicon / Intel',
  windows: 'x64 / ARM64',
  linux: 'x86_64',
}

interface PlatformListProps {
  release: CodeyRelease
}

export function PlatformList(props: PlatformListProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage ?? i18n.language)
  const groups = platformAssetGroups(props.release)

  return (
    <section className='cg-download-platforms' aria-labelledby='cg-download-all'>
      <div className='cg-download-section-head'>
        <h2 id='cg-download-all'>{t('All platforms')}</h2>
        <p>{t('Built for macOS, Windows and Linux. Files reflect the latest release.')}</p>
      </div>
      <div className='cg-download-platform-grid'>
        {groups.map((group) => (
          <article key={group.platform} className='cg-download-platform'>
            <h3>{PLATFORM_LABELS[group.platform]}</h3>
            <p className='cg-download-platform-arch'>
              {PLATFORM_ARCHITECTURES[group.platform]}
            </p>
            <ul className='cg-download-assets'>
              {group.assets.map((asset) => (
                <li key={asset.name}>
                  <a
                    href={asset.downloadUrl}
                    rel='noreferrer'
                    className='cg-download-asset-link'
                  >
                    <HugeiconsIcon
                      icon={Download01Icon}
                      aria-hidden='true'
                      className='size-3.5'
                    />
                    <span>{asset.name}</span>
                    <span className='cg-download-asset-size'>
                      {formatSize(asset.size, locale)}
                    </span>
                  </a>
                  {asset.signatureUrl && (
                    <a
                      href={asset.signatureUrl}
                      rel='noreferrer'
                      className='cg-download-asset-sig'
                    >
                      {t('Signature file')}
                      <HugeiconsIcon
                        icon={ArrowUpRightIcon}
                        aria-hidden='true'
                        className='size-3'
                      />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  )
}
