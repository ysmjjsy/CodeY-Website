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
import { useTheme } from '@/context/theme-provider'

export type HomePlateKey = 'gateway' | 'ledger' | 'market'

const PLATE_IMAGES = {
  gateway: {
    light: {
      src: '/images/home/gateway-light-2k.webp',
      srcSet:
        '/images/home/gateway-light-2k.webp 1672w, /images/home/gateway-light-4k.webp 3840w',
    },
    dark: {
      src: '/images/home/gateway-dark-2k.webp',
      srcSet:
        '/images/home/gateway-dark-2k.webp 1672w, /images/home/gateway-dark-4k.webp 3840w',
    },
  },
  ledger: {
    light: {
      src: '/images/home/ledger-light-2k.webp',
      srcSet:
        '/images/home/ledger-light-2k.webp 1834w, /images/home/ledger-light-4k.webp 3840w',
    },
    dark: {
      src: '/images/home/ledger-dark-2k.webp',
      srcSet:
        '/images/home/ledger-dark-2k.webp 1834w, /images/home/ledger-dark-4k.webp 3840w',
    },
  },
  market: {
    light: {
      src: '/images/home/market-light-2k.webp',
      srcSet:
        '/images/home/market-light-2k.webp 1832w, /images/home/market-light-4k.webp 3839w',
    },
    dark: {
      src: '/images/home/market-dark-2k.webp',
      srcSet:
        '/images/home/market-dark-2k.webp 1832w, /images/home/market-dark-4k.webp 3839w',
    },
  },
} as const

interface TmPlateImageProps {
  plate: HomePlateKey
  className?: string
  sizes?: string
}

export function TmPlateImage(props: TmPlateImageProps) {
  const { resolvedTheme } = useTheme()
  const image = PLATE_IMAGES[props.plate][resolvedTheme]

  return (
    <img
      className={props.className}
      src={image.src}
      srcSet={image.srcSet}
      sizes={props.sizes ?? '100vw'}
      alt=''
      aria-hidden='true'
      loading='lazy'
      decoding='async'
    />
  )
}
