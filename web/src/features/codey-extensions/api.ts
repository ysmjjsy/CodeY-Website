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
import type { QueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'

import { api, type ApiRequestConfig } from '@/lib/api'

import {
  MarketApiError,
  marketErrorCode,
  requireMarketSuccess as requireSuccess,
  type MarketEnvelope as AdminEnvelope,
} from '../codey-market/api'
import type {
  AdminAuditItem,
  AdminExtension,
  AdminKind,
  AdminLocalizedText,
  AdminRelease,
  AdminValidationReport,
} from './types'

export const ADMIN_BASE = '/api/codey/admin/market/v1'
export const adminErrorCode = marketErrorCode

export const mutationConfig: ApiRequestConfig = {
  skipBusinessError: true,
  skipErrorHandler: true,
}

interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export async function listAdminExtensions(query: {
  kind?: AdminKind
  status?: string
  q?: string
  page: number
  pageSize: number
}): Promise<PageResult<AdminExtension>> {
  const params: Record<string, string | number> = {
    page: query.page,
    pageSize: query.pageSize,
  }
  if (query.kind) params.kind = query.kind
  if (query.status) params.status = query.status
  if (query.q) params.q = query.q
  const response = await api.get<AdminEnvelope<PageResult<AdminExtension>>>(
    `${ADMIN_BASE}/extensions`,
    { params }
  )
  return requireSuccess(response.data)
}

export async function getAdminExtension(extensionId: string) {
  const response = await api.get<
    AdminEnvelope<{ extension: AdminExtension; releases?: AdminRelease[] }>
  >(`${ADMIN_BASE}/extensions/${encodeURIComponent(extensionId)}`)
  const { extension, releases } = requireSuccess(response.data)
  return { ...extension, releases: releases ?? extension.releases ?? [] }
}

export async function listAdminAudit(query: {
  page: number
  pageSize: number
}): Promise<PageResult<AdminAuditItem>> {
  const response = await api.get<AdminEnvelope<PageResult<AdminAuditItem>>>(
    `${ADMIN_BASE}/audit`,
    { params: { page: query.page, pageSize: query.pageSize } }
  )
  return requireSuccess(response.data)
}

export interface DirectExtensionInput {
  kind: AdminKind
  slug?: string
  runtimeKey?: string
  displayName: AdminLocalizedText
  summary: AdminLocalizedText
  publisher: AdminLocalizedText
  description?: AdminLocalizedText
  category: string
  icon: string
  tags?: string[]
  rank?: number
  featured?: boolean
}

export interface DirectPublishInput {
  extensionId?: string
  extension?: DirectExtensionInput
  release: {
    version?: string
    minCodeYVersion?: string
    targets?: string[]
    changelog?: AdminLocalizedText
  }
  mcpTemplate?: Record<string, unknown>
}

export interface DirectPublishResult {
  extension: AdminExtension
  release: AdminRelease
}

/**
 * One-step admin publish: the backend validates the package, binds the
 * approval and advances the signed catalog. Skill and plugin archives travel
 * as multipart (`payload` JSON + `file`); MCP sends its connection template
 * as JSON in the same request.
 */
export async function publishAdminDirect(
  input: DirectPublishInput,
  file?: File
): Promise<DirectPublishResult> {
  if (file) {
    const form = new FormData()
    form.append('payload', JSON.stringify(input))
    form.append('file', file)
    const response = await api.post<AdminEnvelope<DirectPublishResult>>(
      `${ADMIN_BASE}/direct-publish`,
      form,
      mutationConfig
    )
    return requireSuccess(response.data)
  }
  const response = await api.post<AdminEnvelope<DirectPublishResult>>(
    `${ADMIN_BASE}/direct-publish`,
    input,
    mutationConfig
  )
  return requireSuccess(response.data)
}

export interface AdminExtensionPatch {
  expectedRevision: number
  displayName?: AdminLocalizedText
  summary?: AdminLocalizedText
  publisher?: AdminLocalizedText
  description?: AdminLocalizedText
  category?: string
  icon?: string
  tags?: string[]
  rank?: number
  featured?: boolean
}

export async function patchAdminExtension(
  extensionId: string,
  input: AdminExtensionPatch
): Promise<{ extension: AdminExtension }> {
  const response = await api.patch<
    AdminEnvelope<{ extension: AdminExtension }>
  >(
    `${ADMIN_BASE}/extensions/${encodeURIComponent(extensionId)}`,
    input,
    mutationConfig
  )
  return requireSuccess(response.data)
}

export async function unlistAdminExtension(
  extensionId: string,
  expectedRevision: number
): Promise<{ extension: AdminExtension }> {
  const response = await api.post<AdminEnvelope<{ extension: AdminExtension }>>(
    `${ADMIN_BASE}/extensions/${encodeURIComponent(extensionId)}/unlist`,
    { expectedRevision },
    mutationConfig
  )
  return requireSuccess(response.data)
}

export async function relistAdminExtension(
  extensionId: string,
  expectedRevision: number
): Promise<{ extension: AdminExtension }> {
  const response = await api.post<AdminEnvelope<{ extension: AdminExtension }>>(
    `${ADMIN_BASE}/extensions/${encodeURIComponent(extensionId)}/relist`,
    { expectedRevision },
    mutationConfig
  )
  return requireSuccess(response.data)
}

/** Extract the validation report attached to a rejected direct publish. */
export function adminValidationReport(
  error: unknown
): AdminValidationReport | undefined {
  if (error instanceof MarketApiError) {
    const data = error.data as
      | { validation?: AdminValidationReport }
      | undefined
    return data?.validation
  }
  if (
    isAxiosError<AdminEnvelope<{ validation?: AdminValidationReport }>>(error)
  ) {
    return error.response?.data?.data?.validation
  }
  return undefined
}

export function invalidateMarket(client: QueryClient) {
  for (const key of [
    'codey-admin-extensions',
    'codey-admin-audit',
    'codey-market-extensions',
    'codey-market-extension',
  ]) {
    void client.invalidateQueries({ queryKey: [key] })
  }
}
