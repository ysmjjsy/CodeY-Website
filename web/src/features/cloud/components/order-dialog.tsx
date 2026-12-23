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
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Dialog } from '@/components/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatQuota } from '@/lib/format'
import { getServerErrorMessage } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { buyPlan, refreshBalance, renewInstance } from '../api'
import { orderStates } from '../constants'
import { useInstances } from '../hooks/use-instances'
import type { PurchasedPlan } from '../types'
import { CancelOrder } from './cancel-order'
import { Duration, InstanceStatus, Specifications } from './details'

type OrderDialogProps = { plan: PurchasedPlan; onClose: () => void } & (
  | { instanceId: number; planId?: never }
  | { planId: number; instanceId?: never }
)

// Mounted for one purchase or renewal only. A failed response does not prove
// that the server rolled back the charge: all retries keep the same key.
export function OrderDialog(props: OrderDialogProps) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const user = useAuthStore((s) => s.auth.user)
  const [name, setName] = useState('')
  const id = useRef<string | null>(null)
  const busy = useRef(false)
  const plan = props.plan
  const renewal = props.instanceId !== undefined
  const balance = user?.quota ?? 0
  const short = plan.price_quota > balance
  const order = useMutation({
    mutationFn: (key: string) =>
      props.instanceId !== undefined
        ? renewInstance(props.instanceId, key)
        : buyPlan(props.planId, key, name),
    meta: { errorToast: false },
    onSuccess: () => {
      void refreshBalance(user?.id)
      void client.invalidateQueries({ queryKey: ['cloud'] })
    },
    onSettled: () => {
      busy.current = false
    },
  })
  const created = !renewal && order.data?.order.status === 'approved'
  const instances = useInstances(created)
  const polled = instances.data?.find(
    (item) => item.order_id === order.data?.order.id
  )
  const current = polled ?? order.data?.instance
  const close = (open: boolean) => {
    if (!open && !busy.current) props.onClose()
  }
  if (order.data) {
    let title = t(orderStates[order.data.order.status])
    if (renewal && order.data.order.status === 'approved') title = t('Renewed')
    if (created) title = current ? t('My cloud computers') : t('Provisioning')
    return (
      <Dialog
        open
        onOpenChange={close}
        contentClassName='cg-morph sm:max-w-md'
        title={title}
        footer={
          <Button
            render={<Link to='/cloud/instances' />}
            onClick={props.onClose}
          >
            {t('My cloud computers')}
          </Button>
        }
      >
        <div className='space-y-3 wrap-anywhere'>
          <p>
            {plan.name} · {order.data.order.trade_no}
          </p>
          {created && current && <InstanceStatus status={current.status} />}
          {created && current?.status === 'queued' && (
            <>
              <p>
                {t(
                  'Your computer will start when capacity is available. Unfilled orders are refunded after 24 hours.'
                )}
              </p>
              <CancelOrder
                id={order.data.order.id}
                onCanceled={props.onClose}
              />
            </>
          )}
        </div>
      </Dialog>
    )
  }
  let action = plan.billing_type === 'free' ? t('Apply') : t('Purchase')
  if (renewal) action = t('Renew')
  return (
    <Dialog
      open
      onOpenChange={close}
      contentClassName='cg-morph sm:max-w-md'
      title={action}
      description={plan.name}
      bodyClassName='space-y-4'
      footer={
        <Button
          disabled={short || order.isPending || !user}
          onClick={() => {
            if (busy.current) return
            id.current ??= crypto.randomUUID()
            busy.current = true
            order.mutate(id.current)
          }}
        >
          {t('Confirm')}
        </Button>
      }
    >
      <Specifications spec={plan.spec} />
      {!renewal && (
        <div className='space-y-2'>
          <Label htmlFor='machine-name'>{t('Instance name (optional)')}</Label>
          <Input
            id='machine-name'
            value={name}
            disabled={order.isPending}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
      )}
      <div className='cg-ticket'>
        <div className='cg-tk-row'>
          <span className='k'>{t('Duration')}</span>
          <span className='v'>
            <Duration seconds={plan.duration_seconds} />
          </span>
        </div>
        <div className='cg-tk-row'>
          <span className='k'>{t('Balance')}</span>
          <span className='v'>{formatQuota(balance)}</span>
        </div>
        <div className='cg-tk-row total'>
          <span className='k'>{t('Total')}</span>
          <span className='v'>{formatQuota(plan.price_quota)}</span>
        </div>
      </div>
      {plan.review_required && !renewal && (
        <p className='text-muted-foreground text-sm'>
          {t(
            'Review required. Paid orders are charged now and refunded if rejected.'
          )}
        </p>
      )}
      {short && (
        <p className='cg-balance-short'>
          {t('Insufficient balance')}{' '}
          <Link to='/account/$section' params={{ section: 'wallet' }}>
            {t('Top up')}
          </Link>
        </p>
      )}
      {order.isError && (
        <p className='text-destructive text-sm' role='alert'>
          {getServerErrorMessage(order.error)}
        </p>
      )}
    </Dialog>
  )
}
