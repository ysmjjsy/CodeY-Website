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
/**
 * Public CodeY marketplace types mirroring the v1 contract at
 * `/api/codey/market/v1`. Localized copy travels as BCP-47 maps
 * (`{en, zh-CN, ...}`) or, defensively, as bare legacy strings.
 */

export type MarketLocalizedText = string | Record<string, string>

export type MarketKind = 'skill' | 'mcp' | 'plugin'
export type MarketSort = 'featured' | 'newest' | 'updated'
export type MarketDistribution = 'bundled' | 'market'

export interface MarketSkillPayload {
  format: 'skill-zip'
  sha256?: string
  sizeBytes?: number
  skillName?: string
}

export interface MarketMcpPayload {
  format: 'mcp-json'
  sha256?: string
  sizeBytes?: number
  name?: string
  transport?: string
  url?: string
  authMethod?: string
  headerNames?: string[]
  secretNames?: string[]
}

export interface MarketPluginPayload {
  format: 'plugin-tgz'
  sha256?: string
  sizeBytes?: number
  pluginId?: string
  pluginName?: string
}

export type MarketPayload =
  | MarketSkillPayload
  | MarketMcpPayload
  | MarketPluginPayload

export interface MarketRelease {
  releaseId: string
  version: string
  minCodeYVersion?: string
  targets?: string[]
  publishedAt?: string
  manifestSha256?: string
  changelog?: MarketLocalizedText
  payload?: MarketPayload
}

export interface MarketExtensionListItem {
  extensionId: string
  kind: MarketKind
  slug: string
  distribution?: MarketDistribution
  displayName?: MarketLocalizedText
  summary?: MarketLocalizedText
  publisher?: MarketLocalizedText
  category?: string
  icon?: string
  rank?: number
  featured?: boolean
  tags?: string[]
  latestVersion?: string
  publishedAt?: string
  updatedAt?: string
  targets?: string[]
  minCodeYVersion?: string
  latestRelease?: MarketRelease
}

export interface MarketExtensionDetail {
  extensionId: string
  kind: MarketKind
  slug: string
  distribution?: MarketDistribution
  displayName?: MarketLocalizedText
  summary?: MarketLocalizedText
  publisher?: MarketLocalizedText
  description?: MarketLocalizedText
  category?: string
  icon?: string
  rank?: number
  featured?: boolean
  tags?: string[]
  screenshots?: string[]
  latestVersion?: string
  publishedAt?: string
  updatedAt?: string
}

export interface MarketListQuery {
  kind?: MarketKind
  q?: string
  category?: string
  sort: MarketSort
  page: number
  pageSize: number
  revision?: string
}

export interface MarketListResult {
  catalogRevision: string
  total: number
  page: number
  pageSize: number
  items: MarketExtensionListItem[]
}

export interface MarketDetailResult {
  extension: MarketExtensionDetail
  releases: MarketRelease[]
}

export interface MarketVersionsResult {
  extensionId: string
  slug: string
  versions: MarketRelease[]
}

export interface MarketDownloadResult {
  url: string
  expiresAt?: string
  sha256?: string
  sizeBytes?: number
  format?: string
}
