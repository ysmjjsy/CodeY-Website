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
import type { CloudInstance } from './types'

export const instanceStates = {
  queued: 'Queued',
  provisioning: 'Provisioning',
  running: 'Running',
  stopped: 'Stopped',
  starting: 'Starting',
  stopping: 'Stopping',
  restarting: 'Restarting',
  resetting: 'Resetting',
  expired: 'Expired',
  deleting: 'Deleting',
  failed: 'Failed',
  canceled: 'Canceled',
  deleted: 'Deleted',
} as const
export const orderStates = {
  pending_review: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
  refunded: 'Refunded',
} as const
export const transitioning = new Set<CloudInstance['status']>([
  'queued',
  'provisioning',
  'starting',
  'stopping',
  'restarting',
  'resetting',
  'deleting',
])
export const deletable = new Set<CloudInstance['status']>([
  'running',
  'stopped',
  'expired',
  'failed',
])
export const orderPageSize = 20
