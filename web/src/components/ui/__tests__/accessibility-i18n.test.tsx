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
import { act, render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest'

import { Card, CardTitle } from '@/components/ui/card'
import {
  Carousel,
  CarouselContent,
  CarouselItem,
} from '@/components/ui/carousel'
import { Command, CommandDialog } from '@/components/ui/command'

beforeAll(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
})

afterAll(() => {
  vi.unstubAllGlobals()
})

async function setChineseLanguage() {
  i18next.addResourceBundle(
    'zhCN',
    'translation',
    {
      carousel: '轮播',
      slide: '幻灯片',
      'Command Palette': '命令面板',
      'Search for a command to run...': '输入要执行的命令或搜索...',
    },
    true,
    true
  )
  await act(() => i18next.changeLanguage('zhCN'))
}

afterEach(async () => {
  await act(() => i18next.changeLanguage('en'))
})

test('localizes carousel role descriptions', async () => {
  await setChineseLanguage()

  render(
    <Carousel>
      <CarouselContent>
        <CarouselItem>内容</CarouselItem>
      </CarouselContent>
    </Carousel>
  )

  expect(document.querySelector('[data-slot="carousel"]')).toHaveAttribute(
    'aria-roledescription',
    '轮播'
  )
  expect(document.querySelector('[data-slot="carousel-item"]')).toHaveAttribute(
    'aria-roledescription',
    '幻灯片'
  )
})

test('localizes command dialog defaults', async () => {
  await setChineseLanguage()

  render(
    <CommandDialog open onOpenChange={() => undefined}>
      <Command />
    </CommandDialog>
  )

  expect(screen.getByRole('dialog', { name: '命令面板' })).toBeInTheDocument()
  expect(screen.getByText('输入要执行的命令或搜索...')).toBeInTheDocument()
})

test('renders card titles with the requested semantic heading level', () => {
  render(
    <Card>
      <CardTitle as='h1'>隐私政策</CardTitle>
    </Card>
  )

  expect(
    screen.getByRole('heading', { level: 1, name: '隐私政策' })
  ).toBeInTheDocument()
})
