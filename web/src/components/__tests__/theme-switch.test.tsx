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
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeSwitch } from '@/components/theme-switch'
import { ThemeProvider } from '@/context/theme-provider'

const MODE_KEY = 'codeguys:theme:v1:mode'

function mockSystemTheme(theme: 'dark' | 'light') {
  const original = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    ...original(query),
    matches: query.includes('prefers-color-scheme')
      ? theme === 'dark'
      : original(query).matches,
  }))
}

function renderSwitch() {
  return render(
    <ThemeProvider>
      <ThemeSwitch />
    </ThemeProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.classList.remove('light', 'dark')
})

describe('theme switch', () => {
  it('follows the system preference until the first click, then toggles explicitly', async () => {
    mockSystemTheme('dark')
    const user = userEvent.setup()
    renderSwitch()

    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem(MODE_KEY)).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Toggle theme' }))

    await waitFor(() => expect(document.documentElement).toHaveClass('light'))
    expect(localStorage.getItem(MODE_KEY)).toBe('light')

    await user.click(screen.getByRole('button', { name: 'Toggle theme' }))

    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
  })

  it('toggles from the stored mode instead of the system preference', async () => {
    localStorage.setItem(MODE_KEY, 'light')
    mockSystemTheme('dark')
    const user = userEvent.setup()
    renderSwitch()

    expect(document.documentElement).toHaveClass('light')

    await user.click(screen.getByRole('button', { name: 'Toggle theme' }))

    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
  })
})
