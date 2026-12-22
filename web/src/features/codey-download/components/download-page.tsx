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
import { ArrowRight01Icon, ExternalLinkIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { PublicLayout } from '@/components/layout'
import { Reveal } from '@/components/reveal'
import { toIntlLocale } from '@/i18n/languages'

import {
  fetchLatestRelease,
  RELEASES_ALL_URL,
  RELEASES_PAGE_URL,
} from '../api'
import { detectPlatform } from '../lib/platform'
import { DownloadCard } from './download-card'
import { PlatformList } from './platform-list'

const NEXT_STEPS = [
  'Install the package and open CodeY',
  'Choose local models, official models, or your own provider',
  'Give a Bot its first task and approve key actions',
] as const

export function CodeyDownloadPage(props: { archOverride?: 'arm64' | 'x64' | null }) {
  const { t, i18n } = useTranslation()
  const archOverride = props.archOverride ?? null
  const query = useQuery({
    queryKey: ['codey-download-latest-release'],
    queryFn: fetchLatestRelease,
    retry: 1,
    staleTime: 5 * 60 * 1000,
    meta: { errorToast: false },
  })
  const hints =
    typeof navigator === 'undefined'
      ? {}
      : {
          userAgentData: (navigator as Navigator & {
            userAgentData?: { platform?: string; architecture?: string }
          }).userAgentData,
          platform: navigator.platform,
          userAgent: navigator.userAgent,
          maxTouchPoints: navigator.maxTouchPoints,
        }
  const detected = detectPlatform(hints)
  if (archOverride) {
    detected.architecture = archOverride
    detected.confident = true
  }
  const release = query.data ?? null
  const locale = toIntlLocale(i18n.resolvedLanguage ?? i18n.language)

  return (
    <PublicLayout showMainContainer={false}>
      <article data-product='codey' className='cg-download-page'>
        <main>
          <Reveal className='cg-download-hero'>
            <p className='cg-download-kicker'>
              <span aria-hidden='true' className='cg-codey-eyebrow-dot' />
              {t('CodeY · personal AI companion workspace')}
              <img src='/codey-mark.svg' alt='' className='cg-download-mark' />
            </p>
            <h1>{t('Download CodeY')}</h1>
            <p className='cg-download-lead'>
              {t(
                'Desktop app for persistent Bot companions. Sign-in is optional; local models and custom providers work without an account.'
              )}
            </p>
            <div className='cg-download-version'>
              {release?.version ? (
                <>
                  <span>v{release.version}</span>
                  <span aria-hidden='true'>·</span>
                  <span>
                    {t('Released {{date}}', {
                      date: new Intl.DateTimeFormat(locale, {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        timeZone: 'UTC',
                      }).format(new Date(release.publishedAt)),
                    })}
                  </span>
                </>
              ) : (
                <span>{t('Loading latest release...')}</span>
              )}
            </div>
          </Reveal>

          <Reveal className='cg-download-main' delay={80}>
            <DownloadCard
              release={release}
              detected={detected}
              archOverride={archOverride}
            />
            {query.isError && (
              <p className='cg-download-fallback'>
                {t('Release details are unavailable. Downloads still work.')}{' '}
                <a href={RELEASES_PAGE_URL} rel='noreferrer'>
                  {t('Open GitHub Releases')}
                </a>
              </p>
            )}
          </Reveal>

          {release && (
            <Reveal className='cg-download-section'>
              <PlatformList release={release} />
            </Reveal>
          )}

          <Reveal className='cg-download-section'>
            <section className='cg-download-next' aria-labelledby='cg-download-next-heading'>
              <div>
                <h2 id='cg-download-next-heading'>
                  {t('After installation')}
                </h2>
                <p>
                  {t('Three steps to your first finished result')}
                </p>
              </div>
              <ol>
                {NEXT_STEPS.map((step, index) => (
                  <li key={step}>
                    <span aria-hidden='true'>0{index + 1}</span>
                    <span>{t(step)}</span>
                  </li>
                ))}
              </ol>
              <div className='cg-download-resources'>
                <a href='/docs/codey' className='cg-download-link'>
                  {t('Read the installation guide')}
                  <HugeiconsIcon icon={ArrowRight01Icon} aria-hidden='true' />
                </a>
                <a
                  href={RELEASES_PAGE_URL}
                  rel='noreferrer'
                  className='cg-download-link'
                >
                  {t('Release notes')}
                  <HugeiconsIcon icon={ExternalLinkIcon} aria-hidden='true' />
                </a>
                <a
                  href={RELEASES_ALL_URL}
                  rel='noreferrer'
                  className='cg-download-link'
                >
                  {t('All releases')}
                  <HugeiconsIcon icon={ExternalLinkIcon} aria-hidden='true' />
                </a>
              </div>
            </section>
          </Reveal>
        </main>
      </article>
    </PublicLayout>
  )
}
