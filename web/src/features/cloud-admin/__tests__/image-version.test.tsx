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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import type { CloudPlan } from '@/features/cloud/types'
import { api } from '@/lib/api'

import { PlanEditor } from '../components/editors'

const latest = 'codeguys/cloud-computer:latest'
const older = 'codeguys/cloud-computer:1.0.0'
const plan: CloudPlan = {
  id: 7,
  name: 'Studio',
  resource_type: 'cloud_computer',
  description: '',
  cover: '',
  spec: { cpu_cores: 1.5, memory_gb: 2, disk: '20 GB', image: older },
  billing_type: 'free',
  price_quota: 0,
  duration_seconds: 0,
  review_required: false,
  retention_days: 7,
  status: 'draft',
  sort_order: 0,
  created_at: 1,
  updated_at: 1,
}

function ok(data: unknown) {
  return { data: { success: true, data } } as never
}
function openEditor(existing?: CloudPlan) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  render(
    <QueryClientProvider client={client}>
      <PlanEditor plan={existing} close={vi.fn()} />
    </QueryClientProvider>
  )
  return userEvent.setup()
}
const imagePicker = () =>
  screen.getByRole('combobox', { name: 'Image version' })
const saveButton = () => screen.getByRole('button', { name: 'Save changes' })

afterEach(() => {
  vi.restoreAllMocks()
})

it('replaces free text with a selector and submits the only installed image automatically', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue(ok([latest]))
  const post = vi.spyOn(api, 'post').mockResolvedValue(ok(plan))
  const user = openEditor()
  expect(
    screen.queryByRole('textbox', { name: 'Image version' })
  ).not.toBeInTheDocument()
  expect(imagePicker()).toBeDisabled()
  expect(saveButton()).toBeDisabled()
  await waitFor(() => expect(imagePicker()).toHaveTextContent(latest))
  expect(get).toHaveBeenCalledWith('/api/cloud/admin/images')
  await user.type(screen.getByLabelText('Name'), 'Studio')
  await user.type(screen.getByLabelText('Disk description'), '20 GB')
  await user.click(saveButton())
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      '/api/cloud/admin/plans',
      expect.objectContaining({ spec: { ...plan.spec, image: latest } })
    )
  )
})

it('keeps the existing version and submits the new full image reference after a selection', async () => {
  vi.spyOn(api, 'get').mockResolvedValue(ok([latest, older]))
  const put = vi.spyOn(api, 'put').mockResolvedValue(ok(plan))
  const user = openEditor(plan)
  await waitFor(() => expect(imagePicker()).toBeEnabled())
  expect(imagePicker()).toHaveTextContent(older)
  imagePicker().focus()
  await user.keyboard('{Enter}')
  expect(await screen.findByRole('option', { name: older })).toHaveAttribute(
    'aria-selected',
    'true'
  )
  expect(screen.getAllByRole('option')).toHaveLength(2)
  await user.click(screen.getByRole('option', { name: latest }))
  await user.click(saveButton())
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith(
      '/api/cloud/admin/plans/7',
      expect.objectContaining({ spec: { ...plan.spec, image: latest } })
    )
  )
})

it('requires an explicit replacement for an unavailable saved version', async () => {
  vi.spyOn(api, 'get').mockResolvedValue(ok([latest]))
  const user = openEditor(plan)
  expect(
    await screen.findByText(/Select an available image version/)
  ).toHaveTextContent(older)
  expect(saveButton()).toBeDisabled()
  await user.click(imagePicker())
  expect(screen.queryByRole('option', { name: older })).not.toBeInTheDocument()
  await user.click(await screen.findByRole('option', { name: latest }))
  expect(saveButton()).toBeEnabled()
  expect(
    screen.queryByText(/Select an available image version/)
  ).not.toBeInTheDocument()
})

it('shows the saved reference even when no replacement is installed', async () => {
  vi.spyOn(api, 'get').mockResolvedValue(ok([]))
  openEditor(plan)
  expect(
    await screen.findByText(/No image versions are available/)
  ).toHaveTextContent(older)
  expect(imagePicker()).toBeDisabled()
  expect(saveButton()).toBeDisabled()
})

it('reloads versions after a rejected save without losing the other edits', async () => {
  const longImage = `codeguys/cloud-computer:${'v'.repeat(128)}`
  vi.spyOn(api, 'get')
    .mockResolvedValueOnce(ok([older]))
    .mockResolvedValueOnce(ok([longImage]))
  vi.spyOn(api, 'put').mockRejectedValueOnce(
    new Error('image no longer installed')
  )
  const user = openEditor(plan)
  await waitFor(() => expect(saveButton()).toBeEnabled())
  await user.type(screen.getByLabelText('Name'), ' 2')
  await user.click(saveButton())
  expect(
    await screen.findByText(/Select an available image version/)
  ).toHaveTextContent(older)
  expect(screen.getByLabelText('Name')).toHaveValue('Studio 2')
  await user.click(imagePicker())
  await user.click(await screen.findByRole('option', { name: longImage }))
  expect(imagePicker()).toHaveAttribute('title', longImage)
  expect(saveButton()).toBeEnabled()
})

it('disables saving on an unavailable or empty inventory and lets the operator retry', async () => {
  vi.spyOn(api, 'get')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(ok([]))
    .mockResolvedValueOnce(ok([older, latest]))
  const user = openEditor()
  expect(
    await screen.findByText('Could not load image versions from cloud nodes.')
  ).toBeVisible()
  expect(imagePicker()).toBeDisabled()
  expect(saveButton()).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  expect(
    await screen.findByText(
      'No image versions are available across all enabled nodes.'
    )
  ).toBeVisible()
  expect(imagePicker()).toBeDisabled()
  expect(saveButton()).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  await waitFor(() => expect(imagePicker()).toBeEnabled())
  expect(imagePicker()).toHaveTextContent('Select version')
  expect(saveButton()).toBeDisabled()
})
