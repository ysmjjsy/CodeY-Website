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
