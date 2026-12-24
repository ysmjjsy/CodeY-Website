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
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'

import type { CloudPlan } from '@/features/cloud/types'

import {
  nodeSchema,
  planDefaults,
  planInput,
  planSchema,
  type PlanValues,
} from '../lib/forms'

const t = ((key: string) => key) as unknown as TFunction
const spec = {
  cpu_cores: 1.5,
  memory_gb: 2,
  disk: '20 GB',
  image: 'codeguys/cloud-computer:1.0.0',
}
const plan: CloudPlan = {
  id: 7,
  name: 'Studio',
  description: 'Cloud workstation',
  cover: 'https://cdn.example/cover.png',
  resource_type: 'cloud_computer',
  spec,
  billing_type: 'paid',
  price_quota: 500000,
  duration_seconds: 2 * 86400,
  review_required: true,
  retention_days: 7,
  status: 'listed',
  sort_order: 3,
  created_at: 1,
  updated_at: 1,
}
const validPlan: PlanValues = {
  name: 'Studio',
  description: '',
  cover: '',
  cpu_cores: 1.5,
  memory_gb: 2,
  disk: '20 GB',
  image: 'codeguys/cloud-computer:1.0.0',
  billing_type: 'paid',
  price_quota: 500000,
  duration: 24,
  unit: 'hours',
  review_required: false,
  retention_days: 7,
  sort_order: 0,
  status: 'draft',
}
const validNode = {
  name: 'node-1',
  api_url: 'https://node.example:8443',
  capacity: 3,
  status: 'enabled' as const,
}

describe('nodeSchema', () => {
  it.each([
    ['http url', 'http://10.0.0.2:8080', true],
    ['https url', 'https://node.example:8443', true],
    ['embedded credentials', 'https://user:pass@node.example', false],
    ['query string', 'https://node.example?x=1', false],
    ['fragment', 'https://node.example/#x', false],
    ['non http scheme', 'ftp://node.example', false],
    ['not a url', 'node.example', false],
  ])('accepts api_url only when %s is safe (%s)', (_label, apiUrl, ok) => {
    const result = nodeSchema(t).safeParse({ ...validNode, api_url: apiUrl })
    expect(result.success).toBe(ok)
  })
  it('rejects blank name and non-positive capacity', () => {
    expect(nodeSchema(t).safeParse({ ...validNode, name: '   ' }).success).toBe(
      false
    )
    expect(nodeSchema(t).safeParse({ ...validNode, capacity: 0 }).success).toBe(
      false
    )
    expect(
      nodeSchema(t).safeParse({ ...validNode, capacity: 1.5 }).success
    ).toBe(false)
  })
  it('accepts a complete node and trims the name', () => {
    const parsed = nodeSchema(t).parse({ ...validNode, name: ' node-1 ' })
    expect(parsed.name).toBe('node-1')
  })
})

describe('planSchema', () => {
  it('accepts a paid plan with a positive price', () => {
    expect(planSchema(t, [spec.image]).safeParse(validPlan).success).toBe(true)
  })
  it('rejects a paid plan whose price is zero on the price field', () => {
    const result = planSchema(t, [spec.image]).safeParse({
      ...validPlan,
      price_quota: 0,
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.path).toEqual(['price_quota'])
  })
  it('accepts a free plan with zero price', () => {
    const result = planSchema(t, [spec.image]).safeParse({
      ...validPlan,
      billing_type: 'free',
      price_quota: 0,
    })
    expect(result.success).toBe(true)
  })
  it('rejects an image that is not in the current node inventory', () => {
    const result = planSchema(t, ['codeguys/cloud-computer:latest']).safeParse(
      validPlan
    )
    expect(result.error?.issues[0]?.path).toEqual(['image'])
  })
  it('requires name, disk and image to be present', () => {
    for (const field of ['name', 'disk', 'image'] as const) {
      expect(
        planSchema(t, [spec.image]).safeParse({ ...validPlan, [field]: ' ' })
          .success
      ).toBe(false)
    }
  })
  it('rejects a cover that is not an http url', () => {
    expect(
      planSchema(t, [spec.image]).safeParse({
        ...validPlan,
        cover: 'javascript:alert(1)',
      }).success
    ).toBe(false)
  })
  it('rejects non-positive cpu and memory', () => {
    expect(
      planSchema(t, [spec.image]).safeParse({ ...validPlan, cpu_cores: 0 })
        .success
    ).toBe(false)
    expect(
      planSchema(t, [spec.image]).safeParse({ ...validPlan, memory_gb: -1 })
        .success
    ).toBe(false)
  })
})

describe('planDefaults', () => {
  it('falls back to safe defaults for a new plan', () => {
    expect(planDefaults()).toMatchObject({
      name: '',
      cpu_cores: 1.5,
      memory_gb: 2,
      disk: '',
      image: '',
      billing_type: 'free',
      price_quota: 0,
      duration: 0,
      unit: 'days',
      retention_days: 7,
      status: 'draft',
    })
  })
  it.each([
    [2 * 86400, 2, 'days'],
    [3 * 3600, 3, 'hours'],
    [90, 90, 'seconds'],
  ] as const)('renders %i seconds as %i %s', (seconds, duration, unit) => {
    const values = planDefaults({ ...plan, duration_seconds: seconds })
    expect(values.duration).toBe(duration)
    expect(values.unit).toBe(unit)
  })
  it('keeps the spec and sale fields of an existing plan', () => {
    const values = planDefaults(plan)
    expect(values).toMatchObject({
      name: 'Studio',
      cover: 'https://cdn.example/cover.png',
      cpu_cores: 1.5,
      memory_gb: 2,
      disk: '20 GB',
      image: 'codeguys/cloud-computer:1.0.0',
      billing_type: 'paid',
      price_quota: 500000,
      review_required: true,
      status: 'listed',
      sort_order: 3,
    })
  })
})

describe('planInput', () => {
  it('packs the spec into the plan payload and converts duration to seconds', () => {
    const input = planInput(validPlan)
    expect(input.resource_type).toBe('cloud_computer')
    expect(input.spec).toEqual(spec)
    expect(input.duration_seconds).toBe(24 * 3600)
    expect(input.price_quota).toBe(500000)
    expect('duration' in input).toBe(false)
    expect('unit' in input).toBe(false)
  })
  it('forces a free plan price to zero even when a stale amount is left', () => {
    const input = planInput({
      ...validPlan,
      billing_type: 'free',
      price_quota: 999,
      duration: 1,
      unit: 'days',
    })
    expect(input.price_quota).toBe(0)
    expect(input.duration_seconds).toBe(86400)
  })
})
