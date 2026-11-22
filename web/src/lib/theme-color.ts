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
import { useEffect, useState } from 'react'

/**
 * Resolve any CSS color value (a token reference, `color-mix()`, …) to an
 * `rgba()` string a canvas chart can draw with. The value is applied to a
 * probe element so theme overrides apply, and normalized through a canvas
 * because tokens are written as `oklch()` / `color-mix()`, which chart
 * libraries do not parse.
 */
export function resolveColorValue(value: string): string | undefined {
  if (typeof document === 'undefined') return undefined

  const probe = document.createElement('div')
  probe.style.color = value
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const computedColor = getComputedStyle(probe).color
  probe.remove()
  if (!computedColor) return undefined

  // OffscreenCanvas exists in every browser that needs the normalization but
  // is absent in jsdom, where probing a canvas element would only log noise.
  if (typeof OffscreenCanvas !== 'undefined') {
    const context = new OffscreenCanvas(1, 1).getContext('2d')
    if (context) {
      context.fillStyle = computedColor
      context.fillRect(0, 0, 1, 1)
      const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
      return `rgba(${red}, ${green}, ${blue}, ${(alpha / 255).toFixed(2)})`
    }
  }
  return computedColor
}

export function resolveThemeColor(cssVariable: string): string | undefined {
  return resolveColorValue(`var(${cssVariable})`)
}

/**
 * Track a theme color token. The light/dark class on `<html>` is applied by a
 * provider effect that runs after this hook's, so the color is re-resolved
 * when it changes.
 */
export function useThemeColor(cssVariable: string): string | undefined {
  const [color, setColor] = useState<string | undefined>()

  useEffect(() => {
    const update = () => setColor(resolveThemeColor(cssVariable))
    update()

    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    return () => observer.disconnect()
  }, [cssVariable])

  return color
}
