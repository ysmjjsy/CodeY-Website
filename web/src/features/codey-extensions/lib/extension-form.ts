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
import { z } from 'zod'

import { TARGET_OPTIONS } from '../constants'
import type { AdminKind } from '../types'
import { mcpTemplateSchema } from './mcp-template'

export const DEFAULT_PUBLISHER = 'CodeY 官方'

const required = 'This field is required'
const invalid = 'Invalid input'
const versionPattern = /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/
const optionalText = z.string().trim().max(4000, invalid)

export function parseTags(input: string): string[] {
  return input
    .split(',')
    .map((tag) => tag.trim().toLowerCase())
    .filter((tag) => tag.length > 0)
    .filter((tag, index, all) => all.indexOf(tag) === index)
}

export const metadataFormSchema = z.object({
  name: z.string().trim().min(1, required).max(128, invalid),
  summary: z.string().trim().min(1, required).max(4000, invalid),
  publisher: z.string().trim().min(1, required).max(256, invalid),
  category: z.string().min(1, required),
  icon: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/, 'Enter an icon identifier'),
  rank: z
    .number({ error: invalid })
    .int(invalid)
    .min(0, invalid)
    .max(1_000_000, invalid),
  featured: z.boolean(),
  description: optionalText,
  tags: z
    .string()
    .trim()
    .refine((input) => {
      const tags = parseTags(input)
      return (
        tags.length <= 24 &&
        tags.every((tag) => new TextEncoder().encode(tag).length <= 64)
      )
    }, invalid),
})

export type MetadataFormValues = z.infer<typeof metadataFormSchema>

export const defaultMetadataValues: MetadataFormValues = {
  name: '',
  summary: '',
  publisher: DEFAULT_PUBLISHER,
  category: 'productivity',
  icon: 'puzzle',
  rank: 0,
  featured: false,
  description: '',
  tags: '',
}

export const publishFormSchema = z
  .object({
    mode: z.enum(['create', 'version']),
    kind: z.enum(['skill', 'mcp', 'plugin']),
    name: z.string(),
    summary: z.string(),
    publisher: z.string(),
    category: z.string(),
    icon: z.string(),
    rank: z
      .number({ error: invalid })
      .int(invalid)
      .min(0, invalid)
      .max(1_000_000, invalid),
    featured: z.boolean(),
    description: z.string(),
    tags: z.string(),
    version: z.string(),
    changelog: optionalText,
    targets: z.array(z.string()).min(1, 'Pick at least one target'),
    mcpName: z.string(),
    mcpUrl: z.string(),
    authMethod: z.enum(['header', 'oauth']),
    headerNames: z.string(),
    secretNames: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.mode === 'create') {
      const metadata = metadataFormSchema.safeParse({
        name: values.name,
        summary: values.summary,
        publisher: values.publisher,
        category: values.category,
        icon: values.icon,
        rank: values.rank,
        featured: values.featured,
        description: values.description,
        tags: values.tags,
      })
      if (!metadata.success) {
        for (const issue of metadata.error.issues) {
          ctx.addIssue({
            code: 'custom',
            path: issue.path,
            message: issue.message,
          })
        }
      }
    }
    if (values.kind !== 'plugin') {
      const version = values.version.trim()
      if (!version) {
        ctx.addIssue({
          code: 'custom',
          path: ['version'],
          message: required,
        })
      } else if (!versionPattern.test(version)) {
        ctx.addIssue({
          code: 'custom',
          path: ['version'],
          message: 'Use semantic versioning, e.g. 1.2.0',
        })
      }
    }
    if (values.kind === 'mcp') {
      const parsed = mcpTemplateSchema.safeParse({
        name: values.mcpName,
        url: values.mcpUrl,
        authMethod: values.authMethod,
        headerNames: values.headerNames,
        secretNames: values.secretNames,
      })
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const field = issue.path[0]
          let path: (string | number)[] = issue.path.map((segment) =>
            typeof segment === 'symbol' ? String(segment) : segment
          )
          if (field === 'name') path = ['mcpName']
          else if (field === 'url') path = ['mcpUrl']
          ctx.addIssue({
            code: 'custom',
            path,
            message: issue.message,
          })
        }
      }
    }
    if (values.kind === 'plugin' && values.targets.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['targets'],
        message: 'Pick at least one target',
      })
    }
  })

export type PublishFormValues = z.infer<typeof publishFormSchema>

export function defaultPublishValues(
  mode: 'create' | 'version',
  kind: AdminKind = 'skill'
): PublishFormValues {
  return {
    mode,
    kind,
    ...defaultMetadataValues,
    version: '',
    changelog: '',
    targets: [...TARGET_OPTIONS],
    mcpName: '',
    mcpUrl: '',
    authMethod: 'header',
    headerNames: '',
    secretNames: '',
  }
}
