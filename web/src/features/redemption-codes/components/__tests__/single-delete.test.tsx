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
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createInstance } from 'i18next'
import { I18nextProvider } from 'react-i18next'
import { Toaster, toast } from 'sonner'
import { afterEach, expect, test, vi } from 'vitest'

import { api } from '@/lib/api'

import type { Redemption } from '../../types'
import { RedemptionsDeleteDialog } from '../redemptions-delete-dialog'
import { RedemptionsProvider, useRedemptions } from '../redemptions-provider'

const i18n = createInstance()
await i18n.init({
  lng: 'en',
  resources: { en: { translation: {} } },
  initAsync: false,
})

const code: Redemption = {
  id: 11,
  user_id: 1,
  name: 'spring-promo',
  key: 'key-11',
  status: 1,
  quota: 100,
  created_time: 1,
  redeemed_time: 0,
  expired_time: 0,
  used_user_id: 0,
}

function DeleteTrigger() {
  const { setOpen, setCurrentRow, refreshTrigger } = useRedemptions()
  return (
    <>
      <button
        type='button'
        onClick={() => {
          setCurrentRow(code)
          setOpen('delete')
        }}
      >
        Open delete
      </button>
      <output data-testid='refresh-trigger'>{refreshTrigger}</output>
    </>
  )
}

function setup() {
  vi.spyOn(api, 'get').mockResolvedValue({ data: { success: true, data: {} } })
  const remove = vi
    .spyOn(api, 'delete')
    .mockResolvedValue({ data: { success: true } })
  render(
    <I18nextProvider i18n={i18n}>
      <RedemptionsProvider>
        <DeleteTrigger />
        <RedemptionsDeleteDialog />
      </RedemptionsProvider>
      <Toaster />
    </I18nextProvider>
  )
  return { user: userEvent.setup(), remove }
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Open delete' }))
  return screen.findByRole('alertdialog')
}

afterEach(() => {
  toast.dismiss()
  vi.restoreAllMocks()
})

test('the dialog names the code being deleted and cancellation sends no request', async () => {
  const { user, remove } = setup()
  const dialog = await openDialog(user)
  expect(dialog).toHaveAccessibleName('Delete redemption code?')
  expect(dialog).toHaveTextContent('You are about to delete redemption code')
  expect(within(dialog).getByText('spring-promo')).toBeInTheDocument()
  expect(dialog).toHaveTextContent('This action cannot be undone.')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  expect(remove).not.toHaveBeenCalled()
})

test('confirmation deletes the code once, disables repeat submissions, refreshes and closes', async () => {
  const { user, remove } = setup()
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  remove.mockImplementationOnce(async () => {
    await pending
    return { data: { success: true } }
  })
  const dialog = await openDialog(user)
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
  expect(
    within(dialog).getByRole('button', { name: 'Deleting...' })
  ).toBeDisabled()
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled()
  expect(remove.mock.calls).toEqual([['/api/redemption/11/']])
  release()
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  expect(document.body).toHaveTextContent(
    'Redemption code deleted successfully'
  )
  expect(screen.getByTestId('refresh-trigger')).toHaveTextContent('1')
  expect(remove).toHaveBeenCalledTimes(1)
})

test.each(['server', 'network'])(
  '%s failure keeps the dialog open without a refresh and retrying succeeds',
  async (failure) => {
    const { user, remove } = setup()
    if (failure === 'server') {
      remove.mockResolvedValueOnce({
        data: { success: false, message: 'Code already redeemed' },
      })
    } else {
      remove.mockRejectedValueOnce(new Error('Network unavailable'))
    }
    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(document.body).toHaveTextContent(
        failure === 'server' ? 'Code already redeemed' : 'Network unavailable'
      )
    )
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName(
      'Delete redemption code?'
    )
    expect(screen.getByTestId('refresh-trigger')).toHaveTextContent('0')
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Delete',
      })
    )
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(remove.mock.calls).toEqual([
      ['/api/redemption/11/'],
      ['/api/redemption/11/'],
    ])
  }
)
