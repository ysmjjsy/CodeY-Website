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
import type { CSSProperties } from 'react'

import { DEFAULT_LOGO } from '@/lib/constants'
import { cn } from '@/lib/utils'

type BrandMarkProps = {
  src?: string
  alt?: string
  className?: string
  style?: CSSProperties
  decorative?: boolean
}

/**
 * Renders the system logo. The bundled CodeGuys raster has a white tile baked
 * in, so for that asset the transparent silhouette is painted as a mask and
 * only the icon shows in both themes. Administrator-supplied logos render as
 * ordinary images.
 */
export function BrandMark(props: BrandMarkProps) {
  const src = props.src

  if (src && src !== DEFAULT_LOGO) {
    return (
      <img
        src={src}
        alt={props.alt ?? ''}
        aria-hidden={props.decorative || undefined}
        className={props.className}
        style={props.style}
      />
    )
  }

  const labelled = !props.decorative && Boolean(props.alt)
  const maskImage = "url('/codeguys-mark.png')"

  return (
    <span
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? props.alt : undefined}
      aria-hidden={labelled ? undefined : true}
      className={cn('brand-mark', props.className)}
      style={{
        WebkitMaskImage: maskImage,
        maskImage,
        ...props.style,
      }}
    />
  )
}
