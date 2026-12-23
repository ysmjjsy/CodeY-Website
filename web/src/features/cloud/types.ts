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
export type CloudSpec = {
  cpu_cores: number
  memory_gb: number
  disk: string
  image: string
}
export type CloudPlan = {
  id: number
  name: string
  description: string
  cover: string
  resource_type: 'cloud_computer'
  spec: CloudSpec
  billing_type: 'free' | 'paid'
  price_quota: number
  duration_seconds: number
  review_required: boolean
  retention_days: number
  status: 'draft' | 'listed' | 'delisted'
  sort_order: number
  created_at: number
  updated_at: number
}
export type CloudOrder = {
  id: number
  trade_no: string
  user_id: number
  username: string
  plan_id: number
  plan_name: string
  spec: CloudSpec
  instance_id: number
  kind: 'purchase' | 'renewal'
  price_quota: number
  client_request_id: string
  status: 'pending_review' | 'approved' | 'rejected' | 'refunded'
  reviewer_id: number
  review_note: string
  reviewed_at: number
  refunded_at: number
  created_at: number
  updated_at: number
}
export type CloudInstance = {
  id: number
  user_id: number
  username: string
  order_id: number
  plan_id: number
  plan_name: string
  spec: CloudSpec
  node_id: number
  name: string
  is_free: boolean
  status:
    | 'queued'
    | 'provisioning'
    | 'running'
    | 'stopped'
    | 'starting'
    | 'stopping'
    | 'restarting'
    | 'resetting'
    | 'expired'
    | 'deleting'
    | 'failed'
    | 'canceled'
    | 'deleted'
  first_running_at: number
  expires_at: number
  duration_seconds: number
  retention_days: number
  price_quota: number
  reminded_3d_at: number
  reminded_1d_at: number
  attempts: number
  next_attempt_at: number
  last_error: string
  created_at: number
  updated_at: number
}
export type CloudPage<T> = {
  items: T[]
  total: number
  page: number
  page_size: number
}
export type PurchaseResult = { order: CloudOrder; instance?: CloudInstance }
export type RenewalResult = { order: CloudOrder; instance: CloudInstance }
export type PurchasedPlan = Pick<
  CloudPlan,
  | 'name'
  | 'spec'
  | 'duration_seconds'
  | 'price_quota'
  | 'review_required'
  | 'billing_type'
>
export type PowerAction = 'start' | 'stop' | 'restart' | 'reset'
