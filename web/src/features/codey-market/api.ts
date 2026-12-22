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
import { isAxiosError } from 'axios'

import { api, type ApiRequestConfig } from '@/lib/api'
import { createServerError } from '@/lib/server-error-message'

import type {
  MarketDetailResult,
  MarketDownloadResult,
  MarketListQuery,
  MarketListResult,
  MarketVersionsResult,
} from './types'

const MARKET_BASE = '/api/codey/market/v1'

/** Error response `code` emitted by the market service. */
export const MARKET_ERROR_REVISION_CONFLICT = 'revision-conflict'
export const MARKET_ERROR_MARKET_OFFLINE = 'market-offline'
export const MARKET_ERROR_RELEASE_REVOKED = 'release-revoked'
export const MARKET_ERROR_RELEASE_UNAVAILABLE = 'release-unavailable'
export const MARKET_ERROR_NOT_FOUND = 'not-found'

export interface MarketEnvelope<T> {
  success: boolean
  message: string
  data?: T
  code?: string
}

/** Market business failure carrying the machine-readable contract code. */
export class MarketApiError extends Error {
  constructor(
    message: string,
    public code?: string,
    public data?: unknown
  ) {
    super(message)
    this.name = 'MarketApiError'
  }
}

export function marketErrorCode(error: unknown): string | undefined {
  if (error instanceof MarketApiError) return error.code
  if (isAxiosError<MarketEnvelope<unknown>>(error)) {
    return error.response?.data?.code
  }
  return undefined
}

export function requireMarketSuccess<T>(response: MarketEnvelope<T>): T {
  if (!response.success) {
    throw new MarketApiError(
      response.message || 'Market request failed',
      response.code,
      response.data
    )
  }
  if (response.data === undefined || response.data === null) {
    throw createServerError(response)
  }
  return response.data
}

const mutationConfig: ApiRequestConfig = {
  skipBusinessError: true,
  skipErrorHandler: true,
}

export async function listMarketExtensions(
  query: MarketListQuery
): Promise<MarketListResult> {
  const params: Record<string, string | number> = {
    sort: query.sort,
    page: query.page,
    pageSize: query.pageSize,
  }
  if (query.kind) params.kind = query.kind
  if (query.q) params.q = query.q
  if (query.category) params.category = query.category
  if (query.revision) params.revision = query.revision
  const response = await api.get<MarketEnvelope<MarketListResult>>(
    `${MARKET_BASE}/extensions`,
    { params }
  )
  return requireMarketSuccess(response.data)
}

export async function getMarketExtension(
  slug: string
): Promise<MarketDetailResult> {
  const response = await api.get<MarketEnvelope<MarketDetailResult>>(
    `${MARKET_BASE}/extensions/${encodeURIComponent(slug)}`
  )
  return requireMarketSuccess(response.data)
}

export async function getMarketExtensionVersions(
  slug: string
): Promise<MarketVersionsResult> {
  const response = await api.get<MarketEnvelope<MarketVersionsResult>>(
    `${MARKET_BASE}/extensions/${encodeURIComponent(slug)}/versions`
  )
  return requireMarketSuccess(response.data)
}

export async function requestMarketDownload(
  releaseId: string
): Promise<MarketDownloadResult> {
  const response = await api.post<MarketEnvelope<MarketDownloadResult>>(
    `${MARKET_BASE}/releases/${encodeURIComponent(releaseId)}/download`,
    {},
    mutationConfig
  )
  return requireMarketSuccess(response.data)
}
