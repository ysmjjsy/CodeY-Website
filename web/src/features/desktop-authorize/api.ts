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
import { api } from '@/lib/api'
import { authRequestOptions, authResult } from '@/lib/secure-verification'

export type DesktopRequest = {
  status: 'pending' | 'approved' | 'consumed' | 'denied' | 'expired'
  device_name: string
  ip: string
  created_at: number
  expires_at: number
}
export function pending(code: string, signal: AbortSignal) {
  return authResult<DesktopRequest>(
    api.post(
      '/api/desktop/auth/pending',
      { user_code: code },
      { ...authRequestOptions, signal }
    ),
    'This desktop authorization code is invalid or expired'
  )
}
export function approve(code: string, token: string, signal: AbortSignal) {
  return authResult<{ status: 'approved'; device_name: string }>(
    api.post(
      '/api/desktop/auth/approve',
      { user_code: code },
      {
        ...authRequestOptions,
        singleUseAuthorization: true,
        headers: { 'X-Security-Proof': token },
        signal,
      }
    ),
    'This desktop authorization code is invalid or expired'
  )
}
export function deny(code: string, signal: AbortSignal) {
  return authResult<{ status: 'denied' }>(
    api.post(
      '/api/desktop/auth/deny',
      { user_code: code },
      { ...authRequestOptions, singleUseAuthorization: true, signal }
    ),
    'This desktop authorization code is invalid or expired'
  )
}
