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
import { t } from 'i18next'

import { api, getSelf } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import { orderPageSize } from './constants'
import type {
  CloudInstance,
  CloudOrder,
  CloudPage,
  CloudPlan,
  PowerAction,
  PurchaseResult,
  RenewalResult,
} from './types'

// Check the business envelope even when the transport returned 200.
export async function cloudResult<T = void>(
  request: Promise<{ data: { success: boolean; data: T } }>
): Promise<T> {
  return requireServerSuccess((await request).data).data
}
export function publicPlans() {
  return cloudResult<CloudPlan[]>(api.get('/api/cloud/public/plans'))
}
export function buyPlan(
  plan_id: number,
  client_request_id: string,
  name: string
) {
  return cloudResult<PurchaseResult>(
    api.post('/api/cloud/orders', {
      plan_id,
      client_request_id,
      name: name.trim() || undefined,
    })
  )
}
export function orders(page: number) {
  return cloudResult<CloudPage<CloudOrder>>(
    api.get('/api/cloud/orders', {
      params: { p: page, page_size: orderPageSize },
    })
  )
}
export function cancelOrder(id: number) {
  return cloudResult<{ order: CloudOrder }>(
    api.post(`/api/cloud/orders/${id}/cancel`)
  )
}
export function instances() {
  return cloudResult<CloudInstance[]>(api.get('/api/cloud/instances'))
}
export function changePower(id: number, action: PowerAction) {
  return cloudResult<CloudInstance>(
    api.post(`/api/cloud/instances/${id}/${action}`)
  )
}
export function renameInstance(id: number, name: string) {
  return cloudResult<CloudInstance>(
    api.patch(`/api/cloud/instances/${id}`, { name })
  )
}
export function deleteInstance(id: number) {
  return cloudResult<CloudInstance>(api.delete(`/api/cloud/instances/${id}`))
}
export function renewInstance(id: number, client_request_id: string) {
  return cloudResult<RenewalResult>(
    api.post(`/api/cloud/instances/${id}/renew`, { client_request_id })
  )
}
export async function openDesktop(id: number): Promise<void> {
  const { url } = await cloudResult<{
    url: string
    expires_at: number
    expires_in: number
  }>(
    api.post(
      `/api/cloud/instances/${id}/desktop-url`,
      {},
      { singleUseAuthorization: true }
    )
  )
  const desktop = new URL(url, location.origin)
  if (
    desktop.origin !== location.origin ||
    !desktop.pathname.startsWith(`/cloud-desktop/${id}/`)
  ) {
    throw new Error(t('Invalid desktop URL'))
  }
  window.open(desktop.href, '_blank', 'noopener,noreferrer')
}

// A late response must not sign a previous user back into the store.
export async function refreshBalance(userId: number | undefined) {
  if (!userId) return
  try {
    const res = await getSelf()
    const auth = useAuthStore.getState().auth
    if (res.success && res.data?.id === userId && auth.user?.id === userId) {
      auth.setUser({ ...auth.user, quota: res.data.quota })
    }
  } catch {
    /* The order succeeded even if the wallet could not refresh. */
  }
}
