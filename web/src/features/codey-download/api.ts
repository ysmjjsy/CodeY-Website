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
export const RELEASES_API_URL =
  'https://api.github.com/repos/ysmjjsy/CodeY-Releases/releases/latest'
export const RELEASES_PAGE_URL =
  'https://github.com/ysmjjsy/CodeY-Releases/releases/latest'
export const RELEASES_ALL_URL =
  'https://github.com/ysmjjsy/CodeY-Releases/releases'
export type CodeyPlatform = 'macos' | 'windows' | 'linux'
export type CodeyArchitecture = 'x64' | 'arm64'

export interface CodeyReleaseAsset {
  name: string
  size: number
  downloadUrl: string
  signatureUrl: string | null
}

export interface CodeyRelease {
  version: string
  publishedAt: string
  htmlUrl: string
  assets: CodeyReleaseAsset[]
}

interface GitHubReleaseAsset {
  name: string
  size: number
  browser_download_url: string
}

interface GitHubRelease {
  tag_name: string
  published_at: string
  html_url: string
  assets: GitHubReleaseAsset[]
}

function signatureName(assetName: string): string {
  return `${assetName}.sig`
}

/** Keep only desktop installers. Updater manifests and detached signatures
    are linked from each installer instead of cluttering the file lists. */
function isInstaller(name: string): boolean {
  return (
    name.endsWith('.dmg') ||
    name.endsWith('.msi') ||
    name.endsWith('.exe') ||
    name.endsWith('.AppImage') ||
    name.endsWith('.deb') ||
    name.endsWith('.rpm')
  )
}

export function parseRelease(payload: unknown): CodeyRelease {
  const release = payload as GitHubRelease
  if (
    !release ||
    typeof release.tag_name !== 'string' ||
    typeof release.published_at !== 'string' ||
    !Array.isArray(release.assets)
  ) {
    throw new Error('Invalid CodeY release response')
  }

  const assetsByName = new Map(
    release.assets.map((asset) => [asset.name, asset])
  )
  const assets = release.assets
    .filter((asset) => isInstaller(asset.name))
    .map((asset) => {
      const signature = assetsByName.get(signatureName(asset.name))
      return {
        name: asset.name,
        size: asset.size,
        downloadUrl: asset.browser_download_url,
        signatureUrl: signature?.browser_download_url ?? null,
      }
    })
    .sort((left, right) => left.name.localeCompare(right.name))

  return {
    version: release.tag_name.replace(/^v/i, ''),
    publishedAt: release.published_at,
    htmlUrl: release.html_url || RELEASES_PAGE_URL,
    assets,
  }
}

export async function fetchLatestRelease(): Promise<CodeyRelease> {
  const response = await fetch(RELEASES_API_URL, {
    headers: { Accept: 'application/vnd.github+json' },
  })
  if (!response.ok) {
    throw new Error(`GitHub release request failed: ${response.status}`)
  }
  return parseRelease(await response.json())
}
