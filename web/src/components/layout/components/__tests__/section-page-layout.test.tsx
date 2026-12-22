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
import { describe, expect, test } from 'vitest'

import { SectionPageLayout } from '../section-page-layout'

describe('SectionPageLayout', () => {
  test('keeps the title and actions in the page header', () => {
    render(
      <SectionPageLayout>
        <SectionPageLayout.Title>模型目录</SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          <button type='button'>创建模型</button>
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <p>模型内容</p>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )

    const header = document.querySelector('[data-slot="section-page-header"]')

    expect(header).toContainElement(
      screen.getByRole('heading', { name: '模型目录' })
    )
    expect(header).toContainElement(
      screen.getByRole('button', { name: '创建模型' })
    )
    expect(
      document.querySelector('[data-slot="section-page-content"]')
    ).toContainElement(screen.getByText('模型内容'))
  })

  test('aligns actions without rendering an empty page title', () => {
    render(
      <SectionPageLayout>
        <SectionPageLayout.Actions>
          <button type='button'>新建密钥</button>
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <p>密钥内容</p>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )

    const header = document.querySelector('[data-slot="section-page-header"]')

    expect(header).not.toContainElement(
      document.querySelector('[data-slot="section-page-title"]')
    )
    expect(header).toContainElement(
      screen.getByRole('button', { name: '新建密钥' })
    )
  })
})
