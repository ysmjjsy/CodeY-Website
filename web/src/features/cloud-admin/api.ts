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
import type { PaginationState } from '@tanstack/react-table'

import { cloudResult } from '@/features/cloud/api'
import type { CloudOrder, CloudPlan, CloudPage } from '@/features/cloud/types'
import { api } from '@/lib/api'

import type {
  AdminAction,
  AdminInstance,
  AdminOrder,
  CloudEvent,
  CloudNode,
  NodeInput,
  OrderAction,
  PlanInput,
} from './types'

const base = '/api/cloud/admin'
export function listImages() {
  return cloudResult<string[]>(api.get(`${base}/images`))
}
export function listPlans() {
  return cloudResult<CloudPlan[]>(api.get(`${base}/plans`))
}
export function savePlan(values: PlanInput, id?: number) {
  return cloudResult<CloudPlan>(
    id
      ? api.put(`${base}/plans/${id}`, values)
      : api.post(`${base}/plans`, values)
  )
}
export function publish(id: number, status: 'listed' | 'delisted') {
  return cloudResult<CloudPlan>(api.patch(`${base}/plans/${id}`, { status }))
}
export function archivePlan(id: number) {
  return cloudResult<{ id: number }>(api.delete(`${base}/plans/${id}`))
}
export function listNodes() {
  return cloudResult<CloudNode[]>(api.get(`${base}/nodes`))
}
export function saveNode(values: NodeInput, id?: number) {
  return cloudResult<CloudNode>(
    id
      ? api.put(`${base}/nodes/${id}`, values)
      : api.post(`${base}/nodes`, values)
  )
}
export function removeNode(id: number) {
  return cloudResult<{ id: number }>(api.delete(`${base}/nodes/${id}`))
}
function pageParams(page: PaginationState) {
  return { p: page.pageIndex + 1, page_size: page.pageSize }
}
export function pendingOrders(page: PaginationState) {
  return cloudResult<CloudPage<AdminOrder>>(
    api.get(`${base}/orders`, {
      params: { ...pageParams(page), status: 'pending_review' },
    })
  )
}
// Approval returns the order itself; rejection and refund report whether the
// charge was returned, so the reviewer sees what happened to the money.
export function orderAction(
  id: number,
  action: 'approve',
  note?: string
): Promise<CloudOrder>
export function orderAction(
  id: number,
  action: 'reject',
  note?: string
): Promise<{ order: CloudOrder; refunded: boolean }>
export function orderAction(
  id: number,
  action: 'refund',
  note?: string
): Promise<{ order: CloudOrder; refunded: boolean }>
export function orderAction(id: number, action: OrderAction, note?: string) {
  return cloudResult(
    api.post(`${base}/orders/${id}/${action}`, {
      note: note?.trim() || undefined,
    })
  ) as Promise<unknown>
}
export function listInstances(page: PaginationState) {
  return cloudResult<CloudPage<AdminInstance>>(
    api.get(`${base}/instances`, { params: pageParams(page) })
  )
}
export function instanceAction(id: number, action: AdminAction) {
  return cloudResult<AdminInstance>(
    api.post(`${base}/instances/${id}/${action}`)
  )
}
export function listEvents(
  page: PaginationState,
  filters: Partial<Record<'instance_id' | 'order_id' | 'type', string>>
) {
  return cloudResult<CloudPage<CloudEvent>>(
    api.get(`${base}/events`, { params: { ...pageParams(page), ...filters } })
  )
}
