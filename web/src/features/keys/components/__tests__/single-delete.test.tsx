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

import type { ApiKey } from '../../types'
import { ApiKeysDeleteDialog } from '../api-keys-delete-dialog'
import { ApiKeysProvider, useApiKeys } from '../api-keys-provider'

const i18n = createInstance()
await i18n.init({
  lng: 'en',
  resources: { en: { translation: {} } },
  initAsync: false,
})

const key: ApiKey = {
  id: 7,
  name: 'production',
  package_id: 0,
  key: 'demo********1234',
  status: 1,
  remain_quota: 100,
  used_quota: 200,
  unlimited_quota: false,
  expired_time: -1,
  created_time: 1,
  accessed_time: 0,
  group: 'default',
  auto_groups: [],
  cross_group_retry: false,
  model_limits_enabled: false,
  model_limits: '',
  allow_ips: '',
  allow_user_quota_query: true,
}

function DeleteTrigger() {
  const { setOpen, setCurrentRow, refreshTrigger } = useApiKeys()
  return (
    <>
      <button
        type='button'
        onClick={() => {
          setCurrentRow(key)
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
      <ApiKeysProvider>
        <DeleteTrigger />
        <ApiKeysDeleteDialog />
      </ApiKeysProvider>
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

test('the dialog names the key being deleted and cancellation sends no request', async () => {
  const { user, remove } = setup()
  const dialog = await openDialog(user)
  expect(dialog).toHaveAccessibleName('Delete API key?')
  expect(dialog).toHaveTextContent('You are about to delete API key')
  expect(within(dialog).getByText('production')).toBeInTheDocument()
  expect(dialog).toHaveTextContent('This action cannot be undone.')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  expect(remove).not.toHaveBeenCalled()
})

test('confirmation deletes the key once, disables repeat submissions, refreshes and closes', async () => {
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
  expect(remove.mock.calls).toEqual([['/api/token/7/']])
  release()
  await waitFor(() =>
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  )
  expect(document.body).toHaveTextContent('API Key deleted successfully')
  expect(screen.getByTestId('refresh-trigger')).toHaveTextContent('1')
  expect(remove).toHaveBeenCalledTimes(1)
})

test.each(['server', 'network'])(
  '%s failure keeps the dialog open without a refresh and retrying succeeds',
  async (failure) => {
    const { user, remove } = setup()
    if (failure === 'server') {
      remove.mockResolvedValueOnce({
        data: { success: false, message: 'Key is in use' },
      })
    } else {
      remove.mockRejectedValueOnce(new Error('Network unavailable'))
    }
    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() =>
      expect(document.body).toHaveTextContent(
        failure === 'server' ? 'Key is in use' : 'Network unavailable'
      )
    )
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName(
      'Delete API key?'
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
    expect(remove.mock.calls).toEqual([['/api/token/7/'], ['/api/token/7/']])
  }
)
