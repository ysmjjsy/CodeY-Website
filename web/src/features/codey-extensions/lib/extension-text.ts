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
import type { AdminLocalizedText } from '../types'

export { resolveMarketText as adminText } from '../../codey-market/lib/market-localized-text'

/** The single base locale the simplified form writes into. The server mirrors
    it into the other base language for the v1 contract. */
export function formLocale(language: string): string {
  return language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
}

/** Compose a single-language map for a new extension or release. */
export function singleLocalized(
  value: string,
  locale: string
): Record<string, string> {
  const trimmed = value.trim()
  return trimmed ? { [locale]: trimmed } : {}
}

/** Update one locale in an existing map, preserving other locales. */
export function mergeLocalized(
  original: AdminLocalizedText | undefined,
  value: string,
  locale: string
): Record<string, string> {
  const map: Record<string, string> =
    typeof original === 'object' && original !== null ? { ...original } : {}
  const trimmed = value.trim()
  if (trimmed) map[locale] = trimmed
  else delete map[locale]
  return map
}

/** Read one locale out of a stored map-or-string for form editing. */
export function localizedField(
  value: AdminLocalizedText | undefined,
  locale: string
): string {
  if (!value) return ''
  if (typeof value === 'string') return locale === 'en' ? value : ''
  return value[locale] ?? ''
}
