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
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Sidebar, SidebarProvider, SidebarTrigger } from '../sidebar'

/**
 * Tablet contract of the one-shell-three-endpoints spec: entering the
 * 768–1023px band collapses the console sidebar into the 68px icon rail
 * without touching the user's persisted desktop preference, and leaving the
 * band restores the cookie preference.
 */

function stubViewport(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => {
      const evaluate = () => {
        const w = window.innerWidth
        if (query === '(min-width: 768px) and (max-width: 1023px)') {
          return w >= 768 && w <= 1023
        }
        if (query === '(max-width: 767px)') return w <= 767
        return false
      }
      const listeners = new Set<() => void>()
      return {
        get matches() {
          return evaluate()
        },
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
        removeEventListener: (_event: string, cb: () => void) =>
          listeners.delete(cb),
        dispatchEvent: () => false,
      } as unknown as MediaQueryList
    },
  })
}

function renderSidebar() {
  document.cookie = 'sidebar_state=true; path=/; max-age=0'
  document.cookie = 'sidebar_state=; path=/; max-age=0'
  return render(
    <SidebarProvider>
      <Sidebar collapsible='icon'>
        <div>nav content</div>
      </Sidebar>
      <SidebarTrigger data-testid='trigger' />
    </SidebarProvider>
  )
}

const defaultMatchMedia = window.matchMedia
const defaultInnerWidth = window.innerWidth

beforeEach(() => {
  // jsdom has no viewport; useMediaQuery's first evaluation reads
  // window.innerWidth through the width-query stub.
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: defaultInnerWidth,
  })
})

afterEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: defaultMatchMedia,
  })
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: defaultInnerWidth,
  })
  vi.restoreAllMocks()
})

describe('the tablet icon rail', () => {
  it('collapses the sidebar into the rail inside the tablet band without writing the cookie', () => {
    stubViewport(900)
    renderSidebar()

    const sidebar = document.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
    expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    expect(document.cookie).not.toContain('sidebar_state')
  })

  it('keeps manual expansion inside the tablet band transient', async () => {
    stubViewport(900)
    renderSidebar()

    const user = userEvent.setup()
    await user.click(screen.getByTestId('trigger'))

    const sidebar = document.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-state', 'expanded')
    // A viewport-driven adaptation must never overwrite the desktop choice.
    expect(document.cookie).not.toContain('sidebar_state=false')
  })
})
