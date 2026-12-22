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
import { QueryClientProvider, QueryClient } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'

import type { DirectPublishInput } from '../api'
import { EditExtensionDialog } from '../components/edit-extension-dialog'
import { PublishDialog } from '../components/publish-dialog'
import type { AdminExtension } from '../types'

const base = '/api/codey/admin/market/v1'
const response = (data: unknown) => ({ data: { success: true, data } })

function mount(node: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>{node}</QueryClientProvider>
  )
}

function publishedResult(extensionId: string) {
  return response({
    extension: {
      extensionId,
      kind: 'skill',
      slug: 'demo',
      status: 'listed',
      editRevision: 1,
    },
    release: {
      releaseId: 'rel_1',
      version: '1.0.0',
      status: 'published',
      editRevision: 3,
    },
  })
}

function readPayload(call: unknown[]): DirectPublishInput {
  const body = call[1] as FormData
  return JSON.parse(String(body.get('payload'))) as DirectPublishInput
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('publishes a skill archive with minimal metadata in one request', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue(publishedResult('ext_demo'))
  const onPublished = vi.fn()
  mount(
    <PublishDialog
      open
      mode='create'
      onOpenChange={() => {}}
      onPublished={onPublished}
    />
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Publish' }))
  expect(await screen.findAllByText('This field is required')).toHaveLength(3)
  expect(post).not.toHaveBeenCalled()
  await user.type(screen.getByLabelText('Name'), '演示技能')
  await user.type(screen.getByLabelText('Summary'), '一句摘要')
  await user.type(screen.getByLabelText('Version'), '1.2.0')
  const file = new File(['zip-bytes'], 'skill.zip', { type: 'application/zip' })
  await user.upload(screen.getByLabelText('Skill package (.zip)'), file)
  await user.type(screen.getByLabelText('Changelog (optional)'), '首发')
  await user.click(screen.getByRole('button', { name: 'Publish' }))
  await waitFor(() => expect(onPublished).toHaveBeenCalledOnce())
  expect(post).toHaveBeenCalledTimes(1)
  expect(post.mock.calls[0][0]).toBe(`${base}/direct-publish`)
  const payload = readPayload(post.mock.calls[0])
  expect(payload.extension).toEqual({
    kind: 'skill',
    displayName: { en: '演示技能' },
    summary: { en: '一句摘要' },
    publisher: { en: 'CodeY 官方' },
    description: {},
    category: 'productivity',
    icon: 'puzzle',
    tags: [],
    rank: 0,
    featured: false,
  })
  expect(payload.release).toEqual({
    version: '1.2.0',
    changelog: { en: '首发' },
  })
  expect((post.mock.calls[0][1] as FormData).get('file')).toBe(file)
})

it('shows package validation findings returned by a rejected publish', async () => {
  vi.spyOn(api, 'post').mockRejectedValue({
    isAxiosError: true,
    response: {
      status: 400,
      data: {
        success: false,
        data: {
          validation: {
            valid: false,
            errors: [{ code: 'format', message: 'Missing SKILL.md' }],
            warnings: [],
          },
        },
      },
    },
  })
  mount(<PublishDialog open mode='create' onOpenChange={() => {}} />)
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Name'), 'Demo')
  await user.type(screen.getByLabelText('Summary'), 'Summary')
  await user.type(screen.getByLabelText('Version'), '1.0.0')
  const file = new File(['zip-bytes'], 'skill.zip', { type: 'application/zip' })
  await user.upload(screen.getByLabelText('Skill package (.zip)'), file)
  await user.click(screen.getByRole('button', { name: 'Publish' }))
  expect(await screen.findByText('Missing SKILL.md')).toBeVisible()
})

it('sends an MCP connection as JSON and rejects credential-bearing URLs', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue(publishedResult('ext_mcp'))
  const onPublished = vi.fn()
  mount(
    <PublishDialog
      open
      mode='create'
      onOpenChange={() => {}}
      onPublished={onPublished}
    />
  )
  const user = userEvent.setup()
  await user.selectOptions(screen.getByLabelText('Kind'), 'mcp')
  await user.type(screen.getByLabelText('Name'), '搜索')
  await user.type(screen.getByLabelText('Summary'), '搜索连接')
  await user.type(screen.getByLabelText('Connection name'), 'demo-search')
  const url = screen.getByLabelText('Endpoint URL')
  await user.type(url, 'https://example.test/mcp?token=demo')
  await user.type(screen.getByLabelText('Version'), '1.0.0')
  await user.click(screen.getByRole('button', { name: 'Publish' }))
  expect(
    await screen.findByText(
      'Use an HTTPS URL without credentials, query parameters, or fragments.'
    )
  ).toBeVisible()
  expect(post).not.toHaveBeenCalled()
  await user.clear(url)
  await user.type(url, 'https://example.test/mcp')
  await user.click(screen.getByRole('button', { name: 'Publish' }))
  await waitFor(() => expect(onPublished).toHaveBeenCalledOnce())
  expect(post).toHaveBeenCalledWith(
    `${base}/direct-publish`,
    expect.objectContaining({
      mcpTemplate: {
        name: 'demo-search',
        url: 'https://example.test/mcp',
        transport: 'http',
        authMethod: 'header',
      },
      release: { version: '1.0.0', changelog: {} },
    }),
    expect.anything()
  )
})

it('publishes a new plugin version without a manual version field', async () => {
  const post = vi
    .spyOn(api, 'post')
    .mockResolvedValue(publishedResult('ext_plugin'))
  const onPublished = vi.fn()
  const extension: AdminExtension = {
    extensionId: 'ext_plugin',
    kind: 'plugin',
    slug: 'demo-plugin',
    runtimeKey: 'codey.market.demo',
    status: 'listed',
    editRevision: 4,
  }
  mount(
    <PublishDialog
      open
      mode='version'
      extension={extension}
      onOpenChange={() => {}}
      onPublished={onPublished}
    />
  )
  const user = userEvent.setup()
  expect(screen.queryByLabelText('Version')).toBeNull()
  await user.upload(
    screen.getByLabelText('Plugin package (.tgz)'),
    new File(['tgz-bytes'], 'plugin.tgz', { type: 'application/gzip' })
  )
  await user.type(screen.getByLabelText("What's new (optional)"), '修复问题')
  await user.click(screen.getByRole('button', { name: 'Publish new version' }))
  await waitFor(() => expect(onPublished).toHaveBeenCalledOnce())
  const payload = readPayload(post.mock.calls[0])
  expect(payload.extensionId).toBe('ext_plugin')
  expect(payload.extension).toBeUndefined()
  expect(payload.release.version).toBeUndefined()
  expect(payload.release.changelog).toEqual({ en: '修复问题' })
  expect(payload.release.targets).toContain('macos-arm64')
})

it('saves edited metadata immediately while keeping the other language', async () => {
  const patch = vi
    .spyOn(api, 'patch')
    .mockResolvedValue(response({ extension: { extensionId: 'ext_demo' } }))
  const onSaved = vi.fn()
  const extension: AdminExtension = {
    extensionId: 'ext_demo',
    kind: 'skill',
    slug: 'demo',
    displayName: { en: 'Demo', 'zh-CN': '演示' },
    summary: { en: 'Summary', 'zh-CN': '摘要' },
    publisher: { en: 'CodeY', 'zh-CN': 'CodeY 官方' },
    category: 'productivity',
    icon: 'sparkles',
    tags: ['a', 'b'],
    rank: 3,
    featured: true,
    status: 'listed',
    editRevision: 7,
  }
  mount(
    <EditExtensionDialog
      open
      extension={extension}
      onOpenChange={() => {}}
      onSaved={onSaved}
    />
  )
  const user = userEvent.setup()
  const name = screen.getByLabelText('Name')
  expect(name).toHaveValue('Demo')
  await user.clear(name)
  await user.type(name, 'Demo 2')
  await user.click(screen.getByRole('checkbox', { name: 'Featured' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  expect(patch).toHaveBeenCalledWith(
    `${base}/extensions/ext_demo`,
    {
      expectedRevision: 7,
      displayName: { en: 'Demo 2', 'zh-CN': '演示' },
      summary: { en: 'Summary', 'zh-CN': '摘要' },
      publisher: { en: 'CodeY', 'zh-CN': 'CodeY 官方' },
      description: {},
      category: 'productivity',
      icon: 'sparkles',
      tags: ['a', 'b'],
      rank: 3,
      featured: false,
    },
    expect.anything()
  )
})
