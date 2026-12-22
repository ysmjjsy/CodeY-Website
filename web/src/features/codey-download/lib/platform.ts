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
import type {
  CodeyArchitecture,
  CodeyPlatform,
  CodeyRelease,
  CodeyReleaseAsset,
} from '../api'

export interface DetectedPlatform {
  platform: CodeyPlatform | null
  architecture: CodeyArchitecture | null
  /** macOS has two published builds; x64 covers the other platforms. */
  confident: boolean
}

interface NavigatorLike {
  userAgentData?: {
    platform?: string
    architecture?: string
  }
  platform?: string
  userAgent?: string
  maxTouchPoints?: number
}

function normalizeArch(value: string | undefined): CodeyArchitecture | null {
  if (!value) return null
  const normalized = value.toLowerCase()
  if (normalized.includes('arm') || normalized.includes('aarch64')) {
    return 'arm64'
  }
  if (
    normalized.includes('x86_64') ||
    normalized.includes('x64') ||
    normalized.includes('amd64') ||
    normalized === 'x86'
  ) {
    return 'x64'
  }
  return null
}

function macArchitecture(hints: NavigatorLike): CodeyArchitecture | null {
  const highEntropy = normalizeArch(hints.userAgentData?.architecture)
  if (highEntropy) return highEntropy
  if (typeof navigator === 'undefined') return null
  const standalone = (navigator as Navigator & {
    standalone?: boolean
  }).standalone
  if (standalone === true) return 'arm64'
  return null
}

/**
 * Detection is advisory: the full file list is always present, and an
 * unknown platform still gets an x64 recommendation rather than a dead end.
 */
export function detectPlatform(hints: NavigatorLike): DetectedPlatform {
  const platformHint = (hints.userAgentData?.platform || hints.platform || '')
    .toLowerCase()
  const userAgent = (hints.userAgent || '').toLowerCase()
  const isMac = platformHint.includes('mac') || /macintosh|mac os x/.test(userAgent)
  const isWindows = platformHint.includes('win') || /windows/.test(userAgent)
  const isLinux = platformHint.includes('linux') || /linux/.test(userAgent)
  let platform: CodeyPlatform | null = null
  if (isMac) platform = 'macos'
  else if (isWindows) platform = 'windows'
  else if (isLinux) platform = 'linux'

  if (platform === 'macos') {
    const architecture = macArchitecture(hints)
    return {
      platform,
      architecture,
      confident: architecture !== null,
    }
  }

  const architecture = normalizeArch(
    hints.userAgentData?.architecture || userAgent
  )
  return {
    platform,
    architecture: platform === 'windows' ? architecture : 'x64',
    confident: platform !== null,
  }
}

function isSignature(name: string): boolean {
  return name.endsWith('.sig')
}

function matchesArchitecture(asset: CodeyReleaseAsset, arch: CodeyArchitecture) {
  const name = asset.name.toLowerCase()
  if (arch === 'arm64') {
    return name.includes('arm64') || name.includes('aarch64')
  }
  return (
    name.includes('x64') ||
    name.includes('amd64') ||
    name.includes('x86_64')
  )
}

function platformAssets(
  release: CodeyRelease,
  platform: CodeyPlatform
): CodeyReleaseAsset[] {
  return release.assets.filter((asset) => {
    const name = asset.name.toLowerCase()
    if (isSignature(name)) return false
    if (platform === 'macos') return name.endsWith('.dmg')
    if (platform === 'windows') {
      return name.endsWith('.msi') || name.endsWith('.exe')
    }
    return (
      name.endsWith('.appimage') ||
      name.endsWith('.deb') ||
      name.endsWith('.rpm')
    )
  })
}

export function recommendAsset(
  release: CodeyRelease,
  detected: DetectedPlatform
): { asset: CodeyReleaseAsset | null; platform: CodeyPlatform } {
  const platform = detected.platform ?? 'macos'
  const candidates = platformAssets(release, platform)
  const architecture = detected.architecture ?? 'x64'
  const archMatches = candidates.filter((asset) =>
    matchesArchitecture(asset, architecture)
  )
  const fallback = candidates.filter((asset) =>
    matchesArchitecture(asset, 'x64')
  )
  const pool = archMatches.length > 0 ? archMatches : fallback
  const preferred =
    pool.find((asset) => asset.name.toLowerCase().endsWith('.dmg')) ??
    pool.find((asset) => asset.name.toLowerCase().endsWith('.msi')) ??
    pool.find((asset) => asset.name.toLowerCase().endsWith('.exe')) ??
    pool[0]
  return { asset: preferred ?? null, platform }
}

export function platformAssetGroups(release: CodeyRelease) {
  const platforms: CodeyPlatform[] = ['macos', 'windows', 'linux']
  return platforms.map((platform) => ({
    platform,
    assets: platformAssets(release, platform),
  }))
}

export function formatSize(bytes: number, locale?: string): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return ''
  const units = ['B', 'KB', 'MB', 'GB']
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  )
  const value = new Intl.NumberFormat(locale, {
    maximumFractionDigits: exponent === 0 ? 0 : 1,
  }).format(bytes / 1024 ** exponent)
  return `${value} ${units[exponent]}`
}
