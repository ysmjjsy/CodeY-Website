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
import { useState } from 'react'
import { expect, test, vi } from 'vitest'

import { NotificationPopover } from '../notification-popover'

// Full-motion ring choreography. This file must live apart from
// notification-popover.test.tsx: motion's reduced-motion preference is a
// module singleton latched lazily on the first render, so the two
// environments cannot share a test file. ESM hoisting puts the imports above
// this override regardless of source order, which is safe because nothing
// reads the preference until a component mounts. Here the media query
// reports no preference.
Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  writable: true,
  value: (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList,
})

vi.mock('motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion')>()),
  animate: vi.fn(() => Promise.resolve()),
}))

async function mockedAnimate() {
  const { animate } = await import('motion')
  return vi.mocked(animate)
}

function Host(props: { loading?: boolean }) {
  const [count, setCount] = useState(0)
  return (
    <>
      <button type='button' onClick={() => setCount((c) => c + 1)}>
        simulate
      </button>
      <NotificationPopover
        open={false}
        onOpenChange={() => undefined}
        unreadCount={count}
        activeTab='notice'
        onTabChange={() => undefined}
        notice=''
        announcements={[]}
        loading={props.loading ?? false}
      />
    </>
  )
}

test('a newly arriving unread notification swings the bell body and clapper', async () => {
  const animate = await mockedAnimate()
  animate.mockClear()
  const user = userEvent.setup()
  render(<Host />)

  await user.click(screen.getByRole('button', { name: 'simulate' }))

  // The body is pulled to 14° and sprung home; the clapper counter-swings to
  // -8° a half beat late.
  const rotations = animate.mock.calls
    .map(([, keyframes]) =>
      typeof keyframes === 'object' &&
      keyframes !== null &&
      'rotate' in keyframes
        ? (keyframes.rotate as number[])
        : null
    )
    .filter((r) => r !== null)
  expect(rotations.some((r) => r.includes(14) && r.includes(0))).toBe(true)
  expect(rotations.some((r) => r.includes(-8))).toBe(true)
})

test('the first unread pops the badge from scale zero', async () => {
  const animate = await mockedAnimate()
  animate.mockClear()
  const user = userEvent.setup()
  render(<Host />)

  await user.click(screen.getByRole('button', { name: 'simulate' }))

  expect(
    animate.mock.calls.some(
      ([, keyframes]) =>
        typeof keyframes === 'object' &&
        keyframes !== null &&
        'scale' in keyframes &&
        Array.isArray(keyframes.scale) &&
        keyframes.scale[0] === 0 &&
        keyframes.scale[1] === 1
    )
  ).toBe(true)
})

test('a further increment swells the badge instead of popping it again', async () => {
  const animate = await mockedAnimate()
  const user = userEvent.setup()
  render(<Host />)

  await user.click(screen.getByRole('button', { name: 'simulate' }))
  animate.mockClear()
  await user.click(screen.getByRole('button', { name: 'simulate' }))

  const scaleCalls = animate.mock.calls.filter(
    ([, keyframes]) =>
      typeof keyframes === 'object' &&
      keyframes !== null &&
      'scale' in keyframes
  )
  expect(scaleCalls).toHaveLength(1)
  expect(scaleCalls[0][1]).toMatchObject({ scale: [1, 1.22, 1] })
})

test('the initial loading pass settles silently, then a real increment rings', async () => {
  const animate = await mockedAnimate()
  animate.mockClear()
  const user = userEvent.setup()
  function LoadingHost() {
    const [loading, setLoading] = useState(true)
    const [count, setCount] = useState(0)
    return (
      <>
        <button type='button' onClick={() => setCount(2)}>
          data arrives
        </button>
        <button type='button' onClick={() => setLoading(false)}>
          loading done
        </button>
        <button type='button' onClick={() => setCount(3)}>
          new mail
        </button>
        <NotificationPopover
          open={false}
          onOpenChange={() => undefined}
          unreadCount={count}
          activeTab='notice'
          onTabChange={() => undefined}
          notice=''
          announcements={[]}
          loading={loading}
        />
      </>
    )
  }
  render(<LoadingHost />)

  // First the unread count is revealed while still loading, then the loading
  // pass ends — in either order of arrival the initial count must stay silent.
  await user.click(screen.getByRole('button', { name: 'data arrives' }))
  await user.click(screen.getByRole('button', { name: 'loading done' }))
  expect(animate).not.toHaveBeenCalled()

  // A notification arriving after the initial pass is new mail and rings.
  await user.click(screen.getByRole('button', { name: 'new mail' }))
  expect(animate).toHaveBeenCalled()
})
