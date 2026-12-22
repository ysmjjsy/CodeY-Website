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
import type { MarketKind, MarketSort } from './types'

export const MARKET_PAGE_SIZE = 24

/** Values are i18n keys; always render through t(). */
export const MARKET_KIND_LABEL_KEYS: Record<MarketKind, string> = {
  skill: 'Skill',
  mcp: 'MCP',
  plugin: 'Plugin',
}

export const MARKET_SORT_OPTIONS: ReadonlyArray<{
  value: MarketSort
  labelKey: string
}> = [
  { value: 'featured', labelKey: 'Featured' },
  { value: 'newest', labelKey: 'Newest' },
  { value: 'updated', labelKey: 'Recently updated' },
]

/** The plugin categories the contract shares with the desktop filters. */
export const MARKET_PLUGIN_CATEGORIES = [
  'productivity',
  'dev',
  'research',
  'media',
  'channel',
] as const

export const MARKET_CATEGORY_LABEL_KEYS: Record<string, string> = {
  productivity: 'Productivity',
  dev: 'Development',
  research: 'Research',
  media: 'Media',
  channel: 'Channel',
}
