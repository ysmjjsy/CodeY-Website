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
import { z } from 'zod'

import type { CloudPlan } from '@/features/cloud/types'

import type { PlanInput } from '../types'

function httpUrl(url: string) {
  try {
    const parsed = new URL(url)
    return (
      /^https?:$/.test(parsed.protocol) && !parsed.username && !parsed.password
    )
  } catch {
    return false
  }
}
export function nodeSchema(t: TFunction) {
  return z.object({
    name: z.string().trim().min(1, t('Required')),
    api_url: z
      .string()
      .trim()
      .refine((url) => httpUrl(url) && !/[?#]/.test(url), t('Invalid URL')),
    capacity: z.number().int(t('Invalid input')).positive(t('Invalid input')),
    status: z.enum(['enabled', 'disabled']),
  })
}
export type NodeValues = z.infer<ReturnType<typeof nodeSchema>>
export function planSchema(t: TFunction, images: readonly string[]) {
  const required = z.string().trim().min(1, t('Required'))
  const positive = z.number().positive(t('Invalid input'))
  const integer = z
    .number()
    .int(t('Invalid input'))
    .nonnegative(t('Invalid input'))
  return z
    .object({
      name: required,
      description: z.string().trim(),
      cover: z
        .string()
        .trim()
        .refine((value) => !value || httpUrl(value), t('Invalid URL')),
      cpu_cores: positive,
      memory_gb: positive,
      disk: required,
      image: required.refine(
        (image) => images.includes(image),
        t('Select an available image version.')
      ),
      billing_type: z.enum(['free', 'paid']),
      price_quota: integer,
      duration: integer,
      unit: z.enum(['days', 'hours', 'seconds']),
      review_required: z.boolean(),
      retention_days: integer,
      sort_order: z.number().int(t('Invalid input')),
      status: z.enum(['draft', 'listed', 'delisted']),
    })
    .refine((v) => v.billing_type === 'free' || v.price_quota > 0, {
      path: ['price_quota'],
      message: t('Plan price must be greater than zero'),
    })
}
export type PlanValues = z.infer<ReturnType<typeof planSchema>>
const factors = { days: 86400, hours: 3600, seconds: 1 }
export function planDefaults(plan?: CloudPlan): PlanValues {
  const spec = plan?.spec
  const seconds = plan?.duration_seconds ?? 0
  let unit: PlanValues['unit'] = 'seconds'
  if (seconds % 86400 === 0) unit = 'days'
  else if (seconds % 3600 === 0) unit = 'hours'
  return {
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    cover: plan?.cover ?? '',
    cpu_cores: spec?.cpu_cores ?? 1.5,
    memory_gb: spec?.memory_gb ?? 2,
    disk: spec?.disk ?? '',
    image: spec?.image ?? '',
    billing_type: plan?.billing_type ?? 'free',
    price_quota: plan?.price_quota ?? 0,
    duration: seconds / factors[unit],
    unit,
    review_required: plan?.review_required ?? false,
    retention_days: plan?.retention_days ?? 7,
    sort_order: plan?.sort_order ?? 0,
    status: plan?.status ?? 'draft',
  }
}
export function planInput(values: PlanValues): PlanInput {
  const { cpu_cores, memory_gb, disk, image, duration, unit, ...plan } = values
  return {
    ...plan,
    resource_type: 'cloud_computer',
    spec: { cpu_cores, memory_gb, disk, image },
    price_quota: plan.billing_type === 'free' ? 0 : plan.price_quota,
    duration_seconds: duration * factors[unit],
  }
}
