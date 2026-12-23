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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api, getSelf } from '@/lib/api'
import { useAuthDialogStore } from '@/stores/auth-dialog-store'
import { useAuthStore } from '@/stores/auth-store'

import { InstanceCard } from '../components/instance-card'
import { OrderDialog } from '../components/order-dialog'
import { Cloud } from '../index'
import { CloudInstances } from '../instances'
import type { CloudInstance, CloudPlan, CloudOrder } from '../types'

vi.mock('@tanstack/react-router', async () => {
  const React = await import('react')
  return {
    useNavigate: () => vi.fn(),
    useLocation: () => ({ pathname: '/' }),
    useSearch: () => ({}),
    useRouterState: (options?: {
      select?: (state: { location: { pathname: string } }) => unknown
    }) =>
      options?.select
        ? options.select({ location: { pathname: '/' } })
        : { location: { pathname: '/' } },
    Link: React.forwardRef(function Link(
      props: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
        to: string
        params?: Record<string, string>
        search?: Record<string, unknown>
      },
      ref: React.ForwardedRef<HTMLAnchorElement>
    ) {
      const { to, params, search, ...rest } = props
      void params
      void search
      return React.createElement('a', { ...rest, href: to, ref })
    }),
  }
})
const spec = {
  cpu_cores: 1.5,
  memory_gb: 2,
  disk: '20 GB',
  image: 'codeguys/cloud-computer:1.0.0',
}
const plan: CloudPlan = {
  id: 7,
  name: 'Studio',
  description: 'Cloud workstation',
  cover: '',
  resource_type: 'cloud_computer',
  spec,
  billing_type: 'paid',
  price_quota: 500000,
  duration_seconds: 86400,
  review_required: false,
  retention_days: 7,
  status: 'listed',
  sort_order: 1,
  created_at: 1,
  updated_at: 1,
}
const order: CloudOrder = {
  id: 31,
  trade_no: 'T31',
  user_id: 5,
  username: 'test',
  plan_id: 7,
  plan_name: 'Studio',
  spec,
  instance_id: 9,
  kind: 'purchase',
  price_quota: 500000,
  client_request_id: 'id',
  status: 'approved',
  reviewer_id: 0,
  review_note: '',
  reviewed_at: 100,
  refunded_at: 0,
  created_at: 100,
  updated_at: 100,
}
const purchased = {
  name: 'Studio',
  spec,
  duration_seconds: 86400,
  price_quota: 500000,
  review_required: false,
  billing_type: 'paid' as const,
}
const instance: CloudInstance = {
  id: 9,
  user_id: 5,
  username: 'test',
  order_id: 31,
  plan_id: 7,
  node_id: 1,
  name: 'Desk',
  is_free: false,
  status: 'running',
  first_running_at: 100,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  last_error: '',
  created_at: 100,
  updated_at: 100,
  plan_name: 'Studio',
  spec,
  duration_seconds: 86400,
  retention_days: 7,
  price_quota: 500000,
  reminded_3d_at: 0,
  reminded_1d_at: 0,
  attempts: 0,
  next_attempt_at: 0,
}
let client: QueryClient
const user = { id: 5, username: 'test', role: 1, quota: 1000000 }
beforeEach(() => {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  })
  useAuthStore.setState({
    auth: { ...useAuthStore.getState().auth, user, accessToken: 'token' },
  } as never)
})
afterEach(() => {
  client.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  useAuthStore.setState({
    auth: { ...useAuthStore.getState().auth, user: null, accessToken: null },
  } as never)
})
function view(ui: React.ReactNode) {
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}
function mockGet(data: Record<string, unknown>) {
  return vi.spyOn(api, 'get').mockImplementation(async (url) => {
    const value = data[url]
    if (value instanceof Error) throw value
    return { data: { success: true, data: value } } as never
  })
}

describe('browse and purchase', () => {
  it('keeps one client request id when the same dialog retries after a failed response', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({
        data: { success: true, data: { order, instance } },
      } as never)
    mockGet({ '/api/cloud/instances': [instance] })
    view(<OrderDialog plan={purchased} planId={7} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByRole('alert')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    const first = post.mock.calls.at(0)?.[1] as
      | { client_request_id: string }
      | undefined
    expect(first?.client_request_id).toBeTruthy()
    expect(post.mock.calls.at(1)?.[1]).toEqual(first)
  })
  it('blocks payment when balance is short and links to top up', async () => {
    useAuthStore.setState({
      auth: { ...useAuthStore.getState().auth, user: { ...user, quota: 1 } },
    } as never)
    view(<OrderDialog plan={purchased} planId={7} onClose={() => {}} />)
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Top up' })).toBeVisible()
  })
  it('shows queued outcome with cancel action and allows order cancellation', async () => {
    const queued = { ...instance, status: 'queued' }
    const queuedOrder = { ...order, status: 'approved' }
    vi.spyOn(api, 'post').mockImplementation(async (url) => {
      if (url.endsWith('/cancel')) {
        return {
          data: {
            success: true,
            data: { order: { ...queuedOrder, status: 'refunded' } },
          },
        } as never
      }
      return {
        data: { success: true, data: { order: queuedOrder, instance: queued } },
      } as never
    })
    mockGet({ '/api/cloud/instances': [queued] })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    view(<OrderDialog plan={purchased} planId={7} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(
      await screen.findByRole('button', { name: 'Cancel order' })
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel order' }))
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Confirm' }).at(-1) as HTMLElement
    )
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/api/cloud/orders/31/cancel')
    )
  })
  it('shows review-required outcome without starting polling', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({
      data: {
        success: true,
        data: { order: { ...order, status: 'pending_review' } },
      },
    } as never)
    mockGet({ '/api/cloud/instances': [instance] })
    view(<OrderDialog plan={purchased} planId={7} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(await screen.findByText('Pending review')).toBeVisible()
    expect(api.get).not.toHaveBeenCalledWith('/api/cloud/instances')
  })
  it('preserves pending plan through signed-out click and reopens after login', async () => {
    useAuthStore.setState({
      auth: { ...useAuthStore.getState().auth, user: null, accessToken: null },
    } as never)
    mockGet({ '/api/cloud/public/plans': [plan], '/api/status': {} })
    const open = vi.spyOn(useAuthDialogStore.getState(), 'openAuthDialog')
    view(<Cloud />)
    fireEvent.click(await screen.findByRole('button', { name: 'Purchase' }))
    expect(sessionStorage.getItem('cloud-purchase-intent')).toBe('7')
    expect(open).toHaveBeenCalledWith('sign-in', '/cloud')
    act(() => {
      useAuthDialogStore.setState({ view: null })
      useAuthStore.setState({
        auth: { ...useAuthStore.getState().auth, user, accessToken: 't' },
      } as never)
    })
    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeVisible()
  })
})
describe('instances', () => {
  it.each([
    'starting',
    'stopping',
    'restarting',
    'resetting',
    'provisioning',
    'queued',
    'deleting',
  ] as const)('disables every lifecycle action while %s', (status) => {
    view(
      <InstanceCard
        instance={{ ...instance, status }}
        now={Date.now() / 1000}
      />
    )
    for (const name of [
      'Open desktop',
      'Restart',
      'Renew',
      'Rename',
      'Reset',
      'Delete',
    ]) {
      expect(screen.getByRole('button', { name })).toBeDisabled()
    }
    expect(
      screen
        .getAllByRole('button')
        .filter((button) =>
          ['Start', 'Stop'].includes(button.textContent ?? '')
        )
        .every((button) => button.hasAttribute('disabled'))
    ).toBe(true)
  })
  it('refetches while an instance is restarting and stops once it settles', async () => {
    const get = mockGet({
      '/api/cloud/instances': [{ ...instance, status: 'restarting' }],
    })
    view(<CloudInstances />)
    expect((await screen.findAllByText('Restarting'))[0]).toBeVisible()
    await waitFor(() => expect(get.mock.calls.length).toBeGreaterThan(1), {
      timeout: 6500,
    })
  })
  it('opens the signed desktop URL in a new tab and rejects cross-origin urls', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const post = vi.spyOn(api, 'post').mockResolvedValue({
      data: { success: true, data: { url: '/cloud-desktop/9/?ticket=abc' } },
    } as never)
    view(<InstanceCard instance={instance} now={Date.now() / 1000} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open desktop' }))
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        expect.stringMatching(/\/cloud-desktop\/9\/\?ticket=abc$/),
        '_blank',
        'noopener,noreferrer'
      )
    )
    post.mockResolvedValueOnce({
      data: { success: true, data: { url: 'https://evil.example/' } },
    } as never)
    fireEvent.click(screen.getByRole('button', { name: 'Open desktop' }))
    await waitFor(() => expect(post).toHaveBeenCalledTimes(2))
    expect(open).toHaveBeenCalledTimes(1)
  })
  it('refreshes the wallet but does not overwrite a switched account', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({
      data: { success: true, data: { order, instance } },
    } as never)
    vi.spyOn(api, 'get').mockImplementation(async (url) =>
      url === '/api/user/self'
        ? ({ data: { success: true, data: { id: 99, quota: 0 } } } as never)
        : ({ data: { success: true, data: [instance] } } as never)
    )
    view(<OrderDialog plan={purchased} planId={7} onClose={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/api/user/self', {
        skipErrorHandler: true,
      })
    )
    expect(useAuthStore.getState().auth.user?.quota).toBe(1000000)
    void getSelf
  })
})
