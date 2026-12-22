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
import { toIntlLocale } from '@/i18n/languages'

import type { MarketLocalizedText } from '../types'

export function resolveMarketText(
  value: MarketLocalizedText | null | undefined,
  language: string,
  fallback = ''
): string {
  if (typeof value === 'string') return value.trim() ? value : fallback
  if (!value) return fallback
  const texts = new Map<string, string>()
  for (const [locale, text] of Object.entries(value)) {
    const tag = toIntlLocale(locale.replaceAll('_', '-'))?.toLowerCase()
    if (tag && typeof text === 'string' && text.trim()) texts.set(tag, text)
  }
  const tag = toIntlLocale(language.replaceAll('_', '-'))?.toLowerCase() ?? ''
  const primary = tag.split('-')[0]
  const sibling = [...texts.keys()]
    .sort()
    .find((key) => key.startsWith(`${primary}-`))
  return (
    texts.get(tag) ??
    texts.get(primary) ??
    texts.get(sibling ?? '') ??
    texts.get('en') ??
    texts.get('zh-cn') ??
    fallback
  )
}
