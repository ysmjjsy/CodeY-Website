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
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { toIntlLocale } from '@/i18n/languages'
import { formatTimestampRelative, formatTimestampToDate } from '@/lib/format'
import { translateServerText } from '@/lib/server-error-message'

import {
  changePower,
  deleteInstance,
  openDesktop,
  renameInstance,
} from '../api'
import { deletable, transitioning } from '../constants'
import type { CloudInstance, PowerAction } from '../types'
import { CancelOrder } from './cancel-order'
import { InstanceStatus, Specifications } from './details'
import { OrderDialog } from './order-dialog'

type Action = PowerAction | 'delete' | 'rename' | 'desktop'
export function InstanceCard(props: { instance: CloudInstance; now: number }) {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  const client = useQueryClient()
  const item = props.instance
  // Instance fields are the purchase snapshot, not the current listing.
  const plan = {
    name: item.plan_name,
    spec: item.spec,
    duration_seconds: item.duration_seconds,
    price_quota: item.price_quota,
    review_required: false,
    billing_type: 'paid' as const,
  }
  const [dialog, setDialog] = useState<
    'rename' | 'reset' | 'delete' | 'renew' | null
  >(null)
  const [name, setName] = useState(item.name)
  const action = useMutation({
    mutationFn: async (type: Action) => {
      if (type === 'desktop') return openDesktop(item.id)
      if (type === 'delete') return deleteInstance(item.id)
      if (type === 'rename') {
        await renameInstance(item.id, name.trim())
        return
      }
      await changePower(item.id, type)
    },
    onSuccess: () => setDialog(null),
    onSettled: (_data, _error, type) => {
      if (type !== 'desktop') {
        return client.invalidateQueries({ queryKey: ['cloud', 'instances'] })
      }
    },
  })
  const locked = transitioning.has(item.status) || action.isPending
  const running = item.status === 'running'
  const stopped = item.status === 'stopped'
  const expired = item.status === 'expired'
  const renewable =
    !item.is_free &&
    (running || stopped || expired) &&
    item.duration_seconds > 0
  let deadline = item.expires_at
  const inRetention = deadline > 0 && (expired || deadline <= props.now)
  if (inRetention) deadline += item.retention_days * 86400
  let expiry = t('Unlimited')
  if (deadline > 0) {
    const label = inRetention ? t('Retention ends') : t('Expires at')
    expiry = `${label}: ${formatTimestampToDate(deadline)} (${formatTimestampRelative(deadline, 'seconds', locale)})`
  } else if (!item.first_running_at) expiry = '—'
  return (
    <article className='cg-ent-card wrap-anywhere'>
      <div className='cg-ent-head flex-wrap'>
        <h2 className='cg-ent-title'>{item.name || `#${item.id}`}</h2>
        <Badge variant='secondary'>
          {item.is_free ? t('Free') : t('Paid')}
        </Badge>
        <InstanceStatus status={item.status} />
      </div>
      <Specifications spec={item.spec} />
      <div className='cg-ent-meta'>
        <span>{item.plan_name || `#${item.plan_id}`}</span>
        <span>{expiry}</span>
      </div>
      {item.last_error && (
        <p className='text-destructive text-sm'>
          {translateServerText(t, item.last_error)}
        </p>
      )}
      <div className='flex flex-wrap gap-2'>
        {item.status === 'queued' && <CancelOrder id={item.order_id} />}
        <Button
          size='sm'
          className='cg-btn-ink'
          disabled={locked || !running}
          onClick={() => action.mutate('desktop')}
        >
          {t('Open desktop')}
        </Button>
        <Button
          variant='outline'
          size='sm'
          disabled={locked || (!running && !stopped)}
          onClick={() => action.mutate(running ? 'stop' : 'start')}
        >
          {running ? t('Stop') : t('Start')}
        </Button>
        <Button
          variant='outline'
          size='sm'
          disabled={locked || !running}
          onClick={() => action.mutate('restart')}
        >
          {t('Restart')}
        </Button>
        {!item.is_free && (
          <Button
            variant='outline'
            size='sm'
            disabled={locked || !renewable}
            onClick={() => setDialog('renew')}
          >
            {t('Renew')}
          </Button>
        )}
        <Button
          variant='ghost'
          size='sm'
          disabled={locked}
          onClick={() => {
            setName(item.name)
            setDialog('rename')
          }}
        >
          {t('Rename')}
        </Button>
        <Button
          variant='ghost'
          size='sm'
          disabled={locked || (!running && !stopped)}
          onClick={() => setDialog('reset')}
        >
          {t('Reset')}
        </Button>
        <Button
          variant='ghost'
          size='sm'
          className='text-destructive'
          disabled={locked || !deletable.has(item.status)}
          onClick={() => setDialog('delete')}
        >
          {t('Delete')}
        </Button>
      </div>
      {dialog === 'renew' && renewable && (
        <OrderDialog
          instanceId={item.id}
          plan={plan}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'rename' && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null)
          }}
          title={t('Rename')}
          desc={item.name}
          confirmText={t('Save changes')}
          disabled={locked || !name.trim()}
          isLoading={action.isPending}
          handleConfirm={() => action.mutate('rename')}
        >
          <Input
            aria-label={t('Name')}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </ConfirmDialog>
      )}
      {(dialog === 'delete' || dialog === 'reset') && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null)
          }}
          title={`${dialog === 'delete' ? t('Delete') : t('Reset')} · ${item.name}`}
          desc={
            dialog === 'delete'
              ? t('This permanently deletes the container and its data volume.')
              : t(
                  'Rebuild the container from its original image and keep the data volume?'
                )
          }
          destructive
          disabled={locked}
          isLoading={action.isPending}
          confirmText={t('Confirm')}
          handleConfirm={() => action.mutate(dialog)}
        />
      )}
    </article>
  )
}
