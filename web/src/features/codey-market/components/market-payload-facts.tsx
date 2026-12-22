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

import type { MarketPayload } from '../types'

interface MarketPayloadFactsProps {
  payload: MarketPayload
}

/**
 * What the release actually contains. For MCP templates only the host, auth
 * method, and the *names* of headers and secrets are shown — a template never
 * carries real values, so nothing sensitive can appear here.
 */
export function MarketPayloadFacts(props: MarketPayloadFactsProps) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const payload = props.payload

  const rows: Array<{ label: string; value: string }> = []

  if (payload.format === 'skill-zip') {
    if (payload.skillName) {
      rows.push({ label: t('Skill name'), value: payload.skillName })
    }
  } else if (payload.format === 'mcp-json') {
    let host = ''
    try {
      if (payload.url) host = new URL(payload.url).host
    } catch {
      /* Never fall back to displaying a raw URL. */
    }
    if (host) rows.push({ label: t('Service host'), value: host })
    if (payload.authMethod) {
      rows.push({
        label: t('Authorization'),
        value: payload.authMethod === 'oauth' ? 'OAuth' : t('Header'),
      })
    }
    if (payload.headerNames && payload.headerNames.length > 0) {
      rows.push({
        label: t('Required headers'),
        value: payload.headerNames.join(', '),
      })
    }
    if (payload.secretNames && payload.secretNames.length > 0) {
      rows.push({
        label: t('Required secret names'),
        value: payload.secretNames.join(', '),
      })
    }
  } else if (payload.format === 'plugin-tgz') {
    if (payload.pluginId) {
      rows.push({ label: t('Plugin ID'), value: payload.pluginId })
    }
  }

  if (typeof payload.sizeBytes === 'number' && payload.sizeBytes > 0) {
    rows.push({
      label: t('Package size'),
      value: formatBytes(payload.sizeBytes, locale),
    })
  }

  if (rows.length === 0) return null

  return (
    <dl className='divide-border/60 divide-y'>
      {rows.map((row) => (
        <div
          key={row.label}
          className='grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-4 gap-y-1 py-2 sm:grid-cols-[10rem_1fr]'
        >
          <dt className='text-muted-foreground text-xs sm:text-sm'>
            {row.label}
          </dt>
          <dd className='min-w-0 font-mono text-xs break-all sm:text-sm'>
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
