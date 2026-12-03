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
import { useState } from 'react'
import { expect, test, vi } from 'vitest'

import { NotificationPopover } from '../notification-popover'

vi.mock('motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion')>()),
  animate: vi.fn(() => Promise.resolve()),
}))

function renderPopover(unreadCount: number, loading = false) {
  function Host() {
    const [open, setOpen] = useState(false)
    const [tab, setTab] = useState<'notice' | 'announcements'>('notice')
    return (
      <NotificationPopover
        open={open}
        onOpenChange={setOpen}
        unreadCount={unreadCount}
        activeTab={tab}
        onTabChange={setTab}
        notice=''
        announcements={[]}
        loading={loading}
      />
    )
  }
  return render(<Host />)
}

test('the bell trigger announces no unread messages when the count is zero', () => {
  renderPopover(0)

  expect(
    screen.getByRole('button', { name: 'Notifications, no unread messages' })
  ).toBeInTheDocument()
  expect(document.querySelector('.cg-bell-badge')).toBeNull()
})

test('the unread count reaches the aria-label and the badge is decorative', () => {
  renderPopover(3)

  expect(
    screen.getByRole('button', {
      name: 'Notifications, 3 unread messages',
    })
  ).toBeInTheDocument()
  const badge = document.querySelector('.cg-bell-badge')
  expect(badge).toHaveTextContent('3')
  // The count is spoken through the aria-label; the badge stays silent.
  expect(badge).toHaveAttribute('aria-hidden', 'true')
})

test('the badge caps at 99+ beyond two digits', () => {
  renderPopover(140)

  expect(document.querySelector('.cg-bell-badge')).toHaveTextContent('99+')
})

test('the bell svg carries separate body and clapper parts for the swing', () => {
  renderPopover(0)

  expect(document.querySelector('.cg-bell-svg')).not.toBeNull()
  expect(document.querySelector('.cg-bell-body')).not.toBeNull()
  expect(document.querySelector('.cg-bell-clapper')).not.toBeNull()
})

test('reduced motion: a new unread notification never starts the swing', async () => {
  // The test environment forces prefers-reduced-motion (see test-setup.ts):
  // nothing may animate even when the unread count climbs.
  const { animate } = await import('motion')
  const mocked = vi.mocked(animate)
  mocked.mockClear()

  function Host() {
    const [count, setCount] = useState(0)
    return (
      <>
        <button type='button' onClick={() => setCount(2)}>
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
          loading={false}
        />
      </>
    )
  }
  const user = (await import('@testing-library/user-event')).default.setup()
  render(<Host />)
  await user.click(screen.getByRole('button', { name: 'simulate' }))

  expect(document.querySelector('.cg-bell-badge')).toHaveTextContent('2')
  expect(mocked).not.toHaveBeenCalled()
})
