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
 * Admin console types for `/api/codey/admin/market/v1`. Mirrors the same v1
 * contract as the public market, plus draft/review/release workflow facts.
 */

export type AdminKind = 'skill' | 'mcp' | 'plugin'
export type AdminExtensionStatus = 'draft' | 'listed' | 'unlisted'

export interface AdminLocalizedMap {
  [locale: string]: string
}

export type AdminLocalizedText = string | AdminLocalizedMap

export interface AdminExtension {
  extensionId: string
  kind: AdminKind
  slug: string
  runtimeKey?: string
  distribution?: string
  displayName?: AdminLocalizedText
  summary?: AdminLocalizedText
  publisher?: AdminLocalizedText
  description?: AdminLocalizedText
  category?: string
  icon?: string
  rank?: number
  featured?: boolean
  tags?: string[]
  screenshots?: string[]
  releases?: AdminRelease[]
  publishedReleaseId?: string
  latestVersion?: string
  status: AdminExtensionStatus | string
  editRevision: number
  createdAt?: string
  updatedAt?: string
}

export interface AdminValidationIssue {
  code: string
  field?: string
  message: string
  path?: string
}

export interface AdminValidationReport {
  valid: boolean
  errors: AdminValidationIssue[]
  warnings: AdminValidationIssue[]
  extracted?: Record<string, unknown>
}

export interface AdminRelease {
  releaseId: string
  extensionId?: string
  version: string
  minCodeYVersion?: string
  targets?: string[]
  status: string
  editRevision: number
  validation?: AdminValidationReport
  payloadSha256?: string
  payloadSizeBytes?: number
  catalogRevision?: number
  rejectionReason?: string
  revokeReason?: string
  revokeReasonCode?: string
  approvedBy?: number
  changelog?: AdminLocalizedText
  publishedAt?: string
  createdAt?: string
  updatedAt?: string
}

export interface AdminAuditItem {
  id: number
  action: string
  actorUserId: number
  extensionId?: string
  releaseId?: string
  result: string
  reason?: string
  beforeRevision?: number
  afterRevision?: number
  createdAt: string
}

/** Release statuses the detail view recognizes, mirroring the backend
    vocabulary in model/codey_market.go. */
export const RELEASE_STATUS = {
  DRAFT: 'draft',
  VALIDATING: 'validating',
  INVALID: 'invalid',
  READY: 'ready',
  PENDING_REVIEW: 'pending_review',
  APPROVED: 'approved',
  PUBLISHED: 'published',
  REJECTED: 'rejected',
  REVOKED: 'revoked',
} as const
