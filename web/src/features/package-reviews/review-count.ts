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
import { useQuery } from '@tanstack/react-query'
import { t } from 'i18next'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'
import { createServerError } from '@/lib/server-error-message'

import { fetchPendingReviews } from '../token-package/api'

/**
 * The pending-review queue the sidebar badge counts. Only the total matters,
 * so the read is a one-item page — same endpoint and filters as the review
 * workspace itself. `enabled` is the caller's permission gate (market enabled
 * + token_package.review permission); the query must never fire without it.
 */
export const PENDING_PACKAGE_REVIEWS_QUERY_KEY = [
  'pending-package-reviews-count',
] as const

export function usePendingPackageReviewCount(enabled: boolean): number {
  const query = useQuery({
    queryKey: PENDING_PACKAGE_REVIEWS_QUERY_KEY,
    queryFn: async () => {
      const res = await fetchPendingReviews(1, 1)
      if (!res.success) {
        throw createServerError(res, t('Failed to load pending reviews'))
      }
      return res.data?.total ?? 0
    },
    enabled,
    meta: { errorToast: false },
  })
  return query.data ?? 0
}

/**
 * The pending count formatted for a nav badge, or undefined when there is
 * nothing waiting — zero-count entries carry no badge at all.
 */
export function usePendingPackageReviewBadge(
  enabled: boolean
): string | undefined {
  const { i18n } = useTranslation()
  const count = usePendingPackageReviewCount(enabled)
  if (count === 0) return undefined
  return formatNumber(
    count,
    toIntlLocale(i18n.resolvedLanguage || i18n.language)
  )
}
