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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import { DesktopAuthorize } from '../index'

const pending = {
  status: 'pending',
  device_name: 'Work laptop',
  ip: '203.0.113.8',
  created_at: Math.floor(Date.now() / 1000) - 5,
  expires_at: Math.floor(Date.now() / 1000) + 300,
}
let client: QueryClient
const mockRequestVerification = vi.fn()
vi.mock('@/features/auth/secure-verification', () => ({
  useSecureVerification: () => ({
    requestVerification: mockRequestVerification,
    dialogProps: {},
    cancel: vi.fn(),
  }),
  SecureVerificationDialog: () => null,
}))
vi.mock('@tanstack/react-router', async () => {
  const React = await import('react')
  return {
    useRouterState: () => ({ location: { pathname: '/desktop/authorize' } }),
    Link: React.forwardRef<
      HTMLAnchorElement,
      React.AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }
    >(({ to, ...props }, ref) =>
      React.createElement('a', { ...props, href: to, ref })
    ),
  }
})
beforeEach(() => {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  useAuthStore.setState({
    auth: {
      ...useAuthStore.getState().auth,
      user: { id: 1, username: 'alice', role: 1 },
      accessToken: 'token',
    },
  } as never)
  vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: true, data: pending },
  } as never)
})
afterEach(() => {
  client.clear()
  vi.restoreAllMocks()
  mockRequestVerification.mockReset()
  useAuthStore.setState({
    auth: { ...useAuthStore.getState().auth, user: null, accessToken: null },
  } as never)
})
function view(code?: string) {
  return render(
    <QueryClientProvider client={client}>
      <DesktopAuthorize code={code} />
    </QueryClientProvider>
  )
}
it.each(['approved', 'consumed', 'denied', 'expired'] as const)(
  'shows %s result without approval controls',
  async (status) => {
    vi.spyOn(api, 'post').mockResolvedValue({
      data: { success: true, data: { ...pending, status } },
    } as never)
    view('ABCD-EFGH')
    expect(await screen.findByRole('status')).toBeVisible()
    expect(
      screen.queryByRole('button', { name: 'Authorize' })
    ).not.toBeInTheDocument()
  }
)
it('shows device name, IP, request and expiry time and requires explicit approval after security proof', async () => {
  const post = vi.spyOn(api, 'post').mockImplementation(async (url, _body) => {
    if (url.endsWith('/approve')) {
      return {
        data: {
          success: true,
          data: { status: 'approved', device_name: 'Work laptop' },
        },
      } as never
    }
    return { data: { success: true, data: pending } } as never
  })
  mockRequestVerification.mockResolvedValue({
    proof_token: 'proof',
    method: 'password',
    scope: 'desktop.authorize',
  })
  view('ABCD-EFGH')
  expect(await screen.findByText('Work laptop')).toBeVisible()
  expect(screen.getByText('203.0.113.8')).toBeVisible()
  expect(screen.getByText('ABCD-EFGH')).toBeVisible()
  expect(post).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Authorize' }))
  await waitFor(() => expect(screen.getByRole('status')).toBeVisible())
  expect(mockRequestVerification).toHaveBeenCalledWith({
    scope: 'desktop.authorize',
  })
  expect(post.mock.calls.at(-1)?.[0]).toBe('/api/desktop/auth/approve')
  expect(post.mock.calls.at(-1)?.[1]).toEqual({ user_code: 'ABCD-EFGH' })
  expect(post.mock.calls.at(-1)?.[2]).toMatchObject({
    singleUseAuthorization: true,
    headers: { 'X-Security-Proof': 'proof' },
  })
})
it('does not approve or deny when security verification is cancelled', async () => {
  mockRequestVerification.mockResolvedValue(null)
  view('ABCD-EFGH')
  await screen.findByText('Work laptop')
  fireEvent.click(screen.getByRole('button', { name: 'Authorize' }))
  await waitFor(() => expect(mockRequestVerification).toHaveBeenCalled())
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Authorize' })).toBeEnabled()
})
it('denies without requesting security proof', async () => {
  const post = vi.spyOn(api, 'post').mockImplementation(async (url) => {
    if (url.endsWith('/deny')) {
      return { data: { success: true, data: { status: 'denied' } } } as never
    }
    return { data: { success: true, data: pending } } as never
  })
  view('ABCD-EFGH')
  await screen.findByText('Work laptop')
  fireEvent.click(screen.getByRole('button', { name: 'Deny' }))
  expect(await screen.findByRole('status')).toBeVisible()
  expect(mockRequestVerification).not.toHaveBeenCalled()
  expect(post.mock.calls.at(-1)?.[0]).toBe('/api/desktop/auth/deny')
  expect(post.mock.calls.at(-1)?.[1]).toEqual({ user_code: 'ABCD-EFGH' })
  expect(post.mock.calls.at(-1)?.[2]).toMatchObject({
    singleUseAuthorization: true,
  })
})
it('accepts a manually entered code when URL omitted it and shows invalid errors', async () => {
  vi.spyOn(api, 'post').mockResolvedValue({
    data: { success: false, code: 'CLOUD_DESKTOP_AUTH_INVALID' },
  } as never)
  view()
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Enter code'), {
    target: { value: 'abcd-efgh' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(
    await screen.findByText(
      'This desktop authorization code is invalid or expired'
    )
  ).toBeVisible()
})
it('expires an open request locally and does not display another account device', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    vi.spyOn(api, 'post').mockResolvedValue({
      data: {
        success: true,
        data: { ...pending, expires_at: Math.floor(Date.now() / 1000) + 1 },
      },
    } as never)
    view('ABCD-EFGH')
    await screen.findByText('Work laptop')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100)
    })
    expect(screen.getByRole('button', { name: 'Enter code' })).toBeVisible()
  } finally {
    vi.useRealTimers()
  }
})
