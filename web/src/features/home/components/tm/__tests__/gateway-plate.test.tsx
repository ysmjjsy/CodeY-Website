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
import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { TmGatewayPlate } from '../tm-gateway-plate'

const themeState = vi.hoisted(() => ({
  resolvedTheme: 'light' as 'light' | 'dark',
}))

vi.mock('@/context/theme-provider', () => ({
  useTheme: () => themeState,
}))

describe('gateway plate', () => {
  beforeEach(() => {
    themeState.resolvedTheme = 'light'
  })

  it('uses the light plate as a lazy decorative image', () => {
    const { container } = render(<TmGatewayPlate />)
    const image = container.querySelector('img')

    expect(image).toHaveAttribute('src', '/images/home/gateway-light-2k.webp')
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveAttribute('aria-hidden', 'true')
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'One protocol, many providers',
      })
    ).toBeVisible()
  })

  it('switches to the dark plate when the theme resolves dark', () => {
    themeState.resolvedTheme = 'dark'
    const { container } = render(<TmGatewayPlate />)

    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      '/images/home/gateway-dark-2k.webp'
    )
  })
})
