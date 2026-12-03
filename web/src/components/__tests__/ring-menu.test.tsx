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
import { describe, expect, it, vi } from 'vitest'

import { RingMenu, type RingMenuAction } from '@/components/ring-menu'

function makeActions(onSelects?: Array<() => void>): RingMenuAction[] {
  const labels = ['Copy', 'Retry', 'Details']
  return labels.map((label, i) => ({
    key: label.toLowerCase(),
    icon: <svg data-testid={`icon-${label}`} />,
    label,
    onSelect: onSelects?.[i] ?? (() => {}),
  }))
}

function renderMenu(actions = makeActions()) {
  return render(
    <div>
      <RingMenu actions={actions} ariaLabel='Quick actions' />
    </div>
  )
}

describe('ring-menu', () => {
  it('trigger exposes menu button semantics and items stay out of the tab order', () => {
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'Quick actions' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    const items = screen.getAllByRole('menuitem', { hidden: true })
    expect(items).toHaveLength(3)
    items.forEach((item) => expect(item.tabIndex).toBe(-1))
  })

  it('every action carries its name as accessible label and as the hover tag', () => {
    const { container } = renderMenu()
    const copy = screen.getByRole('menuitem', { name: 'Copy', hidden: true })
    expect(copy.querySelector('.cg-ring-item-tip')?.textContent).toBe('Copy')
    expect(container.querySelectorAll('.cg-ring-item-tip')).toHaveLength(3)
  })

  it('clicking the trigger opens the fan and clicking an action fires onSelect and closes', async () => {
    const onCopy = vi.fn()
    const user = userEvent.setup()
    const { container } = renderMenu(makeActions([onCopy]))
    const trigger = screen.getByRole('button', { name: 'Quick actions' })

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(container.querySelector('.cg-ring-anchor')).toHaveClass('open')

    await user.click(screen.getByRole('menuitem', { name: 'Copy' }))
    expect(onCopy).toHaveBeenCalledTimes(1)
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('ArrowDown on the trigger opens and focuses the first item; arrows walk the arc', async () => {
    const user = userEvent.setup()
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'Quick actions' })
    trigger.focus()

    await user.keyboard('{ArrowDown}')
    const first = screen.getByRole('menuitem', { name: 'Copy' })
    expect(first).toHaveFocus()

    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('menuitem', { name: 'Retry' })).toHaveFocus()

    // Wraps around at the end
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(screen.getByRole('menuitem', { name: 'Details' })).toHaveFocus()

    await user.keyboard('{End}')
    expect(screen.getByRole('menuitem', { name: 'Details' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()
  })

  it('Escape closes the fan and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'Quick actions' })
    trigger.focus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Copy' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).toHaveFocus()
  })

  it('Tab leaves the fan without yanking focus back to the trigger', async () => {
    const user = userEvent.setup()
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'Quick actions' })
    trigger.focus()
    await user.keyboard('{ArrowDown}')

    await user.keyboard('{Tab}')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(trigger).not.toHaveFocus()
  })

  it('disabled actions are skipped by keyboard traversal and never fire', async () => {
    const onCopy = vi.fn()
    const onRetry = vi.fn()
    const user = userEvent.setup()
    const actions = makeActions([onCopy, onRetry])
    actions[0] = { ...actions[0], disabled: true } // Copy disabled
    renderMenu(actions)
    const trigger = screen.getByRole('button', { name: 'Quick actions' })
    trigger.focus()

    // ArrowDown opens into the first ENABLED item — disabled Copy is skipped
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Retry' })).toHaveFocus()

    // Traversal keeps skipping it
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('menuitem', { name: 'Details' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('menuitem', { name: 'Retry' })).toHaveFocus()

    // The disabled item never fires
    const copy = screen.getByRole('menuitem', { name: 'Copy' })
    expect(copy).toBeDisabled()
    await user.click(copy)
    expect(onCopy).not.toHaveBeenCalled()
  })

  it('danger actions tint via the danger class', () => {
    const actions = makeActions()
    actions[2] = { ...actions[2], danger: true }
    renderMenu(actions)
    expect(
      screen.getByRole('menuitem', { name: 'Details', hidden: true })
    ).toHaveClass('danger')
  })

  it('the host row receives data-ring-host for trigger surface-on-hover', () => {
    const { container } = render(
      <div data-testid='host'>
        <RingMenu actions={makeActions()} ariaLabel='Quick actions' />
      </div>
    )
    expect(container.firstElementChild).toHaveAttribute('data-ring-host')
  })
})
