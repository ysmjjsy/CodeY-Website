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
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import { Instances, ReviewQueue } from '../components/operations'
import type { AdminInstance, AdminOrder, CloudNode } from '../types'

const spec = {
  cpu_cores: 1.5,
  memory_gb: 2,
  disk: '20 GB',
  image: 'codeguys/cloud-computer:1.0.0',
}
const order: AdminOrder = {
  id: 31,
  trade_no: 'T31',
  user_id: 5,
  username: 'alice',
  plan_id: 7,
  plan_name: 'Studio',
  spec,
  instance_id: 9,
  kind: 'purchase',
  price_quota: 500000,
  client_request_id: 'req-1',
  status: 'pending_review',
  reviewer_id: 0,
  review_note: '',
  reviewed_at: 0,
  refunded_at: 0,
  created_at: 1_700_000_000,
  updated_at: 1_700_000_000,
}
const instance: AdminInstance = {
  id: 9,
  user_id: 5,
  username: 'alice',
  order_id: 31,
  plan_id: 7,
  plan_name: 'Studio',
  spec,
  node_id: 2,
  name: 'Desk',
  is_free: false,
  status: 'running',
  first_running_at: 1_700_000_000,
  expires_at: 1_700_100_000,
  duration_seconds: 86400,
  retention_days: 7,
  price_quota: 500000,
  reminded_3d_at: 0,
  reminded_1d_at: 0,
  attempts: 0,
  next_attempt_at: 0,
  last_error: '',
  created_at: 1_700_000_000,
  updated_at: 1_700_000_000,
}
const node: CloudNode = {
  id: 2,
  name: 'Frankfurt-1',
  api_url: 'https://node.example:8443',
  capacity: 3,
  usage: 1,
  status: 'enabled',
  heartbeat_at: 1_700_000_000,
  online: true,
  created_at: 1_700_000_000,
  updated_at: 1_700_000_000,
}
const page = <T,>(items: T[]) => ({
  items,
  total: items.length,
  page: 1,
  page_size: 20,
})
let client: QueryClient
beforeEach(() => {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  })
})
afterEach(() => {
  client.clear()
  vi.restoreAllMocks()
})
function ok<T>(data: T) {
  return { data: { success: true, data } } as never
}
function view(ui: React.ReactNode) {
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}
async function openRowActions() {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Actions' }))
  return user
}

describe('ReviewQueue', () => {
  it('shows pending orders and approves with the reviewer note', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(ok(page([order])))
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue(ok({ ...order, status: 'approved' }))
    view(<ReviewQueue />)
    expect(await screen.findByText('T31')).toBeVisible()
    expect(screen.getByText('alice')).toBeVisible()
    expect(screen.getByText('Studio')).toBeVisible()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.type(within(dialog).getByRole('textbox'), ' looks good ')
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/cloud/admin/orders/31/approve', {
        note: 'looks good',
      })
    )
  })
  it('warns that rejection refunds a paid order and omits a blank note', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(ok(page([order])))
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue(
        ok({ order: { ...order, status: 'refunded' }, refunded: true })
      )
    view(<ReviewQueue />)
    await screen.findByText('T31')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(
      within(dialog).getByText(
        'Paid orders are automatically refunded on rejection.'
      )
    ).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/cloud/admin/orders/31/reject', {
        note: undefined,
      })
    )
  })
})

describe('Instances', () => {
  function mockLists(items: AdminInstance[]) {
    return vi.spyOn(api, 'get').mockImplementation(async (url) => {
      if (url === '/api/cloud/admin/instances') return ok(page(items))
      if (url === '/api/cloud/admin/nodes') return ok([node])
      throw new Error(`unexpected GET ${url}`)
    })
  }
  it('shows the node name and lets a running paid instance be stopped, refunded or deleted', async () => {
    mockLists([instance])
    view(<Instances />)
    expect(await screen.findByText('Desk')).toBeVisible()
    expect(screen.getByText('Frankfurt-1')).toBeVisible()
    const user = await openRowActions()
    expect(screen.getByRole('menuitem', { name: 'Start' })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    expect(
      screen.getByRole('menuitem', { name: 'Retry provisioning' })
    ).toHaveAttribute('aria-disabled', 'true')
    for (const name of ['Stop', 'Refund', 'Delete']) {
      expect(screen.getByRole('menuitem', { name })).not.toHaveAttribute(
        'aria-disabled',
        'true'
      )
    }
    await user.keyboard('{Escape}')
  })
  it('keeps only retry and refund available while a queued instance is in flight', async () => {
    mockLists([{ ...instance, status: 'queued' }])
    view(<Instances />)
    await screen.findByText('Desk')
    await openRowActions()
    for (const name of ['Retry provisioning', 'Refund']) {
      expect(screen.getByRole('menuitem', { name })).not.toHaveAttribute(
        'aria-disabled',
        'true'
      )
    }
    for (const name of ['Start', 'Stop', 'Delete']) {
      expect(screen.getByRole('menuitem', { name })).toHaveAttribute(
        'aria-disabled',
        'true'
      )
    }
  })
  it('offers retry only for queued or provisioning instances', async () => {
    mockLists([{ ...instance, status: 'failed' }])
    view(<Instances />)
    await screen.findByText('Desk')
    await openRowActions()
    expect(
      screen.getByRole('menuitem', { name: 'Retry provisioning' })
    ).toHaveAttribute('aria-disabled', 'true')
  })
  it('disables refund for a free instance', async () => {
    mockLists([{ ...instance, is_free: true }])
    view(<Instances />)
    await screen.findByText('Desk')
    await openRowActions()
    expect(screen.getByRole('menuitem', { name: 'Refund' })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
  })
  it('refunds the purchase order after confirmation', async () => {
    mockLists([instance])
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue(
        ok({ order: { ...order, status: 'refunded' }, refunded: true })
      )
    view(<Instances />)
    await screen.findByText('Desk')
    const user = await openRowActions()
    await user.click(screen.getByRole('menuitem', { name: 'Refund' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/cannot be undone/)).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/cloud/admin/orders/31/refund', {
        note: undefined,
      })
    )
  })
  it('deletes the instance after confirmation', async () => {
    mockLists([instance])
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue(ok({ ...instance, status: 'deleting' }))
    view(<Instances />)
    await screen.findByText('Desk')
    const user = await openRowActions()
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('alertdialog')
    await user.click(within(dialog).getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/cloud/admin/instances/9/delete')
    )
  })
  it('starts a stopped instance directly without a confirmation dialog', async () => {
    mockLists([{ ...instance, status: 'stopped' }])
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue(ok({ ...instance, status: 'starting' }))
    view(<Instances />)
    await screen.findByText('Desk')
    const user = await openRowActions()
    await user.click(screen.getByRole('menuitem', { name: 'Start' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/cloud/admin/instances/9/start')
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})
