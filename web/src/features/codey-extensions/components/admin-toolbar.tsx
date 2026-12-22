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
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ElasticSearch } from '@/components/elastic-search'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useDebounce } from '@/hooks/use-debounce'

import { ADMIN_STATUS_LABELS, KIND_LABEL_KEYS } from '../constants'
import type { AdminExtensionStatus, AdminKind } from '../types'

interface AdminToolbarProps {
  kind?: AdminKind
  status?: AdminExtensionStatus
  q?: string
  onKindChange: (kind?: AdminKind) => void
  onStatusChange: (status?: AdminExtensionStatus) => void
  onQueryChange: (q?: string) => void
}

/**
 * Server-side filter bar for the extension inventory. Kind/status write to
 * the URL immediately; the keyword debounces so each keystroke is not a
 * server round-trip. Both reset pagination in the parent.
 */
export function AdminToolbar(props: AdminToolbarProps) {
  const { t } = useTranslation()
  const [keyword, setKeyword] = useState(props.q ?? '')
  const debouncedKeyword = useDebounce(keyword, 300)

  // Re-sync the input when the URL changes from elsewhere (back/forward).
  useEffect(() => {
    setKeyword(props.q ?? '')
  }, [props.q])

  useEffect(() => {
    if (debouncedKeyword !== (props.q ?? '')) {
      props.onQueryChange(debouncedKeyword || undefined)
    }
    // props.q belongs in neither direction of this effect: it is the target
    // state, not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedKeyword])

  return (
    <div className='flex flex-wrap items-center gap-2'>
      <NativeSelect
        className='w-36'
        aria-label={t('Filter by kind')}
        value={props.kind ?? ''}
        onChange={(event) =>
          props.onKindChange(
            event.target.value === ''
              ? undefined
              : (event.target.value as AdminKind)
          )
        }
      >
        <NativeSelectOption value=''>{t('All kinds')}</NativeSelectOption>
        {(['skill', 'mcp', 'plugin'] as const).map((kind) => (
          <NativeSelectOption key={kind} value={kind}>
            {t(KIND_LABEL_KEYS[kind])}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <NativeSelect
        className='w-36'
        aria-label={t('Filter by status')}
        value={props.status ?? ''}
        onChange={(event) =>
          props.onStatusChange(
            (event.target.value || undefined) as
              | AdminExtensionStatus
              | undefined
          )
        }
      >
        <NativeSelectOption value=''>{t('All statuses')}</NativeSelectOption>
        {Object.entries(ADMIN_STATUS_LABELS).map(([status, meta]) => (
          <NativeSelectOption key={status} value={status}>
            {t(meta.labelKey)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <ElasticSearch
        className='min-w-52 flex-1 sm:max-w-sm'
        placeholder={t('Search by name, slug, or publisher')}
        expandLabel={t('Search')}
        collapseLabel={t('Collapse search')}
        value={keyword}
        onValueChange={setKeyword}
      />
    </div>
  )
}
