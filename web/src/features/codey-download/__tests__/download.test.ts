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
import { describe, expect, it } from 'vitest'

import { parseRelease } from '../api'
import { detectPlatform, formatSize, recommendAsset } from '../lib/platform'

const PAYLOAD = {
  tag_name: 'v0.3.2',
  published_at: '2026-08-04T07:12:12Z',
  html_url: 'https://github.com/ysmjjsy/CodeY-Releases/releases/tag/v0.3.2',
  assets: [
    {
      name: 'CodeY_0.3.2_aarch64.dmg',
      size: 630_749_216,
      browser_download_url: 'https://example.test/aarch64.dmg',
    },
    {
      name: 'CodeY_0.3.2_aarch64.dmg.sig',
      size: 404,
      browser_download_url: 'https://example.test/aarch64.dmg.sig',
    },
    {
      name: 'CodeY_0.3.2_x64.dmg',
      size: 660_507_860,
      browser_download_url: 'https://example.test/x64.dmg',
    },
    {
      name: 'CodeY_0.3.2_x64-setup.exe',
      size: 207_810_300,
      browser_download_url: 'https://example.test/x64-setup.exe',
    },
    {
      name: 'CodeY_0.3.2_amd64.AppImage',
      size: 368_790_008,
      browser_download_url: 'https://example.test/amd64.AppImage',
    },
    {
      name: 'latest.json',
      size: 8978,
      browser_download_url: 'https://example.test/latest.json',
    },
  ],
}

describe('CodeY release data', () => {
  it('keeps installers with their signatures and drops updater files', () => {
    const release = parseRelease(PAYLOAD)
    expect(release.version).toBe('0.3.2')
    expect(release.assets.map((asset) => asset.name)).toEqual([
      'CodeY_0.3.2_aarch64.dmg',
      'CodeY_0.3.2_amd64.AppImage',
      'CodeY_0.3.2_x64-setup.exe',
      'CodeY_0.3.2_x64.dmg',
    ])
    expect(release.assets[0]?.signatureUrl).toBe(
      'https://example.test/aarch64.dmg.sig'
    )
    expect(release.assets[1]?.signatureUrl).toBeNull()
  })

  it('recommends Apple Silicon on macOS and falls back to x64 elsewhere', () => {
    const release = parseRelease(PAYLOAD)
    const arm = detectPlatform({
      userAgentData: { platform: 'macOS', architecture: 'arm' },
      userAgent: '',
    })
    expect(recommendAsset(release, arm).asset?.name).toBe(
      'CodeY_0.3.2_aarch64.dmg'
    )

    const unknown = detectPlatform({ userAgent: '' })
    expect(recommendAsset(release, unknown).asset?.name).toBe(
      recommendAsset(release, detectPlatform({ userAgent: '' })).asset?.name
    )
    expect(unknown.confident).toBe(false)

    const linux = detectPlatform({
      userAgentData: { platform: 'Linux' },
      userAgent: '',
    })
    expect(recommendAsset(release, linux).asset?.name).toBe(
      'CodeY_0.3.2_amd64.AppImage'
    )
  })

  it('formats file sizes as readable decimal values', () => {
    expect(formatSize(630_749_216, 'en-US')).toBe('601.5 MB')
  })
})
