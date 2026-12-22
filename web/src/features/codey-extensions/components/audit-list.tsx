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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { LongText } from '@/components/long-text'
import { SwimPagination } from '@/components/swim-pagination'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toIntlLocale } from '@/i18n/languages'

import { listAdminAudit } from '../api'
import type { AdminAuditItem } from '../types'

const AUDIT_PAGE_SIZE = 20

function formatAuditTime(value: string, locale: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function revisionLine(item: AdminAuditItem, dash: string): string {
  if (item.beforeRevision === undefined && item.afterRevision === undefined) {
    return dash
  }
  return `${item.beforeRevision ?? dash} → ${item.afterRevision ?? dash}`
}

/**
 * Append-only publish/review trail. The audit read is deliberately small —
 * this surface answers "who changed what and why", not full-text search.
 */
export function AuditList() {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.language)
  const [page, setPage] = useState(1)
  const auditQuery = useQuery({
    queryKey: ['codey-admin-audit', page],
    queryFn: () => listAdminAudit({ page, pageSize: AUDIT_PAGE_SIZE }),
    placeholderData: (previous) => previous,
  })

  const items = auditQuery.data?.items ?? []
  const total = auditQuery.data?.total ?? 0

  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-base'>{t('Audit trail')}</CardTitle>
        <CardDescription>
          {t('Reviews and publications, newest first.')}
        </CardDescription>
      </CardHeader>
      <CardContent className='space-y-3'>
        {auditQuery.isError && (
          <ErrorState
            title={t('The audit trail failed to load')}
            onRetry={() => void auditQuery.refetch()}
          />
        )}
        {auditQuery.isLoading && <LoadingState />}
        {auditQuery.isSuccess && items.length === 0 && (
          <EmptyState
            title={t('No audit entries yet')}
            description={t('Review and publish actions will be recorded here.')}
          />
        )}
        {auditQuery.isSuccess && items.length > 0 && (
          <>
            <div className='overflow-x-auto'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('Action')}</TableHead>
                    <TableHead>{t('Actor')}</TableHead>
                    <TableHead>{t('Object')}</TableHead>
                    <TableHead>{t('Revision')}</TableHead>
                    <TableHead>{t('Reason')}</TableHead>
                    <TableHead>{t('Time')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Badge variant='outline'>{item.action}</Badge>{' '}
                        {item.result}
                      </TableCell>
                      <TableCell className='font-mono text-xs'>
                        <LongText className='max-w-32'>
                          {item.actorUserId}
                        </LongText>
                      </TableCell>
                      <TableCell className='font-mono text-xs'>
                        <LongText className='max-w-40'>
                          {item.releaseId ?? item.extensionId ?? '—'}
                        </LongText>
                      </TableCell>
                      <TableCell className='font-mono text-xs whitespace-nowrap'>
                        {revisionLine(item, '—')}
                      </TableCell>
                      <TableCell className='max-w-48 text-xs'>
                        <LongText>{item.reason ?? '—'}</LongText>
                      </TableCell>
                      <TableCell className='text-muted-foreground text-xs whitespace-nowrap'>
                        {formatAuditTime(item.createdAt, locale ?? 'en')}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {total > AUDIT_PAGE_SIZE ? (
              <div className='flex justify-center'>
                <SwimPagination
                  page={page}
                  pageCount={Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE))}
                  onPageChange={setPage}
                  ariaLabel={t('Pagination')}
                  prevLabel={t('Go to previous page')}
                  nextLabel={t('Go to next page')}
                  pageLabel={(target) =>
                    t('Go to page {{page}}', { page: target })
                  }
                />
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  )
}
