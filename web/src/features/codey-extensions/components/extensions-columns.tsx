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
import type { ColumnDef } from '@tanstack/react-table'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { LongText } from '@/components/long-text'
import { Badge } from '@/components/ui/badge'
import { toIntlLocale } from '@/i18n/languages'

import { ADMIN_STATUS_LABELS, KIND_LABEL_KEYS } from '../constants'
import { adminText } from '../lib/extension-text'
import type { AdminExtension } from '../types'

function formatAdminDate(
  value: string | undefined,
  locale: string | undefined
): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date)
}

export function useExtensionColumns(): ColumnDef<AdminExtension, unknown>[] {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage || i18n.language
  const locale = toIntlLocale(language)

  return useMemo<ColumnDef<AdminExtension, unknown>[]>(
    () => [
      {
        accessorKey: 'displayName',
        header: t('Name'),
        cell: ({ row }) => {
          const ext = row.original
          const name = adminText(ext.displayName, language, ext.slug)
          return (
            <div className='flex min-w-[160px] flex-col gap-0.5'>
              <LongText className='text-sm font-medium'>{name}</LongText>
              {ext.featured ? (
                <span className='text-muted-foreground text-xs'>
                  {t('Featured')}
                </span>
              ) : null}
            </div>
          )
        },
      },
      {
        accessorKey: 'kind',
        header: t('Kind'),
        cell: ({ row }) => (
          <Badge variant='outline'>
            {t(KIND_LABEL_KEYS[row.original.kind] ?? row.original.kind)}
          </Badge>
        ),
        size: 90,
      },
      {
        accessorKey: 'latestVersion',
        header: t('Version'),
        cell: ({ row }) => (
          <span className='font-mono text-xs'>
            {row.original.latestVersion ?? '—'}
          </span>
        ),
        size: 100,
      },
      {
        accessorKey: 'status',
        header: t('Status'),
        cell: ({ row }) => {
          const config = ADMIN_STATUS_LABELS[row.original.status] ?? {
            labelKey: row.original.status,
            variant: 'outline' as const,
          }
          return <Badge variant={config.variant}>{t(config.labelKey)}</Badge>
        },
        size: 110,
      },
      {
        accessorKey: 'updatedAt',
        header: t('Updated'),
        cell: ({ row }) => (
          <span className='text-muted-foreground text-xs'>
            {formatAdminDate(row.original.updatedAt, locale)}
          </span>
        ),
        size: 110,
      },
    ],
    [t, language, locale]
  )
}
