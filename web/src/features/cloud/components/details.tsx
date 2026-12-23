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
import { useTranslation } from 'react-i18next'

import { StatusBadge } from '@/components/status-badge'
import { Spinner } from '@/components/ui/spinner'
import { toIntlLocale } from '@/i18n/languages'
import { formatNumber } from '@/lib/format'

import { instanceStates, transitioning } from '../constants'
import type { CloudInstance, CloudSpec } from '../types'

export function Specifications(props: { spec: CloudSpec }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const spec = props.spec
  if (!spec) return <span>{t('Unavailable')}</span>
  return (
    <div className='text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-sm wrap-anywhere'>
      <span>{formatNumber(spec.cpu_cores, locale)} vCPU</span>
      <span>{formatNumber(spec.memory_gb, locale)} GiB RAM</span>
      <span>{spec.disk}</span>
      <span className='font-mono text-xs'>{spec.image}</span>
    </div>
  )
}
export function Duration(props: { seconds: number }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  if (!props.seconds) return t('Unlimited')
  if (props.seconds % 86400 === 0) {
    return t('{{days}} days', {
      days: formatNumber(props.seconds / 86400, locale),
    })
  }
  if (props.seconds % 3600 === 0) {
    return t('{{hours}} hours', {
      hours: formatNumber(props.seconds / 3600, locale),
    })
  }
  return t('{{seconds}} seconds', {
    seconds: formatNumber(props.seconds, locale),
  })
}
export function InstanceStatus(props: { status: CloudInstance['status'] }) {
  const { t } = useTranslation()
  const status = props.status
  if (transitioning.has(status)) {
    return (
      <span
        role='status'
        className='text-muted-foreground inline-flex items-center gap-1 text-sm'
      >
        <Spinner />
        {t(instanceStates[status])}
      </span>
    )
  }
  const warning = status === 'expired' || status === 'failed'
  return (
    <StatusBadge
      copyable={false}
      truncate={false}
      variant={warning ? 'danger' : undefined}
      className={status === 'running' ? 'text-success-strong' : undefined}
      label={t(instanceStates[status])}
    />
  )
}
