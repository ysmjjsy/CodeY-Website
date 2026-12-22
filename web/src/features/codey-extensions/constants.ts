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
import { RELEASE_STATUS } from './types'

export const ADMIN_PAGE_SIZE = 20

/** Admin list statuses collapse the internal lifecycle into the three states
    an operator cares about. Values are i18n keys; render through t(). */
export const ADMIN_STATUS_LABELS: Record<
  string,
  {
    labelKey: string
    variant: 'success' | 'secondary' | 'destructive'
  }
> = {
  draft: { labelKey: 'Validation failed', variant: 'destructive' },
  listed: { labelKey: 'Live', variant: 'success' },
  unlisted: { labelKey: 'Unlisted', variant: 'secondary' },
}

export const UPLOAD_LIMIT_BYTES = {
  skill: 10 * 1024 * 1024,
  mcp: 256 * 1024,
  plugin: 50 * 1024 * 1024,
} as const

export const RELEASE_STATUS_LABELS: Record<
  string,
  {
    labelKey: string
    variant:
      | 'default'
      | 'secondary'
      | 'warning'
      | 'destructive'
      | 'success'
      | 'outline'
  }
> = {
  [RELEASE_STATUS.DRAFT]: { labelKey: 'Draft', variant: 'outline' },
  [RELEASE_STATUS.VALIDATING]: { labelKey: 'Validating', variant: 'secondary' },
  [RELEASE_STATUS.INVALID]: {
    labelKey: 'Validation failed',
    variant: 'destructive',
  },
  [RELEASE_STATUS.READY]: { labelKey: 'Validated', variant: 'secondary' },
  [RELEASE_STATUS.PENDING_REVIEW]: {
    labelKey: 'In review',
    variant: 'warning',
  },
  [RELEASE_STATUS.APPROVED]: { labelKey: 'Approved', variant: 'secondary' },
  [RELEASE_STATUS.PUBLISHED]: { labelKey: 'Published', variant: 'default' },
  [RELEASE_STATUS.REJECTED]: { labelKey: 'Rejected', variant: 'destructive' },
  [RELEASE_STATUS.REVOKED]: { labelKey: 'Revoked', variant: 'destructive' },
}

/** Contract enum from contract/v1/catalog.schema.json; the backend rejects
    anything outside this set. */
export {
  MARKET_KIND_LABEL_KEYS as KIND_LABEL_KEYS,
  MARKET_CATEGORY_LABEL_KEYS as CATEGORY_LABEL_KEYS,
  MARKET_PLUGIN_CATEGORIES as CATEGORY_OPTIONS,
} from '../codey-market/constants'

/** Contract enum from contract/v1/catalog.schema.json. */
export const TARGET_OPTIONS = [
  'macos-arm64',
  'macos-x64',
  'windows-x64',
  'windows-arm64',
  'linux-x64',
  'linux-arm64',
] as const
