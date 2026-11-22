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
import { resolveColorValue, resolveThemeColor } from '@/lib/theme-color'

export type ChartThemeMode = 'light' | 'dark'

export const CHART_THEME_LIGHT = 'codeguys-light'
export const CHART_THEME_DARK = 'codeguys-dark'

type VChartTheme = Parameters<
  (typeof import('@visactor/vchart'))['ThemeManager']['registerTheme']
>[1]

const CHART_TOKEN_NAMES = [
  '--chart-1',
  '--chart-2',
  '--chart-3',
  '--chart-4',
  '--chart-5',
] as const

/* Used only when the DOM cannot resolve the theme tokens (for example in a
   non-browser test environment). Keep in sync with theme.css. */
const FALLBACK_BASE: Record<ChartThemeMode, readonly string[]> = {
  light: ['#df381b', '#008ab3', '#6062db', '#009172', '#c67700'],
  dark: ['#f25435', '#00c2f3', '#8991ff', '#00c09a', '#f5a420'],
}

const FALLBACK_TEXT: Record<ChartThemeMode, string> = {
  light: 'rgba(16, 19, 24, 0.62)',
  dark: 'rgba(242, 244, 248, 0.68)',
}

const FALLBACK_GRID: Record<ChartThemeMode, string> = {
  light: 'rgba(16, 19, 24, 0.08)',
  dark: 'rgba(242, 244, 248, 0.09)',
}

type ChartThemeColors = {
  foreground: string
  mutedForeground: string
  border: string
  popover: string
  muted: string
  destructive: string
  warning: string
  success: string
  info: string
  fontFamily: string
}

type ChartThemeData = {
  palette: string[]
  colors: ChartThemeColors | null
}

type ChartTokenColors = {
  textColor: string
  gridColor: string
}

const themeDataCache = new Map<ChartThemeMode, ChartThemeData>()
const tokenColorCache = new Map<ChartThemeMode, ChartTokenColors>()

function currentMode(): ChartThemeMode {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function isCanvasColor(value: string | undefined): value is string {
  return typeof value === 'string' && /^(#|rgb)/i.test(value)
}

function readColor(variable: string): string | null {
  const value = resolveThemeColor(variable)
  return isCanvasColor(value) ? value : null
}

function hexToRgb(hex: string): [number, number, number] | null {
  const value = hex.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(value)) return null
  const parsed = Number.parseInt(value, 16)
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255]
}

function mixHex(a: string, b: string, weight: number): string {
  const first = hexToRgb(a)
  const second = hexToRgb(b)
  if (!first || !second) return a
  const ratio = weight / 100
  const mixed = first.map((channel, index) =>
    Math.round(channel * ratio + second[index] * (1 - ratio))
  )
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
}

function mixColor(a: string, b: string, weight: number): string {
  const mixed = resolveColorValue(`color-mix(in oklch, ${a} ${weight}%, ${b})`)
  return isCanvasColor(mixed) ? mixed : mixHex(a, b, weight)
}

/* One hue family per brand chart token, then lighter/darker variants of the
   same five hues. This keeps a multi-series chart on-brand instead of falling
   back to the library's blue-first palette. */
function buildPalette(
  base: readonly string[],
  foreground: string,
  background: string,
  mix: (a: string, b: string, weight: number) => string
): string[] {
  return [
    ...base,
    ...base.map((color) => mix(color, foreground, 72)),
    ...base.map((color) => mix(color, background, 55)),
    ...base.map((color) => mix(color, foreground, 45)),
    ...base.map((color) => mix(color, background, 78)),
  ]
}

function fallbackPalette(mode: ChartThemeMode): string[] {
  const foreground = mode === 'dark' ? '#f2f4f8' : '#101318'
  const background = mode === 'dark' ? '#0b0d12' : '#f8f9fb'
  return buildPalette(FALLBACK_BASE[mode], foreground, background, mixHex)
}

function loadThemeData(mode: ChartThemeMode): ChartThemeData {
  const cached = themeDataCache.get(mode)
  if (cached) return cached

  const base = CHART_TOKEN_NAMES.map(readColor)
  const foreground = readColor('--foreground')
  const background = readColor('--background')
  const mutedForeground = readColor('--muted-foreground')
  const border = readColor('--border')
  const popover = readColor('--popover')
  const muted = readColor('--muted')
  const destructive = readColor('--destructive')
  const warning = readColor('--warning')
  const success = readColor('--success')
  const info = readColor('--info')

  const hasBase = base.every((color): color is string => color !== null)
  const palette =
    hasBase && foreground && background
      ? buildPalette(base, foreground, background, mixColor)
      : fallbackPalette(mode)

  const colors: ChartThemeColors | null =
    hasBase &&
    foreground &&
    background &&
    mutedForeground &&
    border &&
    popover &&
    muted &&
    destructive &&
    warning &&
    success &&
    info
      ? {
          foreground,
          mutedForeground,
          border,
          popover,
          muted,
          destructive,
          warning,
          success,
          info,
          fontFamily:
            typeof document !== 'undefined'
              ? getComputedStyle(document.body).fontFamily || 'sans-serif'
              : 'sans-serif',
        }
      : null

  const data: ChartThemeData = { palette, colors }
  if (colors) themeDataCache.set(mode, data)
  return data
}

export function getChartThemeName(mode: ChartThemeMode): string {
  return mode === 'dark' ? CHART_THEME_DARK : CHART_THEME_LIGHT
}

export function getBrandChartPalette(
  mode: ChartThemeMode = currentMode()
): string[] {
  return loadThemeData(mode).palette
}

export function getChartTokenColors(
  mode: ChartThemeMode = currentMode()
): ChartTokenColors {
  const cached = tokenColorCache.get(mode)
  if (cached) return cached

  const textColor = readColor('--muted-foreground')
  const gridColor = resolveColorValue(
    'color-mix(in oklch, var(--foreground) 9%, transparent)'
  )
  const data: ChartTokenColors = {
    textColor: textColor ?? FALLBACK_TEXT[mode],
    gridColor: isCanvasColor(gridColor) ? gridColor : FALLBACK_GRID[mode],
  }
  if (textColor && isCanvasColor(gridColor)) tokenColorCache.set(mode, data)
  return data
}

export function buildVChartTheme(mode: ChartThemeMode): VChartTheme {
  const { palette, colors } = loadThemeData(mode)
  const theme: VChartTheme = {
    name: getChartThemeName(mode),
    type: mode,
    background: 'transparent',
    colorScheme: {
      default: {
        dataScheme: [
          { maxDomainLength: 10, scheme: palette.slice(0, 10) },
          { scheme: palette },
        ],
        ...(colors
          ? {
              palette: {
                backgroundColor: 'transparent',
                borderColor: colors.border,
                axisGridColor: colors.border,
                axisDomainColor: colors.border,
                axisLabelFontColor: colors.mutedForeground,
                primaryFontColor: colors.foreground,
                secondaryFontColor: colors.mutedForeground,
                tertiaryFontColor: colors.mutedForeground,
                popupBackgroundColor: colors.popover,
                hoverBackgroundColor: colors.muted,
                markLabelBackgroundColor: colors.popover,
                dangerColor: colors.destructive,
                warningColor: colors.warning,
                successColor: colors.success,
                infoColor: colors.info,
              },
            }
          : {}),
      },
    },
  }
  if (colors) theme.fontFamily = colors.fontFamily
  return theme
}
