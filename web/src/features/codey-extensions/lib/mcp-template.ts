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

function parseNames(input: string): string[] {
  return input
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
}

function validNames(names: string[], format: RegExp): boolean {
  return (
    names.length <= 64 &&
    names.every((name) => format.test(name)) &&
    new Set(names.map((name) => name.toUpperCase())).size === names.length
  )
}

const namesOnly = 'Enter names only. Keep secret values on the desktop.'
export const mcpTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name and URL are required')
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,127}$/, 'Invalid input'),
  url: z
    .string()
    .trim()
    .min(1, 'Name and URL are required')
    .startsWith('https://', 'The MCP URL must use https')
    .refine((value) => {
      try {
        const url = new URL(value)
        return !url.username && !url.password && !/[?#]/.test(value)
      } catch {
        return false
      }
    }, 'Use an HTTPS URL without credentials, query parameters, or fragments.'),
  authMethod: z.enum(['header', 'oauth']),
  headerNames: z
    .string()
    .refine(
      (value) =>
        validNames(parseNames(value), /^[A-Za-z0-9][A-Za-z0-9-]{0,127}$/),
      namesOnly
    ),
  secretNames: z
    .string()
    .refine(
      (value) =>
        validNames(parseNames(value), /^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/),
      namesOnly
    ),
})
export type McpDraft = z.infer<typeof mcpTemplateSchema>
export function buildMcpTemplate(values: McpDraft) {
  const headerNames = parseNames(values.headerNames)
  const secretNames = parseNames(values.secretNames)
  return {
    name: values.name,
    url: values.url,
    transport: 'http',
    authMethod: values.authMethod,
    ...(headerNames.length ? { headerNames } : {}),
    ...(secretNames.length ? { secretNames } : {}),
  }
}
export type McpTemplate = ReturnType<typeof buildMcpTemplate>
